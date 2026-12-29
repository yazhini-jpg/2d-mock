(function (global) {
  'use strict';

  const Luthier = (global.Luthier = global.Luthier || {});
  const CFG = Luthier.CONFIG;

  /**
   * Core game loop, responsive DPR-aware canvas transform, input controller,
   * and state machine for G1419: Luthier Periscope (Phase 1 Foundation).
   */
  class GameEngine {
    constructor(canvas, workshop, audio, callbacks, prism, sentry) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.workshop = workshop;
      this.audio = audio;
      this.cb = callbacks || {};
      this.prism = prism || (Luthier.PrismController ? new Luthier.PrismController() : null);
      this.sentries = sentry ? [sentry] : (Luthier.SentryPatrol ? [new Luthier.SentryPatrol()] : []);
      if (this.prism) {
        this.prism.setSentries(this.sentries);
      }

      // Game states: 'menu' | 'playing' | 'paused' | 'victory' | 'failure'
      this.mode = 'menu';
      this.levelId = 1;
      this.failureReason = '';

      // Phase 7: Temperature cycle ('expansion' | 'contraction')
      this.thermalDuration = 10.0; // seconds per phase
      this.thermalTimer = 0;
      this.thermalPhase = 'contraction'; // starts cool/contracted, then expands

      // Phase 14: String tension (0..100)
      this.stringTension = 0;

      // Phase 19: Level 5 final countdown
      this.levelTimeLimit = 0;
      this.levelTimeRemaining = 0;

      // Canvas viewport metrics (CSS px)
      this.viewW = 1280;
      this.viewH = 720;
      this.dpr = 1;

      // World-to-screen transform values (cover-with-smart-fit)
      this.scale = 1;
      this.offsetX = 0;
      this.offsetY = 0;

      // Smooth camera parallax & keyboard panning
      this.pointerX = 640;
      this.pointerY = 360;
      this.pointerNormX = 0;
      this.pointerNormY = 0;
      this.camPanX = 0;
      this.camPanY = 0;
      this.parallaxX = 0;
      this.parallaxY = 0;
      this.keysDown = new Set();

      // Interactive workshop survey state
      this.hoveredHotspot = null;
      this.visitedIds = new Set();
      this.periscopeActive = false;
      this.lastNoteLabel = 'Ready';
      this.resonance = 0;
      this.elapsedPlaying = 0;

      // Loop & FPS tracking
      this.rafId = null;
      this.lastTimestamp = 0;
      this.worldTime = 0;
      this.fpsFrames = 0;
      this.fpsTimer = 0;
      this.currentFps = 60;

      this._onResize = this._onResize.bind(this);
      this._onPointerMove = this._onPointerMove.bind(this);
      this._onPointerDown = this._onPointerDown.bind(this);
      this._onWheel = this._onWheel.bind(this);
      this._onKeyDown = this._onKeyDown.bind(this);
      this._onKeyUp = this._onKeyUp.bind(this);
      this._frame = this._frame.bind(this);
    }

    startLoop() {
      this._onResize();
      global.addEventListener('resize', this._onResize);
      this.canvas.addEventListener('pointermove', this._onPointerMove);
      this.canvas.addEventListener('pointerdown', this._onPointerDown);
      this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
      global.addEventListener('keydown', this._onKeyDown);
      global.addEventListener('keyup', this._onKeyUp);

      if (typeof global.ResizeObserver === 'function' && this.canvas.parentElement) {
        this.resizeObserver = new global.ResizeObserver(this._onResize);
        this.resizeObserver.observe(this.canvas.parentElement);
      }

      this.lastTimestamp = performance.now();
      this.rafId = global.requestAnimationFrame(this._frame);
      this._emitHud();
    }

    destroy() {
      if (this.rafId !== null) {
        global.cancelAnimationFrame(this.rafId);
      }
      global.removeEventListener('resize', this._onResize);
      this.canvas.removeEventListener('pointermove', this._onPointerMove);
      this.canvas.removeEventListener('pointerdown', this._onPointerDown);
      this.canvas.removeEventListener('wheel', this._onWheel);
      global.removeEventListener('keydown', this._onKeyDown);
      global.removeEventListener('keyup', this._onKeyUp);
      if (this.resizeObserver) {
        this.resizeObserver.disconnect();
      }
    }

    setMode(nextMode) {
      if (this.mode === nextMode) return;
      const prev = this.mode;
      this.mode = nextMode;

      if (nextMode === 'playing') {
        this.audio.unlock();
        if (prev === 'menu') {
          this.audio.playEnterChord();
        } else {
          this.audio.playBrassClick(true);
        }
        this.canvas.focus({ preventScroll: true });
      } else if (nextMode === 'paused') {
        this.keysDown.clear();
        this.audio.playBrassClick(false);
      } else if (nextMode === 'menu') {
        this.periscopeActive = false;
        this.keysDown.clear();
      }

      this._updateCanvasCursor();
      if (this.cb.onModeChange) {
        this.cb.onModeChange(nextMode, {
          levelId: this.levelId,
          surveyed: this.visitedIds.size,
          total: CFG.HOTSPOTS.length,
          elapsed: this.elapsedPlaying,
          failureReason: this.failureReason,
          prism: this.prism ? this.prism.getTelemetry() : null
        });
      }
      this._emitHud();
    }

    togglePeriscope() {
      if (this.mode !== 'playing') return;
      this.periscopeActive = !this.periscopeActive;
      this.audio.playBrassClick(this.periscopeActive);
      this._updateCanvasCursor();
      this._emitHud();
    }

    toggleAudio() {
      const enabled = this.audio.toggle();
      if (enabled) this.audio.playBrassClick(true);
      if (this.cb.onAudioChange) this.cb.onAudioChange(enabled);
      return enabled;
    }

    rotatePrism(deltaSteps) {
      if (!this.prism || this.mode !== 'playing') return;
      this.audio.unlock();
      const t = this.prism.rotateSteps(deltaSteps);
      this.audio.playBrassClick(deltaSteps > 0);
      if (t.routeStatus === 'blocked') {
        this.stringTension = Math.min(100, this.stringTension + 8);
      }
      this.lastNoteLabel = `${t.prismDeg}° ${t.prismCompass}`;
      this._emitHud();
    }

    confirmPrism() {
      if (!this.prism || this.mode !== 'playing') return;
      this.audio.unlock();
      const res = this.prism.confirm();
      if (this.prism.routeStatus === 'blocked') {
        this.stringTension = Math.min(100, this.stringTension + 25);
        this.audio.playBrassClick(false);
        this.lastNoteLabel = 'BLOCKED';
        this.failureReason = `Beam intercepted by ${this.prism.blockedBy || 'obstacle'}.`;
        this.setMode('failure');
        return;
      }
      if (this.prism.routeStatus === 'safe' && this.prism.hitTarget) {
        if (this.levelId === 1 && this.prism.hitTarget.id === 'guitar') {
          this.audio.playTuningFork(523.25);
          this.lastNoteLabel = 'SAFE LOCK';
          this.resonance = 100;
          this.workshop.triggerAcousticRipple(this.prism.endX, this.prism.endY, 'periscope');
          this.setMode('victory');
          return;
        }
        if (this.levelId === 2 && (this.prism.hitTarget.id === 'guitar' || this.prism.hitTarget.id === 'blueprints')) {
          this.audio.playTuningFork(523.25);
          this.workshop.triggerAcousticRipple(this.prism.endX, this.prism.endY, 'periscope');
          const confirmed = this.prism.confirmedTargets;
          const hasUpper = confirmed.has('blueprints');
          const hasLower = confirmed.has('guitar');
          if (hasUpper && hasLower) {
            this.lastNoteLabel = '2/2 LOCKED';
            this.resonance = 100;
            this.setMode('victory');
            return;
          }
          this.lastNoteLabel = '1/2 LOCKED';
          this.resonance = 50;
          this._emitHud();
          return;
        }
        if (this.levelId === 3 && (this.prism.hitTarget.id === 'guitar' || this.prism.hitTarget.id === 'blueprints' || this.prism.hitTarget.id === 'violin_mold')) {
          this.audio.playTuningFork(523.25);
          this.workshop.triggerAcousticRipple(this.prism.endX, this.prism.endY, 'periscope');
          const confirmed = this.prism.confirmedTargets;
          const count = ['guitar', 'blueprints', 'violin_mold'].filter(id => confirmed.has(id)).length;
          if (count >= 3) {
            this.lastNoteLabel = '3/3 LOCKED';
            this.resonance = 100;
            this.setMode('victory');
            return;
          }
          this.lastNoteLabel = `${count}/3 LOCKED`;
          this.resonance = Math.round((count / 3) * 100);
          this._emitHud();
          return;
        }
        if (this.levelId === 4 && ['guitar', 'blueprints', 'violin_mold', 'periscope'].includes(this.prism.hitTarget.id)) {
          this.audio.playTuningFork(523.25);
          this.workshop.triggerAcousticRipple(this.prism.endX, this.prism.endY, 'periscope');
          const confirmed = this.prism.confirmedTargets;
          const count = ['guitar', 'blueprints', 'violin_mold', 'periscope'].filter(id => confirmed.has(id)).length;
          if (count >= 4) {
            this.lastNoteLabel = '4/4 LOCKED';
            this.resonance = 100;
            this.setMode('victory');
            return;
          }
          this.lastNoteLabel = `${count}/4 LOCKED`;
          this.resonance = Math.round((count / 4) * 100);
          this._emitHud();
          return;
        }
        if (this.levelId === 5 && ['guitar', 'blueprints', 'violin_mold', 'periscope', 'hanging_violins'].includes(this.prism.hitTarget.id)) {
          this.audio.playTuningFork(523.25);
          this.workshop.triggerAcousticRipple(this.prism.endX, this.prism.endY, 'periscope');
          const confirmed = this.prism.confirmedTargets;
          const count = ['guitar', 'blueprints', 'violin_mold', 'periscope', 'hanging_violins'].filter(id => confirmed.has(id)).length;
          if (count >= 5) {
            this.lastNoteLabel = '5/5 LOCKED';
            this.resonance = 100;
            this.setMode('victory');
            return;
          }
          this.lastNoteLabel = `${count}/5 LOCKED`;
          this.resonance = Math.round((count / 5) * 100);
          this._emitHud();
          return;
        }
      }
      this.audio.playBrassClick(true);
      this.lastNoteLabel = `SET ${res.deg}°`;
      this._emitHud();
    }

    loadLevel(levelId) {
      this.levelId = levelId === 5 ? 5 : levelId === 4 ? 4 : levelId === 3 ? 3 : levelId === 2 ? 2 : 1;
      const lvl = CFG.LEVELS && CFG.LEVELS[this.levelId];
      if ((this.levelId >= 2) && lvl) {
        this.sentries = lvl.sentries.map(cfg => new Luthier.SentryPatrol(cfg));
        if (this.prism) {
          this.prism.setSentries(this.sentries);
          this.prism.setLevelData(lvl.obstacles, lvl.corridors);
          this.prism.setPrismPositions(lvl.prismPositions || null);
        }
      } else {
        this.sentries = Luthier.SentryPatrol ? [new Luthier.SentryPatrol()] : [];
        if (this.prism) {
          this.prism.setSentries(this.sentries);
          this.prism.setLevelData(CFG.OBSTACLES, CFG.SAFE_CORRIDORS);
          this.prism.setPrismPositions(null);
        }
      }
      this.resetSurvey();
    }

    selectPrismPosition(idx) {
      if (!this.prism || this.mode !== 'playing') return;
      this.prism.selectPrismPosition(idx);
      this.audio.playBrassClick(true);
      this._emitHud();
    }

    resetSurvey() {
      this.visitedIds.clear();
      this.resonance = 0;
      const lvl = CFG.LEVELS && CFG.LEVELS[this.levelId];
      this.levelTimeLimit = (lvl && lvl.timeLimit) || 0;
      this.levelTimeRemaining = this.levelTimeLimit;
      this.elapsedPlaying = 0;
      this.thermalTimer = 0;
      this.thermalPhase = 'contraction';
      this.camPanX = 0;
      this.camPanY = 0;
      this.periscopeActive = false;
      this.lastNoteLabel = 'Reset';
      if (this.prism) this.prism.reset();
      for (const s of this.sentries) s.reset();
      this._updateCanvasCursor();
      this._emitHud();
    }

    _updateCanvasCursor() {
      const hoveringPrism = Boolean(this.prism && this.prism.isHovered);
      this.canvas.classList.toggle('periscope-active', this.mode === 'playing' && this.periscopeActive);
      this.canvas.classList.toggle('hovering-hotspot', this.mode === 'playing' && !this.periscopeActive && (Boolean(this.hoveredHotspot) || hoveringPrism));
    }

    _onResize() {
      const rect = this.canvas.getBoundingClientRect();
      this.viewW = Math.max(320, rect.width || global.innerWidth);
      this.viewH = Math.max(240, rect.height || global.innerHeight);
      this.dpr = Math.min(2, global.devicePixelRatio || 1);

      this.canvas.width = Math.round(this.viewW * this.dpr);
      this.canvas.height = Math.round(this.viewH * this.dpr);

      // Compute responsive scale that keeps the entire core workshop visible
      // while avoiding ugly black bars (uses smart blend between cover & contain).
      const scaleX = this.viewW / CFG.WORLD_WIDTH;
      const scaleY = this.viewH / CFG.WORLD_HEIGHT;
      this.scale = Math.max(scaleX, scaleY * 0.94);

      this._recomputeOffsets();
    }

    _recomputeOffsets() {
      const drawnW = CFG.WORLD_WIDTH * this.scale;
      const drawnH = CFG.WORLD_HEIGHT * this.scale;
      this.offsetX = (this.viewW - drawnW) * 0.5 - (this.parallaxX + this.camPanX) * this.scale;
      this.offsetY = (this.viewH - drawnH) * 0.5 - (this.parallaxY + this.camPanY) * this.scale;
    }

    screenToWorld(sx, sy) {
      return {
        x: (sx - this.offsetX) / this.scale,
        y: (sy - this.offsetY) / this.scale
      };
    }

    worldToScreen(wx, wy) {
      return {
        x: wx * this.scale + this.offsetX,
        y: wy * this.scale + this.offsetY
      };
    }

    _hitTestHotspot(wx, wy) {
      for (const hs of CFG.HOTSPOTS) {
        if (wx >= hs.x && wx <= hs.x + hs.w && wy >= hs.y && wy <= hs.y + hs.h) {
          return hs;
        }
      }
      return null;
    }

    _onPointerMove(e) {
      const rect = this.canvas.getBoundingClientRect();
      this.pointerX = e.clientX - rect.left;
      this.pointerY = e.clientY - rect.top;
      this.pointerNormX = (this.pointerX / this.viewW) * 2 - 1;
      this.pointerNormY = (this.pointerY / this.viewH) * 2 - 1;

      if (this.mode === 'playing') {
        const w = this.screenToWorld(this.pointerX, this.pointerY);
        const prismHover = this.prism ? this.prism.hitTestPivot(w.x, w.y) : false;
        const prismChanged = this.prism && this.prism.isHovered !== prismHover;
        if (this.prism) this.prism.isHovered = prismHover;

        const hit = prismHover ? null : this._hitTestHotspot(w.x, w.y);
        if (hit !== this.hoveredHotspot || prismChanged) {
          this.hoveredHotspot = hit;
          this._updateCanvasCursor();
          this._emitHud();
        }
      }
    }

    _onWheel(e) {
      if (this.mode !== 'playing' || !this.prism) return;
      e.preventDefault();
      this.rotatePrism(e.deltaY > 0 ? 1 : -1);
    }

    _onPointerDown(e) {
      if (this.mode !== 'playing') return;
      this.audio.unlock();
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const w = this.screenToWorld(sx, sy);

      // Clicking the controllable prism stalk rotates it by +45°
      if (this.prism && this.prism.hitTestPivot(w.x, w.y)) {
        this.rotatePrism(1);
        return;
      }

      const hit = this._hitTestHotspot(w.x, w.y);

      if (hit) {
        this.visitedIds.add(hit.id);
        this.resonance = Math.round((this.visitedIds.size / CFG.HOTSPOTS.length) * 100);
        const noteStr = this.audio.playHotspot(hit);
        this.lastNoteLabel = noteStr || hit.noteLabel;
        this.workshop.triggerAcousticRipple(w.x, w.y, hit.id);

        // Clicking the physical brass periscope on the bench toggles the optical sight!
        if (hit.id === 'periscope') {
          this.periscopeActive = !this.periscopeActive;
          this._updateCanvasCursor();
        }
        this._emitHud();
      } else {
        // Subtle ambient wood tap ripple on empty bench/wall
        this.workshop.triggerAcousticRipple(w.x, w.y, null);
        this.audio.playBrassClick(false);
      }
    }

    _onKeyDown(e) {
      const code = e.code;

      if (this.mode === 'menu') {
        if (code === 'Enter' || code === 'Space') {
          e.preventDefault();
          this.setMode('playing');
        }
        return;
      }

      if (code === 'Escape' || code === 'KeyP') {
        e.preventDefault();
        this.setMode(this.mode === 'paused' ? 'playing' : 'paused');
        return;
      }

      if (code === 'KeyM') {
        this.toggleAudio();
        return;
      }

      if (this.mode !== 'playing') return;

      if (code === 'KeyE' || code === 'Tab') {
        e.preventDefault();
        this.togglePeriscope();
        return;
      }

      // Phase 2: Discrete 45° prism stalk rotation with Left/Right arrows (or A/D)
      if (code === 'ArrowLeft' || code === 'KeyA') {
        e.preventDefault();
        this.rotatePrism(-1);
        return;
      }
      if (code === 'ArrowRight' || code === 'KeyD') {
        e.preventDefault();
        this.rotatePrism(1);
        return;
      }

      // Phase 2: Spacebar confirms current prism orientation
      if (code === 'Space') {
        e.preventDefault();
        this.confirmPrism();
        return;
      }

      if (code === 'Digit1') { this.selectPrismPosition(0); return; }
      if (code === 'Digit2') { this.selectPrismPosition(1); return; }
      if (code === 'Digit3') { this.selectPrismPosition(2); return; }
      if (code === 'Digit4') { this.selectPrismPosition(3); return; }
      if (code === 'Digit5') { this.selectPrismPosition(4); return; }

      if (code === 'KeyR') {
        this.camPanX = 0;
        this.camPanY = 0;
        return;
      }

      this.keysDown.add(code);
    }

    _onKeyUp(e) {
      this.keysDown.delete(e.code);
    }

    _update(dt) {
      // Advance ambient workshop animation on menu and playing
      if (this.mode === 'menu' || this.mode === 'playing') {
        this.worldTime += dt;
        this.workshop.update(dt);
        for (const s of this.sentries) s.update(dt);
        if (this.prism) this.prism.update(dt);
      }

      if (this.mode === 'playing') {
        this.elapsedPlaying += dt;

        // Phase 19: Final countdown for Level 5
        if (this.levelTimeLimit > 0) {
          this.levelTimeRemaining = Math.max(0, this.levelTimeRemaining - dt);
          if (this.levelTimeRemaining <= 0) {
            this.failureReason = 'Final countdown expired before all 5 corridors were locked.';
            this.setMode('failure');
            return;
          }
        }

        // Phase 14: Gradual string tension decay
        if (this.stringTension > 0) {
          this.stringTension = Math.max(0, this.stringTension - 6 * dt);
        }
        if (this.prism) {
          this.prism.setCriticalTension(this.stringTension >= 80);
        }

        // Phase 7: Advance temperature cycle
        this.thermalTimer += dt;
        if (this.thermalTimer >= this.thermalDuration) {
          this.thermalTimer -= this.thermalDuration;
          this.thermalPhase = this.thermalPhase === 'contraction' ? 'expansion' : 'contraction';
          if (this.prism) this.prism.setThermalPhase(this.thermalPhase);
          this.audio.playBrassClick(this.thermalPhase === 'contraction');
          this._emitHud();
        }

        // Keyboard vertical camera panning (Left/Right arrows rotate the prism stalk)
        const panSpeed = 160;
        let dy = 0;
        if (this.keysDown.has('ArrowUp') || this.keysDown.has('KeyW')) dy -= 1;
        if (this.keysDown.has('ArrowDown') || this.keysDown.has('KeyS')) dy += 1;

        if (dy !== 0) {
          this.camPanY = Math.max(-CFG.PAN_MAX_Y, Math.min(CFG.PAN_MAX_Y, this.camPanY + dy * panSpeed * dt));
        }

        // Smooth mouse-driven parallax
        const targetPX = this.pointerNormX * 22;
        const targetPY = this.pointerNormY * 10;
        this.parallaxX += (targetPX - this.parallaxX) * Math.min(1, dt * 4.5);
        this.parallaxY += (targetPY - this.parallaxY) * Math.min(1, dt * 4.5);
      } else {
        // Gentle idle breathing drift on main menu
        const targetPX = Math.sin(this.worldTime * 0.28) * 14;
        const targetPY = Math.cos(this.worldTime * 0.22) * 5;
        this.parallaxX += (targetPX - this.parallaxX) * Math.min(1, dt * 2.0);
        this.parallaxY += (targetPY - this.parallaxY) * Math.min(1, dt * 2.0);
      }

      this._recomputeOffsets();
    }

    _render() {
      const ctx = this.ctx;
      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // Base warm dark timber backdrop (never pure black flash)
      ctx.fillStyle = '#1b110b';
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      // World-space scene transform
      ctx.save();
      ctx.translate(this.offsetX, this.offsetY);
      ctx.scale(this.scale, this.scale);
      this.workshop.render(ctx, this.worldTime, {
        hoveredId: this.mode === 'playing' && this.hoveredHotspot ? this.hoveredHotspot.id : null,
        visitedIds: this.visitedIds,
        parallaxX: this.parallaxX,
        parallaxY: this.parallaxY,
        isPlaying: this.mode === 'playing',
        levelId: this.levelId,
        thermalPhase: this.thermalPhase
      });
      for (const s of this.sentries) {
        s.render(ctx, this.worldTime, this.mode === 'playing');
      }
      if (this.prism) {
        this.prism.render(ctx, this.worldTime, this.mode === 'playing');
      }
      ctx.restore();

      // Screen-space G1419 Brass Periscope optical sight overlay
      if (this.mode === 'playing' && this.periscopeActive) {
        this.workshop.renderPeriscopeLens(
          ctx,
          this.pointerX,
          this.pointerY,
          (wx, wy) => this.worldToScreen(wx, wy),
          this.worldTime,
          this.hoveredHotspot
        );
      }

      ctx.restore();
    }

    _emitHud() {
      if (!this.cb.onHudUpdate) return;
      const thermalRemaining = Math.max(0, Math.ceil(this.thermalDuration - this.thermalTimer));
      this.cb.onHudUpdate({
        levelId: this.levelId,
        thermalPhase: this.thermalPhase,
        thermalRemaining,
        stringTension: Math.round(this.stringTension),
        levelTimeRemaining: this.levelTimeLimit > 0 ? Math.ceil(this.levelTimeRemaining) : null,
        hovered: this.hoveredHotspot,
        surveyed: this.visitedIds.size,
        total: CFG.HOTSPOTS.length,
        resonance: this.resonance,
        periscopeActive: this.periscopeActive,
        lastNote: this.lastNoteLabel,
        fps: this.currentFps,
        prism: this.prism ? this.prism.getTelemetry() : null
      });
    }

    _frame(timestamp) {
      const rawDt = (timestamp - this.lastTimestamp) / 1000;
      this.lastTimestamp = timestamp;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      this._update(dt);
      this._render();

      // Update FPS indicator twice per second
      this.fpsFrames++;
      this.fpsTimer += rawDt;
      if (this.fpsTimer >= 0.5) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsTimer);
        this.fpsFrames = 0;
        this.fpsTimer = 0;
        if (this.mode === 'playing') {
          this._emitHud();
        }
      }

      this.rafId = global.requestAnimationFrame(this._frame);
    }
  }

  Luthier.GameEngine = GameEngine;
})(window);
