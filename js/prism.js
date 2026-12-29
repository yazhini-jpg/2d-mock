(function (global) {
  'use strict';

  const Luthier = (global.Luthier = global.Luthier || {});
  const CFG = Luthier.CONFIG;
  const P = CFG.PALETTE;

  const COMPASS_LABELS = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];

  function normDeg(deg) {
    return ((Math.round(deg) % 360) + 360) % 360;
  }

  function compassForAngle(deg) {
    const idx = Math.round(normDeg(deg) / 45) % 8;
    return COMPASS_LABELS[idx];
  }

  /**
   * Ray-AABB intersection test for obstacle collision.
   */
  function intersectRayRect(ox, oy, dx, dy, rect, maxT) {
    const invX = dx !== 0 ? 1 / dx : 1e9;
    const invY = dy !== 0 ? 1 / dy : 1e9;
    const t1 = (rect.x - ox) * invX;
    const t2 = (rect.x + rect.w - ox) * invX;
    const t3 = (rect.y - oy) * invY;
    const t4 = (rect.y + rect.h - oy) * invY;
    const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
    const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));
    if (tmax < 0 || tmin > tmax) return null;
    const t = tmin > 12 ? tmin : tmax;
    return t > 12 && t < maxT ? t : null;
  }

  /**
   * Phase 2: Controllable G1419 Prism Stalk.
   * - Rotates in exact 45-degree increments (0°..315°).
   * - Computes physically accurate 2D mirror reflection from the incoming window sunbeam.
   * - Checks alignment with acoustic workshop targets and supports Spacebar confirmation.
   */
  class PrismController {
    constructor() {
      const pc = CFG.PRISM;
      this.pivotX = pc.pivotX;
      this.pivotY = pc.pivotY;
      this.baseY = pc.baseY;
      this.sourceX = pc.sourceX;
      this.sourceY = pc.sourceY;
      this.targets = pc.targets || [];
      this.obstacles = CFG.OBSTACLES || [];
      this.corridors = CFG.SAFE_CORRIDORS || [];
      this.sentries = [];
      this.thermalPhase = 'contraction';
      this.criticalTension = false;
      this.prismPositions = [{ id: 'P2', label: 'Center', x: pc.pivotX, y: pc.pivotY }];
      this.prismPosIndex = 0;
      // Phase 10: Independent orientations per prism
      this.prismSteps = [pc.initialStep || 0];
      this.beamSegments = [];

      this.stepIndex = pc.initialStep || 0; // 0..7
      this.targetDeg = this.stepIndex * 45;
      this.displayDeg = this.targetDeg;

      this.confirmPulse = 0;
      this.lastConfirmed = null; // { deg, beamDeg, targetName }
      this.confirmedTargets = new Set();
      this.isHovered = false;

      // Incoming unit vector (from window source to prism pivot)
      const dx = this.pivotX - this.sourceX;
      const dy = this.pivotY - this.sourceY;
      const len = Math.hypot(dx, dy) || 1;
      this.inVec = { x: dx / len, y: dy / len };
      this.inDeg = normDeg((Math.atan2(this.inVec.y, this.inVec.x) * 180) / Math.PI);

      // Computed reflection state
      this.outVec = { x: 1, y: 0 };
      this.outDeg = 0;
      this.endX = this.pivotX;
      this.endY = this.pivotY;
      this.hitTarget = null;
      this.blockedBy = null;
      this.routeStatus = 'open'; // 'safe' | 'blocked' | 'open'
      this._recomputeReflection();
    }

    setSentry(sentry) {
      this.sentries = sentry ? [sentry] : [];
      this._recomputeReflection();
    }

    setSentries(sentries) {
      this.sentries = Array.isArray(sentries) ? sentries : [];
      this._recomputeReflection();
    }

    setPrismPositions(positions) {
      if (Array.isArray(positions) && positions.length > 0) {
        this.prismPositions = positions;
        this.prismPosIndex = 0;
        this.prismSteps = positions.map((_, idx) => (idx === 0 ? 0 : idx === 1 ? 2 : 1));
        this.pivotX = positions[0].x;
        this.pivotY = positions[0].y;
      } else {
        this.prismPositions = [{ id: 'P2', label: 'Center', x: CFG.PRISM.pivotX, y: CFG.PRISM.pivotY }];
        this.prismPosIndex = 0;
        this.prismSteps = [CFG.PRISM.initialStep || 0];
        this.pivotX = CFG.PRISM.pivotX;
        this.pivotY = CFG.PRISM.pivotY;
      }
      this.stepIndex = this.prismSteps[this.prismPosIndex];
      this.targetDeg = this.stepIndex * 45;
      this._updateInVec();
      this._recomputeReflection();
    }

    selectPrismPosition(idx) {
      if (idx < 0 || idx >= this.prismPositions.length) return;
      this.prismPosIndex = idx;
      this.pivotX = this.prismPositions[idx].x;
      this.pivotY = this.prismPositions[idx].y;
      this.stepIndex = this.prismSteps[idx];
      this.targetDeg = this.stepIndex * 45;
      this.displayDeg = this.targetDeg;
      this._updateInVec();
      this._recomputeReflection();
    }

    _updateInVec() {
      const dx = this.pivotX - this.sourceX;
      const dy = this.pivotY - this.sourceY;
      const len = Math.hypot(dx, dy) || 1;
      this.inVec = { x: dx / len, y: dy / len };
      this.inDeg = normDeg((Math.atan2(this.inVec.y, this.inVec.x) * 180) / Math.PI);
    }

    setCriticalTension(isCrit) {
      this.criticalTension = Boolean(isCrit);
      this._recomputeReflection();
    }

    setThermalPhase(phase) {
      this.thermalPhase = phase === 'expansion' ? 'expansion' : 'contraction';
      this._recomputeReflection();
    }

    setLevelData(obstacles, corridors) {
      this.obstacles = obstacles || CFG.OBSTACLES || [];
      this.corridors = corridors || CFG.SAFE_CORRIDORS || [];
      this._recomputeReflection();
    }

    rotateSteps(deltaSteps) {
      this.stepIndex = ((this.stepIndex + deltaSteps) % 8 + 8) % 8;
      this.prismSteps[this.prismPosIndex] = this.stepIndex;
      this.targetDeg = this.stepIndex * 45;
      this._recomputeReflection();
      return this.getTelemetry();
    }

    setStep(stepIndex) {
      this.stepIndex = ((stepIndex % 8) + 8) % 8;
      this.prismSteps[this.prismPosIndex] = this.stepIndex;
      this.targetDeg = this.stepIndex * 45;
      this._recomputeReflection();
      return this.getTelemetry();
    }

    confirm() {
      this.confirmPulse = 1.0;
      const hitName = this.hitTarget ? this.hitTarget.name : null;
      if (this.hitTarget) {
        this.confirmedTargets.add(this.hitTarget.id);
      }
      this.lastConfirmed = {
        deg: this.targetDeg,
        beamDeg: Math.round(this.outDeg),
        targetName: hitName
      };
      return this.lastConfirmed;
    }

    reset() {
      this.stepIndex = CFG.PRISM.initialStep || 0;
      this.targetDeg = this.stepIndex * 45;
      this.displayDeg = this.targetDeg;
      this.confirmPulse = 0;
      this.lastConfirmed = null;
      this.confirmedTargets.clear();
      this._recomputeReflection();
    }

    hitTestPivot(wx, wy) {
      return Math.hypot(wx - this.pivotX, wy - this.pivotY) <= 58;
    }

    _recomputeReflection() {
      // Prism mirror surface tangent angle is targetDeg (in screen coords: 0° = right, 90° = down)
      const rad = (this.targetDeg * Math.PI) / 180;
      // Normal perpendicular to mirror surface
      let nx = -Math.sin(rad);
      let ny = Math.cos(rad);

      // Flip normal so it always faces the incoming beam (dot(inVec, n) < 0)
      let dot = this.inVec.x * nx + this.inVec.y * ny;
      if (dot > 0) {
        nx = -nx;
        ny = -ny;
        dot = -dot;
      }

      // Accurate law of reflection: r = d - 2(d · n)n
      const rx = this.inVec.x - 2 * dot * nx;
      const ry = this.inVec.y - 2 * dot * ny;
      const rLen = Math.hypot(rx, ry) || 1;
      this.outVec = { x: rx / rLen, y: ry / rLen };
      this.outDeg = normDeg((Math.atan2(this.outVec.y, this.outVec.x) * 180) / Math.PI);

      // Raycast against workshop bounds first
      let bestT = 1600;
      const minX = 24;
      const maxX = CFG.WORLD_WIDTH - 24;
      const minY = 52;
      const maxY = CFG.WORLD_HEIGHT - 24;

      if (this.outVec.x > 0.0001) bestT = Math.min(bestT, (maxX - this.pivotX) / this.outVec.x);
      if (this.outVec.x < -0.0001) bestT = Math.min(bestT, (minX - this.pivotX) / this.outVec.x);
      if (this.outVec.y > 0.0001) bestT = Math.min(bestT, (maxY - this.pivotY) / this.outVec.y);
      if (this.outVec.y < -0.0001) bestT = Math.min(bestT, (minY - this.pivotY) / this.outVec.y);

      // Check intersection with acoustic workshop optical targets
      this.hitTarget = null;
      this.blockedBy = null;
      let targetT = bestT;

      for (const t of this.targets) {
        const vx = t.x - this.pivotX;
        const vy = t.y - this.pivotY;
        const proj = vx * this.outVec.x + vy * this.outVec.y;
        if (proj > 40 && proj < targetT) {
          const perpSq = vx * vx + vy * vy - proj * proj;
          if (perpSq <= t.radius * t.radius) {
            targetT = proj;
            this.hitTarget = t;
          }
        }
      }
      bestT = targetT;

      // Check intersection with bench obstacles (thermally expanded/contracted + moving + phase-gated)
      const expandPad = this.thermalPhase === 'expansion' ? 14 : -4;
      for (const obs of this.obstacles) {
        if (obs.activePhase && obs.activePhase !== this.thermalPhase) continue;
        const adjObs = {
          x: obs.x - expandPad * 0.5,
          y: obs.y - expandPad * 0.5,
          w: Math.max(12, obs.w + expandPad),
          h: Math.max(12, obs.h + expandPad)
        };
        const tObs = intersectRayRect(this.pivotX, this.pivotY, this.outVec.x, this.outVec.y, adjObs, bestT);
        if (tObs !== null && tObs < bestT) {
          bestT = tObs;
          this.blockedBy = `${obs.name}${this.thermalPhase === 'expansion' ? ' (Expanded)' : ''}`;
          this.hitTarget = null;
        }
      }

      // Check intersection with slowly patrolling sentries
      for (const s of this.sentries) {
        s.isBlockingBeam = false;
        const tSentry = s.intersectRay(this.pivotX, this.pivotY, this.outVec.x, this.outVec.y, bestT);
        if (tSentry !== null && tSentry < bestT) {
          bestT = tSentry;
          this.blockedBy = 'Patrolling Sentry';
          this.hitTarget = null;
          s.isBlockingBeam = true;
        }
      }

      // Phase 14: Critical string tension temporarily blocks all corridors
      if (this.criticalTension) {
        this.blockedBy = 'Critical String Tension';
        this.hitTarget = null;
      }

      // Determine route status: blocked (red) vs safe (green) vs open (amber)
      if (this.blockedBy) {
        this.routeStatus = 'blocked';
      } else if (this.hitTarget) {
        this.routeStatus = 'safe';
      } else {
        this.routeStatus = 'open';
      }

      // Phase 10: Multi-bounce reflection chain across independent prisms
      this.beamSegments = [];
      let curX = this.pivotX;
      let curY = this.pivotY;
      let curVec = { x: this.outVec.x, y: this.outVec.y };
      const visitedPrisms = new Set([this.prismPosIndex]);

      for (let bounce = 0; bounce < 3; bounce++) {
        let segBestT = 1600;
        const minX = 24, maxX = CFG.WORLD_WIDTH - 24, minY = 52, maxY = CFG.WORLD_HEIGHT - 24;
        if (curVec.x > 0.0001) segBestT = Math.min(segBestT, (maxX - curX) / curVec.x);
        if (curVec.x < -0.0001) segBestT = Math.min(segBestT, (minX - curX) / curVec.x);
        if (curVec.y > 0.0001) segBestT = Math.min(segBestT, (maxY - curY) / curVec.y);
        if (curVec.y < -0.0001) segBestT = Math.min(segBestT, (minY - curY) / curVec.y);

        // Check if ray hits another prism to chain reflection
        let hitPrismIdx = -1;
        for (let pi = 0; pi < this.prismPositions.length; pi++) {
          if (visitedPrisms.has(pi)) continue;
          const pp = this.prismPositions[pi];
          const vx = pp.x - curX;
          const vy = pp.y - curY;
          const proj = vx * curVec.x + vy * curVec.y;
          if (proj > 30 && proj < segBestT) {
            const perpSq = vx * vx + vy * vy - proj * proj;
            if (perpSq <= 32 * 32) {
              segBestT = proj;
              hitPrismIdx = pi;
            }
          }
        }

        const segEndX = curX + curVec.x * segBestT;
        const segEndY = curY + curVec.y * segBestT;
        if (bounce > 0) {
          this.beamSegments.push({ x1: curX, y1: curY, x2: segEndX, y2: segEndY });
        }

        if (hitPrismIdx !== -1) {
          visitedPrisms.add(hitPrismIdx);
          const nextDeg = (this.prismSteps[hitPrismIdx] || 0) * 45;
          const nRad = (nextDeg * Math.PI) / 180;
          let pnx = -Math.sin(nRad), pny = Math.cos(nRad);
          let pdot = curVec.x * pnx + curVec.y * pny;
          if (pdot > 0) { pnx = -pnx; pny = -pny; pdot = -pdot; }
          const rrx = curVec.x - 2 * pdot * pnx;
          const rry = curVec.y - 2 * pdot * pny;
          const rlen = Math.hypot(rrx, rry) || 1;
          curX = segEndX;
          curY = segEndY;
          curVec = { x: rrx / rlen, y: rry / rlen };
          this.endX = segEndX;
          this.endY = segEndY;
        } else {
          break;
        }
      }

      this.endX = this.pivotX + this.outVec.x * bestT;
      this.endY = this.pivotY + this.outVec.y * bestT;
    }

    update(dt) {
      // Animate moving acoustic obstacles
      this._animTime = (this._animTime || 0) + dt;
      for (const obs of this.obstacles) {
        if (obs.moving && obs.baseX !== undefined) {
          obs.x = obs.baseX + Math.sin(this._animTime * (obs.speed || 1.2)) * (obs.ampX || 50);
        }
      }

      // Re-evaluate beam collision continuously as sentries & obstacles move
      this._recomputeReflection();

      // Smoothly interpolate visual display angle along shortest arc
      let diff = this.targetDeg - this.displayDeg;
      while (diff > 180) diff -= 360;
      while (diff < -180) diff += 360;
      this.displayDeg += diff * Math.min(1, dt * 14);

      if (this.confirmPulse > 0) {
        this.confirmPulse = Math.max(0, this.confirmPulse - dt * 1.8);
      }
    }

    getTelemetry() {
      const prismDeg = normDeg(this.targetDeg);
      const beamDeg = normDeg(this.outDeg);
      return {
        prismDeg,
        prismCompass: compassForAngle(prismDeg),
        beamDeg,
        beamCompass: compassForAngle(beamDeg),
        hitTarget: this.hitTarget ? this.hitTarget.name : null,
        blockedBy: this.blockedBy,
        routeStatus: this.routeStatus,
        confirmedCount: this.confirmedTargets.size,
        totalTargets: this.targets.length,
        isConfirmed: Boolean(this.lastConfirmed && this.lastConfirmed.deg === prismDeg)
      };
    }

    render(ctx, time, isPlaying) {
      ctx.save();

      // 0) Draw safe corridors across workshop benches when playing
      if (isPlaying) {
        this._drawSafeCorridors(ctx, time);
      }

      // 1) Draw light beams behind/around the prism head
      this._drawLightBeams(ctx, time, isPlaying);

      // 2) Draw telescoping brass pedestal stalk anchored to the floor
      this._drawStalkBase(ctx);

      // 3) Draw 45-degree brass protractor detent ring when playing
      if (isPlaying) {
        this._drawProtractorRing(ctx);
      }

      // 4) Draw rotating optical prism assembly (and secondary independent prisms in Level 3)
      if (this.prismPositions.length > 1) {
        for (let i = 0; i < this.prismPositions.length; i++) {
          if (i === this.prismPosIndex) continue;
          const pp = this.prismPositions[i];
          const deg = (this.prismSteps[i] || 0) * 45;
          ctx.save();
          ctx.translate(pp.x, pp.y);
          ctx.rotate((deg * Math.PI) / 180);
          ctx.fillStyle = '#3d280f';
          ctx.beginPath();
          ctx.arc(0, 0, 20, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(212, 166, 86, 0.75)';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.strokeStyle = '#9ee8ff';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(-18, 0);
          ctx.lineTo(18, 0);
          ctx.stroke();
          ctx.restore();

          if (isPlaying) {
            ctx.save();
            ctx.font = 'bold 10px "Cascadia Code", Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = 'rgba(242, 208, 132, 0.85)';
            ctx.fillText(`${pp.id}:${deg}°`, pp.x, pp.y + 34);
            ctx.restore();
          }
        }
      }
      this._drawPrismHead(ctx, time);

      // 5) Draw confirm shockwave pulse ring
      if (this.confirmPulse > 0) {
        const pr = 26 + (1 - this.confirmPulse) * 76;
        ctx.save();
        ctx.strokeStyle = this.hitTarget ? '#9be8ff' : P.brassBright;
        ctx.globalAlpha = this.confirmPulse * 0.9;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(this.pivotX, this.pivotY, pr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 6) Diegetic compact angle badge below prism pivot
      if (isPlaying) {
        ctx.save();
        ctx.font = 'bold 11px "Cascadia Code", Consolas, monospace';
        ctx.textAlign = 'center';
        const label = `${normDeg(this.targetDeg)}° · ${compassForAngle(this.targetDeg)}`;
        ctx.fillStyle = 'rgba(20, 12, 6, 0.82)';
        ctx.beginPath();
        ctx.roundRect(this.pivotX - 42, this.pivotY + 46, 84, 20, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(212, 166, 86, 0.65)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = P.brassBright;
        ctx.fillText(label, this.pivotX, this.pivotY + 60);
        ctx.restore();
      }

      ctx.restore();
    }

    _drawStalkBase(ctx) {
      const px = this.pivotX;
      const py = this.pivotY;
      const by = this.baseY;

      ctx.save();
      // Floor shadow
      ctx.fillStyle = 'rgba(14, 7, 3, 0.45)';
      ctx.beginPath();
      ctx.ellipse(px, by + 6, 40, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // Heavy cast brass floor tripod legs
      ctx.strokeStyle = '#5c3f18';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px, by - 36);
      ctx.lineTo(px - 32, by + 4);
      ctx.moveTo(px, by - 36);
      ctx.lineTo(px + 32, by + 4);
      ctx.moveTo(px, by - 36);
      ctx.lineTo(px, by + 8);
      ctx.stroke();

      // Vertical burnished brass telescoping stalk
      const stalkGrad = ctx.createLinearGradient(px - 8, 0, px + 8, 0);
      stalkGrad.addColorStop(0, '#6e4c17');
      stalkGrad.addColorStop(0.35, '#f2d084');
      stalkGrad.addColorStop(0.7, '#b58230');
      stalkGrad.addColorStop(1, '#4f350f');
      ctx.fillStyle = stalkGrad;
      ctx.fillRect(px - 6, py + 24, 12, by - py - 58);

      // Height lock collar rings
      ctx.fillStyle = '#3a250d';
      ctx.fillRect(px - 10, py + 115, 20, 9);
      ctx.fillRect(px - 11, py + 205, 22, 10);
      ctx.fillStyle = P.brassBright;
      ctx.beginPath();
      ctx.arc(px + 13, py + 119.5, 4, 0, Math.PI * 2);
      ctx.fill();

      // Upper yoke cradle
      ctx.fillStyle = '#8b6120';
      ctx.fillRect(px - 12, py + 18, 24, 12);

      ctx.restore();
    }

    _drawProtractorRing(ctx) {
      const px = this.pivotX;
      const py = this.pivotY;
      const R = 48;

      ctx.save();
      ctx.translate(px, py);

      // Subtle dark backing ring
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, Math.PI * 2);
      ctx.strokeStyle = this.isHovered ? 'rgba(242, 208, 132, 0.7)' : 'rgba(212, 166, 86, 0.32)';
      ctx.lineWidth = this.isHovered ? 2.2 : 1.4;
      ctx.stroke();

      // 8 crisp 45-degree detent ticks
      for (let i = 0; i < 8; i++) {
        const ang = (i * 45 * Math.PI) / 180;
        const active = i === this.stepIndex;
        const rIn = active ? R - 10 : R - 6;
        const rOut = active ? R + 6 : R + 3;
        ctx.strokeStyle = active ? '#9ee8ff' : 'rgba(242, 208, 132, 0.55)';
        ctx.lineWidth = active ? 2.8 : 1.5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * rIn, Math.sin(ang) * rIn);
        ctx.lineTo(Math.cos(ang) * rOut, Math.sin(ang) * rOut);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawPrismHead(ctx, time) {
      const px = this.pivotX;
      const py = this.pivotY;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate((this.displayDeg * Math.PI) / 180);

      // Brass rotating gimbal ring
      ctx.fillStyle = '#3d280f';
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = this.isHovered ? '#fff0bd' : P.brassBright;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Mirror / optical prism crystal blade (aligned with mirror tangent)
      ctx.fillStyle = 'rgba(130, 224, 255, 0.34)';
      ctx.strokeStyle = '#9ee8ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-24, -4);
      ctx.lineTo(24, -4);
      ctx.lineTo(0, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Bright silvered reflection face along the tangent axis
      ctx.strokeStyle = '#e8f9ff';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-25, 0);
      ctx.lineTo(25, 0);
      ctx.stroke();

      // Center brass pivot pin
      ctx.fillStyle = P.brassBright;
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Specular shimmer dot on prism vertex
      ctx.fillStyle = `rgba(255, 255, 255, ${0.55 + Math.sin(time * 5) * 0.25})`;
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _drawLightBeams(ctx, time, isPlaying) {
      const shimmer = 0.85 + Math.sin(time * 4.2) * 0.12;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      // --- 1) Incoming sunlit beam from arched window to prism ---
      ctx.strokeStyle = `rgba(255, 224, 140, ${0.22 * shimmer})`;
      ctx.lineWidth = 16;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(this.sourceX, this.sourceY);
      ctx.lineTo(this.pivotX, this.pivotY);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 244, 198, ${0.72 * shimmer})`;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(this.sourceX, this.sourceY);
      ctx.lineTo(this.pivotX, this.pivotY);
      ctx.stroke();

      // --- 2) Outgoing reflected beam from prism ---
      const isBlocked = this.routeStatus === 'blocked';
      const isSafe = this.routeStatus === 'safe';

      const beamOuter = isBlocked
        ? `rgba(255, 92, 92, ${0.34 * shimmer})`
        : isSafe
          ? `rgba(92, 232, 132, ${0.32 * shimmer})`
          : `rgba(255, 212, 118, ${0.24 * shimmer})`;
      const beamCore = isBlocked
        ? `rgba(255, 168, 168, ${0.95 * shimmer})`
        : isSafe
          ? `rgba(175, 255, 198, ${0.95 * shimmer})`
          : `rgba(255, 238, 178, ${0.8 * shimmer})`;

      ctx.strokeStyle = beamOuter;
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(this.pivotX, this.pivotY);
      ctx.lineTo(this.endX, this.endY);
      ctx.stroke();

      ctx.strokeStyle = beamCore;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(this.pivotX, this.pivotY);
      ctx.lineTo(this.endX, this.endY);
      for (const seg of this.beamSegments) {
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
      }
      ctx.stroke();

      // Crisp directional arrowhead midway along reflected beam
      const mx = this.pivotX + (this.endX - this.pivotX) * 0.48;
      const my = this.pivotY + (this.endY - this.pivotY) * 0.48;
      const ang = Math.atan2(this.outVec.y, this.outVec.x);
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(ang);
      ctx.fillStyle = beamCore;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-6, -6);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Impact flare at beam endpoint
      const flareColor = isBlocked
        ? 'rgba(255, 105, 105, 0.92)'
        : isSafe
          ? 'rgba(130, 255, 168, 0.92)'
          : 'rgba(255, 235, 170, 0.72)';
      const flareRadius = isBlocked || isSafe ? 36 : 20;
      const flareGrad = ctx.createRadialGradient(this.endX, this.endY, 2, this.endX, this.endY, flareRadius);
      flareGrad.addColorStop(0, flareColor);
      flareGrad.addColorStop(1, 'rgba(255, 220, 120, 0)');
      ctx.fillStyle = flareGrad;
      ctx.beginPath();
      ctx.arc(this.endX, this.endY, flareRadius, 0, Math.PI * 2);
      ctx.fill();

      // Bright glint at the prism mirror reflection point
      const glint = ctx.createRadialGradient(this.pivotX, this.pivotY, 2, this.pivotX, this.pivotY, 28);
      glint.addColorStop(0, 'rgba(255, 255, 235, 0.92)');
      glint.addColorStop(1, 'rgba(255, 220, 120, 0)');
      ctx.fillStyle = glint;
      ctx.beginPath();
      ctx.arc(this.pivotX, this.pivotY, 28, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Target lock ring around illuminated acoustic target
      if (isPlaying && this.hitTarget) {
        ctx.save();
        ctx.strokeStyle = 'rgba(110, 231, 135, 0.95)';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(this.hitTarget.x, this.hitTarget.y, this.hitTarget.radius * 0.75 + Math.sin(time * 5) * 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawSafeCorridors(ctx, time) {
      ctx.save();
      for (const c of this.corridors) {
        const isAligned = this.hitTarget && this.hitTarget.id === c.targetId;
        const isBlocked = this.routeStatus === 'blocked';
        ctx.strokeStyle = isAligned
          ? 'rgba(110, 231, 135, 0.42)'
          : isBlocked
            ? 'rgba(255, 107, 107, 0.16)'
            : 'rgba(110, 231, 135, 0.16)';
        ctx.lineWidth = isAligned ? 14 : 10;
        ctx.lineCap = 'round';
        ctx.setLineDash([10, 12]);
        ctx.lineDashOffset = -time * 18;
        ctx.beginPath();
        ctx.moveTo(c.x1, c.y1);
        ctx.lineTo(c.x2, c.y2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  Luthier.PrismController = PrismController;
})(window);
