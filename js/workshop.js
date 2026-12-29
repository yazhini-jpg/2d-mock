(function (global) {
  'use strict';

  const Luthier = (global.Luthier = global.Luthier || {});
  const CFG = Luthier.CONFIG;
  const P = CFG.PALETTE;

  // Deterministic pseudo-random helper for consistent textures & props
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  class WorkshopRenderer {
    constructor() {
      this.W = CFG.WORLD_WIDTH;
      this.H = CFG.WORLD_HEIGHT;

      this.woodPattern = null;
      this.plasterPattern = null;
      this.dustMotes = [];
      this.ripples = [];
      this.stringVibe = {
        guitar: 0,
        cello: 0,
        violin_mold: 0,
        hanging_violins: 0
      };
      this.floorShavings = [];

      this._initProceduralAssets();
      this._initParticles();
    }

    _initProceduralAssets() {
      // 1) Procedural oak wood grain pattern (offscreen canvas)
      const woodCanvas = document.createElement('canvas');
      woodCanvas.width = 256;
      woodCanvas.height = 128;
      const wctx = woodCanvas.getContext('2d');
      const wrng = mulberry32(1419);

      wctx.fillStyle = '#9c6b37';
      wctx.fillRect(0, 0, 256, 128);

      for (let i = 0; i < 64; i++) {
        const y = i * 2 + (wrng() - 0.5) * 1.2;
        const alpha = 0.05 + wrng() * 0.11;
        wctx.strokeStyle = wrng() > 0.4 ? `rgba(56, 30, 12, ${alpha})` : `rgba(225, 178, 114, ${alpha * 0.8})`;
        wctx.lineWidth = 0.8 + wrng() * 1.8;
        wctx.beginPath();
        wctx.moveTo(0, y);
        const amp = 1.5 + wrng() * 4.5;
        const phase = wrng() * Math.PI * 2;
        for (let x = 0; x <= 256; x += 32) {
          wctx.lineTo(x, y + Math.sin(x * 0.03 + phase) * amp);
        }
        wctx.stroke();
      }
      // Subtle knot
      wctx.strokeStyle = 'rgba(48, 26, 10, 0.22)';
      wctx.lineWidth = 1.2;
      for (let r = 3; r <= 12; r += 3) {
        wctx.beginPath();
        wctx.ellipse(180, 62, r * 2.1, r * 0.65, 0.08, 0, Math.PI * 2);
        wctx.stroke();
      }
      this.woodPatternCanvas = woodCanvas;

      // 2) Aged lime plaster wall texture
      const plasterCanvas = document.createElement('canvas');
      plasterCanvas.width = 256;
      plasterCanvas.height = 256;
      const pctx = plasterCanvas.getContext('2d');
      const prng = mulberry32(1904);

      pctx.fillStyle = P.plasterMid;
      pctx.fillRect(0, 0, 256, 256);

      for (let i = 0; i < 420; i++) {
        const x = prng() * 256;
        const y = prng() * 256;
        const r = 4 + prng() * 26;
        const light = prng() > 0.45;
        pctx.fillStyle = light
          ? `rgba(255, 245, 224, ${0.02 + prng() * 0.045})`
          : `rgba(110, 79, 46, ${0.02 + prng() * 0.04})`;
        pctx.beginPath();
        pctx.arc(x, y, r, 0, Math.PI * 2);
        pctx.fill();
      }
      // Fine grain specks
      for (let i = 0; i < 600; i++) {
        pctx.fillStyle = `rgba(60, 40, 22, ${0.03 + prng() * 0.05})`;
        pctx.fillRect(prng() * 256, prng() * 256, 1.5, 1.5);
      }
      this.plasterCanvas = plasterCanvas;

      // 3) Curled wood shavings on bench & floor
      const srng = mulberry32(777);
      for (let i = 0; i < 36; i++) {
        this.floorShavings.push({
          x: 240 + srng() * 980,
          y: 660 + srng() * 120,
          r: 4 + srng() * 9,
          rot: srng() * Math.PI * 2,
          tone: srng() > 0.4 ? '#dfbc84' : '#c69959'
        });
      }
    }

    _initParticles() {
      const rng = mulberry32(2026);
      for (let i = 0; i < 64; i++) {
        this.dustMotes.push({
          x: 80 + rng() * (this.W - 160),
          y: 80 + rng() * (this.H - 160),
          size: 1.0 + rng() * 2.2,
          vx: 4 + rng() * 9,
          vy: -3 + rng() * 7,
          phase: rng() * Math.PI * 2,
          alpha: 0.25 + rng() * 0.5
        });
      }
    }

    triggerAcousticRipple(x, y, hotspotId) {
      this.ripples.push({
        x,
        y,
        r: 12,
        maxR: hotspotId === 'cello' ? 140 : 110,
        alpha: 0.9,
        color: hotspotId === 'periscope' ? '#8de3ff' : P.brassBright
      });
      if (hotspotId && hotspotId in this.stringVibe) {
        this.stringVibe[hotspotId] = 1.0;
      }
    }

    update(dt) {
      // Drift golden dust motes
      for (const m of this.dustMotes) {
        m.x += m.vx * dt;
        m.y += (m.vy + Math.sin(m.phase) * 3.5) * dt;
        m.phase += dt * 1.1;
        if (m.x > this.W + 20) m.x = -16;
        if (m.y < 50) m.y = this.H - 40;
        if (m.y > this.H - 20) m.y = 70;
      }

      // Decay acoustic sound ripples
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const rp = this.ripples[i];
        rp.r += 118 * dt;
        rp.alpha -= 1.05 * dt;
        if (rp.alpha <= 0 || rp.r > rp.maxR) {
          this.ripples.splice(i, 1);
        }
      }

      // Decay string vibrations
      for (const key of Object.keys(this.stringVibe)) {
        if (this.stringVibe[key] > 0) {
          this.stringVibe[key] = Math.max(0, this.stringVibe[key] - dt * 0.85);
        }
      }
    }

    _ensurePatterns(ctx) {
      if (!this.woodPattern) {
        this.woodPattern = ctx.createPattern(this.woodPatternCanvas, 'repeat');
      }
      if (!this.plasterPattern) {
        this.plasterPattern = ctx.createPattern(this.plasterCanvas, 'repeat');
      }
    }

    /**
     * Render complete Level 1: Acoustic Workshop scene in world coordinates.
     */
    render(ctx, time, state) {
      this._ensurePatterns(ctx);
      const { hoveredId, visitedIds, parallaxX, parallaxY, isPlaying, levelId, thermalPhase } = state;

      // Subtle background parallax shift for diorama depth
      ctx.save();
      ctx.translate(parallaxX * -0.25, parallaxY * -0.2);
      this._drawBackArchitecture(ctx, time);
      this._drawWindow(ctx, time);
      this._drawWallClock(ctx, time);
      this._drawShelfLeft(ctx);
      this._drawBlueprints(ctx, hoveredId === 'blueprints');
      this._drawHangingInstruments(ctx, time, hoveredId === 'hanging_violins');
      this._drawToolWall(ctx, time, hoveredId === 'tool_wall');
      ctx.restore();

      // Floor plane
      ctx.save();
      ctx.translate(parallaxX * -0.08, parallaxY * -0.08);
      this._drawFloor(ctx);
      ctx.restore();

      // Midground furniture & instruments
      ctx.save();
      this._drawLeaningTonewood(ctx);
      this._drawStandingCello(ctx, time, hoveredId === 'cello');
      this._drawStool(ctx);
      this._drawPrimaryWorkbench(ctx, time, hoveredId === 'guitar');
      this._drawSecondaryWorkbench(ctx, time, hoveredId === 'violin_mold', hoveredId === 'periscope');
      this._drawHangingLamp(ctx, time);
      ctx.restore();

      // Sunbeams, dust motes & lighting overlay
      ctx.save();
      this._drawSunbeams(ctx, time);
      this._drawDustMotes(ctx, time);
      this._drawRipples(ctx);
      ctx.restore();

      // Subtle interactive brass hotspot highlights during active play
      if (isPlaying) {
        if (levelId === 2) {
          this._drawLevel2SplitLaneOverlay(ctx, thermalPhase);
        } else if (levelId === 3) {
          this._drawLevel3ThermalChamberOverlay(ctx, thermalPhase);
        } else if (levelId === 4) {
          this._drawLevel4DissonanceOverlay(ctx, time, thermalPhase);
        } else if (levelId === 5) {
          this._drawLevel5GrandWorkshopOverlay(ctx, time, thermalPhase);
        }
        this._drawHotspotIndicators(ctx, hoveredId, visitedIds, time);
      }
    }

    _drawLevel5GrandWorkshopOverlay(ctx, time, thermalPhase) {
      const lvl5 = CFG.LEVELS && CFG.LEVELS[5];
      if (!lvl5) return;
      const expandPad = thermalPhase === 'expansion' ? 14 : -4;
      ctx.save();

      // Enhanced dramatic grand-workshop shadow & golden spotlighting
      const grandGlow = ctx.createRadialGradient(this.W * 0.5, this.H * 0.45, 120, this.W * 0.5, this.H * 0.45, 760);
      grandGlow.addColorStop(0, 'rgba(255, 200, 110, 0.08)');
      grandGlow.addColorStop(1, 'rgba(8, 4, 12, 0.48)');
      ctx.fillStyle = grandGlow;
      ctx.fillRect(0, 0, this.W, this.H);

      // Five interconnected workshop section dividers
      ctx.strokeStyle = 'rgba(242, 208, 132, 0.28)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 8]);
      for (const sx of [485, 690, 895, 1100]) {
        ctx.beginPath();
        ctx.moveTo(sx, 120);
        ctx.lineTo(sx, 620);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      ctx.font = 'bold 10px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = 'rgba(242, 208, 132, 0.78)';
      ctx.fillText('SEC I', 360, 148);
      ctx.fillText('SEC II', 565, 148);
      ctx.fillText('SEC III', 770, 148);
      ctx.fillText('SEC IV', 975, 148);
      ctx.fillText('SEC V', 1180, 148);

      // Vibrating acoustic strings
      for (let i = 0; i < lvl5.acousticStrings.length; i++) {
        const st = lvl5.acousticStrings[i];
        const midX = (st.x1 + st.x2) * 0.5 + Math.sin(time * 26 + i * 2) * 4.5;
        const midY = (st.y1 + st.y2) * 0.5;
        ctx.strokeStyle = 'rgba(255, 214, 138, 0.72)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(st.x1, st.y1);
        ctx.quadraticCurveTo(midX, midY, st.x2, st.y2);
        ctx.stroke();
      }

      // Temperature-sensitive & moving obstacles with drop shadows
      for (const obs of lvl5.obstacles) {
        if (obs.activePhase && obs.activePhase !== thermalPhase) continue;
        const ox = obs.x - expandPad * 0.5;
        const oy = obs.y - expandPad * 0.5;
        const ow = Math.max(12, obs.w + expandPad);
        const oh = Math.max(12, obs.h + expandPad);

        ctx.fillStyle = 'rgba(10, 5, 2, 0.45)';
        ctx.fillRect(ox + 5, oy + 7, ow, oh);
        ctx.fillStyle = thermalPhase === 'expansion' ? '#8c3f1c' : '#3a576e';
        ctx.fillRect(ox, oy, ow, oh);
        ctx.strokeStyle = thermalPhase === 'expansion' ? '#ffae66' : '#9cdbff';
        ctx.lineWidth = 2;
        ctx.strokeRect(ox, oy, ow, oh);
      }

      ctx.restore();
    }

    _drawLevel4DissonanceOverlay(ctx, time, thermalPhase) {
      const lvl4 = CFG.LEVELS && CFG.LEVELS[4];
      if (!lvl4) return;
      const expandPad = thermalPhase === 'expansion' ? 14 : -4;
      ctx.save();

      // Darker nocturnal dissonance atmosphere wash
      ctx.fillStyle = 'rgba(10, 6, 18, 0.36)';
      ctx.fillRect(0, 0, this.W, this.H);

      // Four interconnected workshop section dividers
      ctx.strokeStyle = 'rgba(220, 120, 140, 0.28)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 8]);
      for (const sx of [535, 790, 1035]) {
        ctx.beginPath();
        ctx.moveTo(sx, 120);
        ctx.lineTo(sx, 620);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      ctx.font = 'bold 10px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = 'rgba(240, 160, 175, 0.72)';
      ctx.fillText('SEC I', 390, 150);
      ctx.fillText('SEC II', 640, 150);
      ctx.fillText('SEC III', 885, 150);
      ctx.fillText('SEC IV', 1125, 150);

      // Visible vibrating acoustic strings
      for (let i = 0; i < lvl4.acousticStrings.length; i++) {
        const st = lvl4.acousticStrings[i];
        const midX = (st.x1 + st.x2) * 0.5 + Math.sin(time * 24 + i * 2) * 4;
        const midY = (st.y1 + st.y2) * 0.5;
        ctx.strokeStyle = 'rgba(255, 198, 120, 0.65)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(st.x1, st.y1);
        ctx.quadraticCurveTo(midX, midY, st.x2, st.y2);
        ctx.stroke();
      }

      // Dissonance obstacles
      for (const obs of lvl4.obstacles) {
        const ox = obs.x - expandPad * 0.5;
        const oy = obs.y - expandPad * 0.5;
        const ow = Math.max(12, obs.w + expandPad);
        const oh = Math.max(12, obs.h + expandPad);
        ctx.fillStyle = 'rgba(56, 24, 34, 0.9)';
        ctx.fillRect(ox, oy, ow, oh);
        ctx.strokeStyle = '#e06c85';
        ctx.lineWidth = 2;
        ctx.strokeRect(ox, oy, ow, oh);
      }

      ctx.restore();
    }

    _drawLevel3ThermalChamberOverlay(ctx, thermalPhase) {
      const lvl3 = CFG.LEVELS && CFG.LEVELS[3];
      if (!lvl3) return;
      const expandPad = thermalPhase === 'expansion' ? 14 : -4;
      ctx.save();

      // Three interconnected workshop section dividers & labels
      ctx.strokeStyle = 'rgba(212, 166, 86, 0.22)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(640, 120);
      ctx.lineTo(640, 620);
      ctx.moveTo(930, 120);
      ctx.lineTo(930, 620);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = 'bold 10px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = 'rgba(242, 208, 132, 0.6)';
      ctx.fillText('WEST CHAMBER', 400, 155);
      ctx.fillText('CENTRAL CORE', 735, 155);
      ctx.fillText('EAST CHAMBER', 1030, 155);

      // Draw temperature-sensitive narrow passage gates & moving acoustic obstacles
      for (const obs of lvl3.obstacles) {
        if (obs.activePhase && obs.activePhase !== thermalPhase) continue;
        const ox = obs.x - expandPad * 0.5;
        const oy = obs.y - expandPad * 0.5;
        const ow = Math.max(12, obs.w + expandPad);
        const oh = Math.max(12, obs.h + expandPad);

        ctx.fillStyle = 'rgba(14, 7, 3, 0.38)';
        ctx.fillRect(ox + 4, oy + 6, ow, oh);
        ctx.fillStyle = thermalPhase === 'expansion' ? '#9e4b1e' : '#4b687d';
        ctx.fillRect(ox, oy, ow, oh);
        ctx.strokeStyle = thermalPhase === 'expansion' ? '#ff9d52' : '#8dd0f5';
        ctx.lineWidth = 2;
        ctx.strokeRect(ox, oy, ow, oh);
      }
      ctx.restore();
    }

    _drawLevel2SplitLaneOverlay(ctx, thermalPhase) {
      const lvl2 = CFG.LEVELS && CFG.LEVELS[2];
      if (!lvl2) return;
      const expandPad = thermalPhase === 'expansion' ? 14 : -4;
      ctx.save();

      // Subtle lane labels
      ctx.font = 'bold 10px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = 'rgba(242, 208, 132, 0.55)';
      ctx.fillText('UPPER LANE', 345, 250);
      ctx.fillText('LOWER LANE', 345, 492);

      // Draw wooden obstacles & central lane partitions (expanding/contracting with temperature)
      for (const obs of lvl2.obstacles) {
        const ox = obs.x - expandPad * 0.5;
        const oy = obs.y - expandPad * 0.5;
        const ow = Math.max(12, obs.w + expandPad);
        const oh = Math.max(12, obs.h + expandPad);

        ctx.fillStyle = 'rgba(14, 7, 3, 0.35)';
        ctx.fillRect(ox + 4, oy + 6, ow, oh);

        ctx.fillStyle = thermalPhase === 'expansion' ? '#7d4922' : '#5e3c22';
        ctx.fillRect(ox, oy, ow, oh);
        ctx.fillStyle = thermalPhase === 'expansion' ? '#a66835' : '#7b5434';
        ctx.fillRect(ox + 2, oy + 2, ow - 4, 6);
        ctx.strokeStyle = thermalPhase === 'expansion' ? '#d98c45' : '#5a7a94';
        ctx.lineWidth = 2;
        ctx.strokeRect(ox, oy, ow, oh);
      }
      ctx.restore();
    }

    /**
     * Render the G1419 Brass Periscope X-Ray Lens overlay in screen coordinates.
     */
    renderPeriscopeLens(ctx, screenX, screenY, worldToScreen, time, hoveredHotspot) {
      const R = CFG.PERISCOPE_RADIUS;
      ctx.save();

      // Outer drop shadow around scope housing
      ctx.beginPath();
      ctx.arc(screenX, screenY, R + 12, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fill();

      // Clip interior optical glass area
      ctx.beginPath();
      ctx.arc(screenX, screenY, R, 0, Math.PI * 2);
      ctx.clip();

      // Blueprint optical tint wash
      const lensGrad = ctx.createRadialGradient(screenX, screenY, R * 0.15, screenX, screenY, R);
      lensGrad.addColorStop(0, 'rgba(30, 74, 102, 0.32)');
      lensGrad.addColorStop(0.75, 'rgba(18, 48, 70, 0.56)');
      lensGrad.addColorStop(1, 'rgba(8, 22, 34, 0.85)');
      ctx.fillStyle = lensGrad;
      ctx.fillRect(screenX - R, screenY - R, R * 2, R * 2);

      // Subtle blueprint coordinate grid inside lens
      ctx.strokeStyle = 'rgba(170, 224, 255, 0.16)';
      ctx.lineWidth = 1;
      const gridStep = 22;
      const ox = screenX % gridStep;
      const oy = screenY % gridStep;
      ctx.beginPath();
      for (let gx = screenX - R - gridStep; gx <= screenX + R + gridStep; gx += gridStep) {
        const px = Math.floor(gx - ox) + ox;
        ctx.moveTo(px, screenY - R);
        ctx.lineTo(px, screenY + R);
      }
      for (let gy = screenY - R - gridStep; gy <= screenY + R + gridStep; gy += gridStep) {
        const py = Math.floor(gy - oy) + oy;
        ctx.moveTo(screenX - R, py);
        ctx.lineTo(screenX + R, py);
      }
      ctx.stroke();

      // Internal acoustic X-ray schematic hints over hotspots!
      this._drawPeriscopeXraySchematics(ctx, worldToScreen, time);

      // Precision brass/cyan optical crosshairs
      ctx.strokeStyle = 'rgba(242, 208, 132, 0.72)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(screenX - R, screenY);
      ctx.lineTo(screenX - 18, screenY);
      ctx.moveTo(screenX + 18, screenY);
      ctx.lineTo(screenX + R, screenY);
      ctx.moveTo(screenX, screenY - R);
      ctx.lineTo(screenX, screenY - 18);
      ctx.moveTo(screenX, screenY + 18);
      ctx.lineTo(screenX, screenY + R);
      ctx.stroke();

      // Center optical reticle circle
      ctx.beginPath();
      ctx.arc(screenX, screenY, 18, 0, Math.PI * 2);
      ctx.strokeStyle = hoveredHotspot ? '#9ee8ff' : 'rgba(242, 208, 132, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Rotating faint rangefinder arc
      ctx.save();
      ctx.translate(screenX, screenY);
      ctx.rotate(time * 0.22);
      ctx.strokeStyle = 'rgba(158, 232, 255, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([12, 16]);
      ctx.beginPath();
      ctx.arc(0, 0, R - 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Glass specular highlight crescent
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(screenX - 8, screenY - 8, R - 16, Math.PI * 1.12, Math.PI * 1.52);
      ctx.stroke();

      // Bottom optical readout tag inside lens
      ctx.font = '600 10.5px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = hoveredHotspot ? '#b8f0ff' : '#f2d084';
      const label = hoveredHotspot ? hoveredHotspot.xrayTitle : 'G1419 · 2.4x PRISM READY';
      ctx.fillText(label, screenX, screenY + R - 26);

      ctx.restore();

      // Burnished brass outer bezel ring
      ctx.save();
      const ringGrad = ctx.createLinearGradient(screenX - R, screenY - R, screenX + R, screenY + R);
      ringGrad.addColorStop(0, '#f5d78e');
      ringGrad.addColorStop(0.28, '#a6762a');
      ringGrad.addColorStop(0.55, '#f0cc7c');
      ringGrad.addColorStop(0.8, '#6e4b16');
      ringGrad.addColorStop(1, '#d8aa54');

      ctx.beginPath();
      ctx.arc(screenX, screenY, R + 5, 0, Math.PI * 2);
      ctx.strokeStyle = ringGrad;
      ctx.lineWidth = 10;
      ctx.stroke();

      // Fine inner bevel
      ctx.beginPath();
      ctx.arc(screenX, screenY, R, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(28, 18, 10, 0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Brass vernier tick marks around bezel
      ctx.translate(screenX, screenY);
      ctx.strokeStyle = '#3a250a';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2;
        const inner = i % 3 === 0 ? R + 1 : R + 3.5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * inner, Math.sin(ang) * inner);
        ctx.lineTo(Math.cos(ang) * (R + 8.5), Math.sin(ang) * (R + 8.5));
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawPeriscopeXraySchematics(ctx, worldToScreen, time) {
      ctx.save();
      ctx.strokeStyle = 'rgba(154, 232, 255, 0.88)';
      ctx.lineWidth = 1.6;

      // Guitar internal X-bracing preview
      const gPos = worldToScreen(486, 514);
      ctx.save();
      ctx.translate(gPos.x, gPos.y);
      ctx.beginPath();
      ctx.moveTo(-48, -24);
      ctx.lineTo(42, 24);
      ctx.moveTo(-48, 24);
      ctx.lineTo(42, -24);
      ctx.moveTo(-22, -28);
      ctx.lineTo(28, -28);
      ctx.moveTo(-22, 28);
      ctx.lineTo(28, 28);
      ctx.stroke();
      // Pulsing resonance node inside soundhole
      const pulse = 8 + Math.sin(time * 4) * 3;
      ctx.beginPath();
      ctx.arc(-8, 0, pulse, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(242, 208, 132, 0.9)';
      ctx.stroke();
      ctx.restore();

      // Cello internal bass-bar preview
      const cPos = worldToScreen(156, 520);
      ctx.save();
      ctx.translate(cPos.x, cPos.y);
      ctx.beginPath();
      ctx.moveTo(-10, -56);
      ctx.lineTo(-10, 56);
      ctx.stroke();
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.ellipse(12, 6, 7, 16, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Violin-in-mold graduation contour lines
      const vPos = worldToScreen(1035, 515);
      ctx.save();
      ctx.translate(vPos.x, vPos.y);
      ctx.strokeStyle = 'rgba(154, 232, 255, 0.85)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, 30, 18, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }

    _drawBackArchitecture(ctx) {
      // Main plaster wall
      ctx.fillStyle = this.plasterPattern || P.plasterMid;
      ctx.fillRect(-120, 0, this.W + 240, 545);

      // Warm wall shading gradient (brighter left near window, richer warm ochre right)
      const wallShade = ctx.createLinearGradient(0, 0, this.W, 420);
      wallShade.addColorStop(0, 'rgba(255, 236, 190, 0.25)');
      wallShade.addColorStop(0.45, 'rgba(235, 204, 155, 0.06)');
      wallShade.addColorStop(1, 'rgba(65, 39, 18, 0.34)');
      ctx.fillStyle = wallShade;
      ctx.fillRect(-120, 0, this.W + 240, 545);

      // Vertical shadow corners
      const cornerL = ctx.createLinearGradient(0, 0, 120, 0);
      cornerL.addColorStop(0, 'rgba(42, 24, 12, 0.42)');
      cornerL.addColorStop(1, 'rgba(42, 24, 12, 0)');
      ctx.fillStyle = cornerL;
      ctx.fillRect(-120, 0, 240, 545);

      const cornerR = ctx.createLinearGradient(this.W - 120, 0, this.W, 0);
      cornerR.addColorStop(0, 'rgba(42, 24, 12, 0)');
      cornerR.addColorStop(1, 'rgba(42, 24, 12, 0.48)');
      ctx.fillStyle = cornerR;
      ctx.fillRect(this.W - 120, 0, 240, 545);

      // Timber vertical wall pilasters
      const pilasters = [-12, 515, 815, 1398];
      for (const px of pilasters) {
        ctx.fillStyle = P.beamDark;
        ctx.fillRect(px, 0, 26, 545);
        ctx.fillStyle = P.beamMid;
        ctx.fillRect(px + 3, 0, 16, 545);
        ctx.fillStyle = 'rgba(255, 215, 150, 0.08)';
        ctx.fillRect(px + 3, 0, 3, 545);
      }

      // Ceiling timber beams
      ctx.fillStyle = '#25150c';
      ctx.fillRect(-120, 0, this.W + 240, 48);
      ctx.fillStyle = P.beamMid;
      ctx.fillRect(-120, 36, this.W + 240, 14);
      ctx.fillStyle = 'rgba(255, 218, 160, 0.1)';
      ctx.fillRect(-120, 48, this.W + 240, 3);

      // Diagonal roof brackets
      for (const bx of [18, 525, 825, 1380]) {
        ctx.fillStyle = '#331e11';
        ctx.beginPath();
        ctx.moveTo(bx, 50);
        ctx.lineTo(bx + 36, 50);
        ctx.lineTo(bx, 96);
        ctx.closePath();
        ctx.fill();
      }

      // Wainscoting wooden paneling (lower wall)
      const wTop = 368;
      const wHeight = 166;
      ctx.fillStyle = P.wainscotDark;
      ctx.fillRect(-120, wTop, this.W + 240, wHeight);

      for (let x = -80; x < this.W + 120; x += 64) {
        ctx.fillStyle = P.wainscot;
        ctx.fillRect(x + 4, wTop + 12, 56, wHeight - 24);
        ctx.strokeStyle = 'rgba(28, 15, 7, 0.55)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 4, wTop + 12, 56, wHeight - 24);
        ctx.strokeStyle = 'rgba(235, 185, 120, 0.08)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 6, wTop + 14, 52, wHeight - 28);
      }

      // Chair rail molding
      ctx.fillStyle = P.wainscotTrim;
      ctx.fillRect(-120, wTop - 6, this.W + 240, 11);
      ctx.fillStyle = 'rgba(255, 224, 170, 0.16)';
      ctx.fillRect(-120, wTop - 6, this.W + 240, 2);

      // Baseboard
      ctx.fillStyle = '#2d1a0e';
      ctx.fillRect(-120, 522, this.W + 240, 16);
    }

    _drawWindow(ctx, time) {
      const wx = 136;
      const wy = 96;
      const ww = 228;
      const wh = 294;
      const cx = wx + ww / 2;
      const archY = wy + 104;

      // Deep timber recessed wall frame
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, archY, ww / 2 + 16, Math.PI, 0, false);
      ctx.lineTo(wx + ww + 16, wy + wh + 10);
      ctx.lineTo(wx - 16, wy + wh + 10);
      ctx.closePath();
      ctx.fillStyle = '#472c18';
      ctx.fill();
      ctx.strokeStyle = '#26160b';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Clip inside arched glass opening
      ctx.beginPath();
      ctx.arc(cx, archY, ww / 2, Math.PI, 0, false);
      ctx.lineTo(wx + ww, wy + wh);
      ctx.lineTo(wx, wy + wh);
      ctx.closePath();
      ctx.save();
      ctx.clip();

      // Warm golden afternoon sky
      const sky = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      sky.addColorStop(0, '#c8dff0');
      sky.addColorStop(0.55, '#f2e8cf');
      sky.addColorStop(1, '#ffe2a6');
      ctx.fillStyle = sky;
      ctx.fillRect(wx, wy, ww, wh);

      // Soft drifting cloud band
      const cloudShift = (time * 6) % 300;
      ctx.fillStyle = 'rgba(255, 252, 240, 0.55)';
      ctx.beginPath();
      ctx.ellipse(wx + 60 + cloudShift * 0.4, wy + 110, 65, 20, 0, 0, Math.PI * 2);
      ctx.ellipse(wx + 190 - cloudShift * 0.25, wy + 155, 58, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      // Distant warm rooftops & hillside
      ctx.fillStyle = '#9aa896';
      ctx.beginPath();
      ctx.moveTo(wx - 10, wy + wh);
      ctx.lineTo(wx - 10, wy + 225);
      ctx.quadraticCurveTo(wx + 85, wy + 192, wx + 165, wy + 218);
      ctx.quadraticCurveTo(wx + 215, wy + 204, wx + ww + 10, wy + 228);
      ctx.lineTo(wx + ww + 10, wy + wh);
      ctx.closePath();
      ctx.fill();

      // Gentle swaying cypress / maple tree silhouette outside
      const sway = Math.sin(time * 0.9) * 3.5;
      ctx.fillStyle = '#53684c';
      ctx.beginPath();
      ctx.moveTo(wx + 48, wy + wh);
      ctx.quadraticCurveTo(wx + 34, wy + 220, wx + 54 + sway, wy + 148);
      ctx.quadraticCurveTo(wx + 76, wy + 220, wx + 66, wy + wh);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.arc(wx + 188 + sway * 0.6, wy + 220, 38, 0, Math.PI * 2);
      ctx.arc(wx + 158 + sway * 0.5, wy + 240, 28, 0, Math.PI * 2);
      ctx.fillStyle = '#607552';
      ctx.fill();

      // Subtle window pane mullions
      ctx.strokeStyle = '#3d2514';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(cx, wy);
      ctx.lineTo(cx, wy + wh);
      ctx.moveTo(wx, archY + 8);
      ctx.lineTo(wx + ww, archY + 8);
      ctx.moveTo(wx, wy + 198);
      ctx.lineTo(wx + ww, wy + 198);
      ctx.stroke();

      // Arch sunburst mullions
      ctx.lineWidth = 5;
      for (const a of [-0.65, -0.2, 0.2, 0.65]) {
        ctx.beginPath();
        ctx.moveTo(cx, archY + 8);
        ctx.lineTo(cx + Math.sin(a) * 125, archY + 8 - Math.cos(a) * 125);
        ctx.stroke();
      }
      ctx.restore();

      // Crisp inner window border
      ctx.strokeStyle = '#2d1a0d';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Deep wooden sill
      ctx.fillStyle = '#734b29';
      ctx.fillRect(wx - 24, wy + wh + 2, ww + 48, 16);
      ctx.fillStyle = '#a67647';
      ctx.fillRect(wx - 24, wy + wh + 2, ww + 48, 4);

      // Potted herb & varnish bottle on sunlit sill
      ctx.fillStyle = '#b45c36';
      ctx.beginPath();
      ctx.moveTo(wx + 24, wy + wh + 2);
      ctx.lineTo(wx + 50, wy + wh + 2);
      ctx.lineTo(wx + 45, wy + wh - 24);
      ctx.lineTo(wx + 29, wy + wh - 24);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#537542';
      ctx.beginPath();
      ctx.arc(wx + 37, wy + wh - 32, 13, 0, Math.PI * 2);
      ctx.arc(wx + 28, wy + wh - 28, 8, 0, Math.PI * 2);
      ctx.arc(wx + 46, wy + wh - 29, 9, 0, Math.PI * 2);
      ctx.fill();

      // Amber glass jar catching sun on sill
      ctx.fillStyle = 'rgba(204, 114, 34, 0.85)';
      ctx.fillRect(wx + ww - 48, wy + wh - 30, 22, 32);
      ctx.fillStyle = 'rgba(255, 225, 160, 0.65)';
      ctx.fillRect(wx + ww - 44, wy + wh - 25, 4, 22);
      ctx.fillStyle = '#332014';
      ctx.fillRect(wx + ww - 45, wy + wh - 36, 16, 7);

      ctx.restore();
    }

    _drawWallClock(ctx, time) {
      const cx = 446;
      const cy = 176;
      ctx.save();

      // Pendulum case shadow
      ctx.fillStyle = 'rgba(20, 10, 4, 0.32)';
      ctx.fillRect(cx - 24, cy + 36, 56, 98);

      // Lower wooden pendulum box
      ctx.fillStyle = '#472a16';
      ctx.fillRect(cx - 28, cy + 32, 56, 96);
      ctx.strokeStyle = '#261409';
      ctx.lineWidth = 3;
      ctx.strokeRect(cx - 28, cy + 32, 56, 96);

      // Glass interior slit
      ctx.fillStyle = '#1f1209';
      ctx.fillRect(cx - 18, cy + 44, 36, 72);

      // Live swinging brass pendulum
      const swing = Math.sin(time * Math.PI * 1.0) * 0.22;
      ctx.save();
      ctx.translate(cx, cy + 38);
      ctx.rotate(swing);
      ctx.strokeStyle = '#c89643';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 62);
      ctx.stroke();
      ctx.fillStyle = '#f0cc7c';
      ctx.beginPath();
      ctx.arc(0, 62, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Clock bezel & dial
      ctx.fillStyle = '#5c381f';
      ctx.beginPath();
      ctx.arc(cx, cy, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = P.brassMid;
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.fillStyle = '#f2e6cf';
      ctx.beginPath();
      ctx.arc(cx, cy, 36, 0, Math.PI * 2);
      ctx.fill();

      // Hour ticks
      ctx.strokeStyle = '#2f1e12';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.lineWidth = i % 3 === 0 ? 2.5 : 1.3;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26);
        ctx.lineTo(cx + Math.cos(a) * 32, cy + Math.sin(a) * 32);
        ctx.stroke();
      }

      // Live clock hands (or aesthetic afternoon 3:14 + live ticking second hand)
      const now = new Date();
      const sec = now.getSeconds() + now.getMilliseconds() / 1000;
      const min = now.getMinutes() + sec / 60;
      const hr = (now.getHours() % 12) + min / 60;

      // Hour hand
      ctx.strokeStyle = '#22160c';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.sin((hr / 12) * Math.PI * 2) * 18, cy - Math.cos((hr / 12) * Math.PI * 2) * 18);
      ctx.stroke();

      // Minute hand
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.sin((min / 60) * Math.PI * 2) * 25, cy - Math.cos((min / 60) * Math.PI * 2) * 25);
      ctx.stroke();

      // Second hand
      ctx.strokeStyle = '#9f3b1e';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.sin((sec / 60) * Math.PI * 2) * 28, cy - Math.cos((sec / 60) * Math.PI * 2) * 28);
      ctx.stroke();

      ctx.fillStyle = '#c99746';
      ctx.beginPath();
      ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _drawShelfLeft(ctx) {
      // Compact wall shelf beneath clock holding varnish jars & glue pot
      const sx = 398;
      const sy = 342;
      const sw = 104;
      ctx.save();
      ctx.fillStyle = 'rgba(22, 12, 5, 0.32)';
      ctx.fillRect(sx + 6, sy + 12, sw, 10);

      // Brackets
      ctx.fillStyle = '#331e10';
      ctx.fillRect(sx + 10, sy + 8, 9, 26);
      ctx.fillRect(sx + sw - 19, sy + 8, 9, 26);

      // Plank
      ctx.fillStyle = '#7b4f2b';
      ctx.fillRect(sx, sy, sw, 11);
      ctx.fillStyle = '#b4824d';
      ctx.fillRect(sx, sy, sw, 3);

      // Glass varnish jars
      const jars = [
        { x: sx + 14, w: 18, h: 28, color: '#9c3e12' },
        { x: sx + 38, w: 15, h: 22, color: '#c47b27' },
        { x: sx + 60, w: 22, h: 32, color: '#6b2a10' }
      ];
      for (const j of jars) {
        ctx.fillStyle = j.color;
        ctx.fillRect(j.x, sy - j.h, j.w, j.h);
        ctx.fillStyle = 'rgba(255, 224, 175, 0.4)';
        ctx.fillRect(j.x + 3, sy - j.h + 4, 3, j.h - 8);
        ctx.fillStyle = '#2d1c11';
        ctx.fillRect(j.x + 2, sy - j.h - 5, j.w - 4, 6);
      }

      // Far left high shelf with stacked seasoned billets
      ctx.fillStyle = '#6f4624';
      ctx.fillRect(16, 178, 86, 10);
      ctx.fillStyle = '#dfbd85';
      ctx.fillRect(22, 162, 72, 8);
      ctx.fillStyle = '#cfa364';
      ctx.fillRect(26, 170, 68, 8);
      ctx.fillStyle = '#c18e4f';
      ctx.fillRect(20, 154, 70, 8);

      ctx.restore();
    }

    _drawBlueprints(ctx, isHovered) {
      const bx = 562;
      const by = 118;
      const bw = 232;
      const bh = 166;
      ctx.save();

      // Corkboard shadow & frame
      ctx.fillStyle = 'rgba(20, 11, 4, 0.36)';
      ctx.fillRect(bx + 7, by + 9, bw, bh);

      ctx.fillStyle = '#4c2e19';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = '#7b5535';
      ctx.fillRect(bx + 9, by + 9, bw - 18, bh - 18);

      // Left cyanotype acoustic drafting sheet
      const sx = bx + 18;
      const sy = by + 18;
      const sw = 128;
      const sh = 128;
      ctx.fillStyle = P.blueprintBlue;
      ctx.fillRect(sx, sy, sw, sh);

      // Blueprint border & hairline grid
      ctx.strokeStyle = 'rgba(215, 232, 245, 0.25)';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(sx + 5, sy + 5, sw - 10, sh - 10);

      // Stylized guitar outline + X-bracing schematic
      ctx.strokeStyle = P.blueprintInk;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(sx + 48, sy + 42, 20, Math.PI * 0.25, Math.PI * 1.75);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx + 48, sy + 82, 27, 0, Math.PI * 2);
      ctx.stroke();
      // Soundhole & bracing lines
      ctx.beginPath();
      ctx.arc(sx + 48, sy + 50, 7, 0, Math.PI * 2);
      ctx.moveTo(sx + 32, sy + 64);
      ctx.lineTo(sx + 64, sy + 96);
      ctx.moveTo(sx + 64, sy + 64);
      ctx.lineTo(sx + 32, sy + 96);
      ctx.stroke();

      // Schematic callout lines
      ctx.font = 'bold 9px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = P.blueprintInk;
      ctx.fillText('G-1419', sx + 78, sy + 24);
      ctx.font = '8px "Cascadia Code", Consolas, monospace';
      ctx.fillText('f = 196Hz', sx + 76, sy + 42);
      ctx.fillText('t = 2.8mm', sx + 76, sy + 56);
      ctx.fillText('X-BRACE', sx + 76, sy + 70);

      // Right parchment f-hole sketch pinned slightly tilted
      ctx.save();
      ctx.translate(bx + 186, by + 84);
      ctx.rotate(0.055);
      ctx.fillStyle = P.parchment;
      ctx.fillRect(-30, -56, 60, 112);
      ctx.strokeStyle = '#6c4d2d';
      ctx.lineWidth = 1.5;
      // Stylized f-hole curve
      ctx.beginPath();
      ctx.moveTo(-10, -34);
      ctx.bezierCurveTo(-18, -18, 18, 18, 10, 34);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-8, -33, 3.2, 0, Math.PI * 2);
      ctx.arc(8, 33, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#6c4d2d';
      ctx.fill();
      ctx.strokeStyle = '#8b6e4a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(18, 0);
      ctx.stroke();
      ctx.restore();

      // Brass push pins
      const pins = [
        [sx + 8, sy + 8],
        [sx + sw - 8, sy + 8],
        [bx + 184, by + 33]
      ];
      for (const [px, py] of pins) {
        ctx.fillStyle = P.brassBright;
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      if (isHovered) {
        ctx.strokeStyle = P.brassBright;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(bx - 3, by - 3, bw + 6, bh + 6);
      }

      ctx.restore();
    }

    _drawHangingInstruments(ctx, time, isHovered) {
      // Heavy iron/brass hanging rail
      const railX = 852;
      const railY = 128;
      const railW = 328;

      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(railX, railY + 5, railW, 8);
      ctx.fillStyle = '#3a2414';
      ctx.fillRect(railX, railY, railW, 9);
      ctx.fillStyle = P.brassMid;
      ctx.fillRect(railX + 12, railY - 3, 12, 15);
      ctx.fillRect(railX + railW - 24, railY - 3, 12, 15);

      const vibe = this.stringVibe.hanging_violins;

      // 4 hanging instruments gently swaying on straps
      const items = [
        { x: 902, type: 'violin', color: '#9c3e16', scale: 0.92, phase: 0.2 },
        { x: 982, type: 'mandolin', color: '#d49a47', scale: 0.96, phase: 1.5 },
        { x: 1068, type: 'violin', color: '#7a2c10', scale: 1.0, phase: 2.8 },
        { x: 1146, type: 'lute', color: '#b56a2c', scale: 0.95, phase: 4.1 }
      ];

      for (const it of items) {
        const sway = Math.sin(time * 0.8 + it.phase) * 0.02 + Math.sin(time * 22 + it.phase) * vibe * 0.045;
        ctx.save();
        ctx.translate(it.x, railY + 8);
        ctx.rotate(sway);
        ctx.scale(it.scale, it.scale);

        // Leather hanger strap
        ctx.strokeStyle = '#3c2112';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, 28);
        ctx.stroke();

        // Scroll & neck
        ctx.fillStyle = '#3b2010';
        ctx.fillRect(-4, 24, 8, 56);
        ctx.fillStyle = '#5c3116';
        ctx.beginPath();
        ctx.arc(0, 24, 7, 0, Math.PI * 2);
        ctx.fill();

        if (it.type === 'violin') {
          // Violin body silhouette
          ctx.fillStyle = it.color;
          ctx.strokeStyle = '#3a1608';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(0, 96, 22, 24, 0, 0, Math.PI * 2);
          ctx.ellipse(0, 134, 29, 30, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Varnish gloss highlight
          ctx.fillStyle = 'rgba(255, 204, 130, 0.24)';
          ctx.beginPath();
          ctx.ellipse(-9, 128, 7, 16, -0.25, 0, Math.PI * 2);
          ctx.fill();

          // F-holes
          ctx.strokeStyle = '#250e05';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-12, 114);
          ctx.quadraticCurveTo(-16, 126, -10, 136);
          ctx.moveTo(12, 114);
          ctx.quadraticCurveTo(16, 126, 10, 136);
          ctx.stroke();

          // Tailpiece & chinrest
          ctx.fillStyle = P.ebony;
          ctx.fillRect(-4, 138, 8, 22);
          ctx.beginPath();
          ctx.ellipse(-10, 152, 10, 6, -0.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (it.type === 'mandolin') {
          // Teardrop spruce mandolin
          ctx.fillStyle = it.color;
          ctx.strokeStyle = '#4a260c';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, 74);
          ctx.bezierCurveTo(28, 92, 32, 146, 0, 158);
          ctx.bezierCurveTo(-32, 146, -28, 92, 0, 74);
          ctx.fill();
          ctx.stroke();
          // Soundhole & pickguard
          ctx.fillStyle = '#251409';
          ctx.beginPath();
          ctx.ellipse(0, 114, 9, 11, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(60, 28, 12, 0.75)';
          ctx.beginPath();
          ctx.arc(10, 128, 12, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Pear-shaped baroque lute
          ctx.fillStyle = it.color;
          ctx.strokeStyle = '#45220d';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, 70);
          ctx.bezierCurveTo(36, 98, 38, 152, 0, 162);
          ctx.bezierCurveTo(-38, 152, -36, 98, 0, 70);
          ctx.fill();
          ctx.stroke();
          // Carved rosette
          ctx.strokeStyle = '#4c260e';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, 116, 13, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#2c170b';
          ctx.beginPath();
          ctx.arc(0, 116, 7, 0, Math.PI * 2);
          ctx.fill();
        }

        // Subtle strings
        ctx.strokeStyle = 'rgba(245, 234, 204, 0.65)';
        ctx.lineWidth = 0.8;
        for (let s = -2; s <= 2; s += 1.33) {
          ctx.beginPath();
          ctx.moveTo(s, 30);
          ctx.lineTo(s, 142);
          ctx.stroke();
        }

        ctx.restore();
      }

      if (isHovered) {
        ctx.strokeStyle = P.brassBright;
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.strokeRect(850, 120, 336, 186);
      }

      ctx.restore();
    }

    _drawToolWall(ctx, time, isHovered) {
      const tx = 1212;
      const ty = 152;
      const tw = 166;
      const th = 228;
      ctx.save();

      // Wooden pegboard backing
      ctx.fillStyle = '#472c18';
      ctx.fillRect(tx, ty, tw, th);
      ctx.strokeStyle = '#2a180c';
      ctx.lineWidth = 4;
      ctx.strokeRect(tx, ty, tw, th);

      // Horizontal tool rail
      ctx.fillStyle = '#6f4625';
      ctx.fillRect(tx + 8, ty + 32, tw - 16, 12);

      // Row of luthiery chisels & gouges
      for (let i = 0; i < 6; i++) {
        const cx = tx + 22 + i * 24;
        // Handle
        ctx.fillStyle = i % 2 === 0 ? '#a96d38' : '#7b431f';
        ctx.fillRect(cx - 5, ty + 16, 10, 36);
        // Brass ferrule
        ctx.fillStyle = P.brassMid;
        ctx.fillRect(cx - 5, ty + 50, 10, 5);
        // Steel blade
        ctx.fillStyle = '#bdc5cc';
        ctx.fillRect(cx - 3, ty + 55, 6, 36 + (i % 3) * 8);
      }

      // Coping saw
      ctx.strokeStyle = '#c8d0d6';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(tx + 24, ty + 128);
      ctx.lineTo(tx + 120, ty + 128);
      ctx.stroke();
      ctx.strokeStyle = '#9aa3aa';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tx + 26, ty + 128);
      ctx.lineTo(tx + 26, ty + 158);
      ctx.lineTo(tx + 118, ty + 158);
      ctx.lineTo(tx + 118, ty + 128);
      ctx.stroke();
      ctx.fillStyle = '#7b4520';
      ctx.fillRect(tx + 118, ty + 122, 28, 12);

      // Hanging brass thickness calipers
      ctx.strokeStyle = P.brassBright;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(tx + 54, ty + 190, 22, -Math.PI * 0.65, Math.PI * 0.65);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(tx + 76, ty + 190, 22, Math.PI * 0.35, Math.PI * 1.65);
      ctx.stroke();
      ctx.fillStyle = P.brassMid;
      ctx.beginPath();
      ctx.arc(tx + 65, ty + 168, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Tuning fork hanging on peg
      ctx.strokeStyle = '#dce4ea';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(tx + 118, ty + 172);
      ctx.lineTo(tx + 118, ty + 206);
      ctx.arc(tx + 125, ty + 206, 7, Math.PI, 0, true);
      ctx.lineTo(tx + 132, ty + 172);
      ctx.moveTo(tx + 125, ty + 213);
      ctx.lineTo(tx + 125, ty + 223);
      ctx.stroke();

      if (isHovered) {
        ctx.strokeStyle = P.brassBright;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(tx - 4, ty - 4, tw + 8, th + 8);
      }

      ctx.restore();
    }

    _drawFloor(ctx) {
      const fTop = 528;
      ctx.save();

      // Base warm oak gradient
      const floorGrad = ctx.createLinearGradient(0, fTop, 0, this.H);
      floorGrad.addColorStop(0, '#4d2f1a');
      floorGrad.addColorStop(0.55, '#684125');
      floorGrad.addColorStop(1, '#3b2211');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(-120, fTop, this.W + 240, this.H - fTop + 60);

      // Perspective plank seams
      ctx.strokeStyle = 'rgba(26, 14, 6, 0.45)';
      ctx.lineWidth = 2;
      const numPlanks = 18;
      for (let i = -2; i <= numPlanks + 2; i++) {
        const topX = (i / numPlanks) * this.W;
        const botX = this.W / 2 + (topX - this.W / 2) * 1.48;
        ctx.beginPath();
        ctx.moveTo(topX, fTop);
        ctx.lineTo(botX, this.H + 40);
        ctx.stroke();
      }

      // Horizontal floorboard cross-joints
      for (const y of [564, 616, 682, 758]) {
        ctx.strokeStyle = 'rgba(28, 15, 7, 0.25)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-120, y);
        ctx.lineTo(this.W + 120, y);
        ctx.stroke();
      }

      // Subtle woven Persian-style workshop rug under primary bench
      ctx.save();
      ctx.fillStyle = '#5e2c20';
      ctx.beginPath();
      ctx.moveTo(310, 628);
      ctx.lineTo(800, 628);
      ctx.lineTo(875, 775);
      ctx.lineTo(235, 775);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#9e7440';
      ctx.lineWidth = 5;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(218, 180, 118, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(336, 646);
      ctx.lineTo(776, 646);
      ctx.lineTo(834, 754);
      ctx.lineTo(278, 754);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();

      // Scattered curled wood shavings on floor
      for (const sh of this.floorShavings) {
        ctx.save();
        ctx.translate(sh.x, sh.y);
        ctx.rotate(sh.rot);
        ctx.strokeStyle = sh.tone;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, sh.r, 0, Math.PI * 1.45);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }

    _drawLeaningTonewood(ctx) {
      // Leaning seasoned maple planks on far left edge
      ctx.save();
      ctx.fillStyle = '#c89b62';
      ctx.beginPath();
      ctx.moveTo(14, 640);
      ctx.lineTo(54, 340);
      ctx.lineTo(74, 342);
      ctx.lineTo(42, 645);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#5c3b1c';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#e0be86';
      ctx.beginPath();
      ctx.moveTo(36, 650);
      ctx.lineTo(68, 380);
      ctx.lineTo(88, 382);
      ctx.lineTo(62, 655);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    _drawStandingCello(ctx, time, isHovered) {
      const cx = 156;
      const cy = 540;
      const vibe = this.stringVibe.cello;
      ctx.save();

      // Contact shadow
      ctx.fillStyle = 'rgba(18, 9, 4, 0.48)';
      ctx.beginPath();
      ctx.ellipse(cx + 8, 696, 62, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      // Wooden A-frame cello stand
      ctx.strokeStyle = '#472a15';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 42, 692);
      ctx.lineTo(cx, 592);
      ctx.lineTo(cx + 42, 692);
      ctx.stroke();

      // Endpin
      ctx.strokeStyle = '#c7ced4';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, 636);
      ctx.lineTo(cx, 694);
      ctx.stroke();

      // Neck & scroll
      ctx.fillStyle = '#5b2f16';
      ctx.fillRect(cx - 7, 396, 14, 110);
      // Tuning pegs
      ctx.fillStyle = P.ebony;
      ctx.fillRect(cx - 18, 408, 36, 5);
      ctx.fillRect(cx - 17, 422, 34, 5);
      // Scroll head
      ctx.fillStyle = '#733b1a';
      ctx.beginPath();
      ctx.arc(cx, 394, 12, 0, Math.PI * 2);
      ctx.fill();

      // Rich varnished cello body
      const bodyGrad = ctx.createLinearGradient(cx - 56, cy, cx + 56, cy);
      bodyGrad.addColorStop(0, '#5a210d');
      bodyGrad.addColorStop(0.35, '#b8541e');
      bodyGrad.addColorStop(0.7, '#943c14');
      bodyGrad.addColorStop(1, '#4c1a09');

      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = '#2d0f05';
      ctx.lineWidth = 2.5;

      // Upper bout
      ctx.beginPath();
      ctx.ellipse(cx, 502, 42, 46, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Lower bout
      ctx.beginPath();
      ctx.ellipse(cx, 586, 56, 58, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Sunlit varnish sheen on left shoulder
      ctx.fillStyle = 'rgba(255, 220, 150, 0.25)';
      ctx.beginPath();
      ctx.ellipse(cx - 24, 564, 13, 30, -0.22, 0, Math.PI * 2);
      ctx.fill();

      // Fingerboard & tailpiece
      ctx.fillStyle = P.ebony;
      ctx.fillRect(cx - 8, 434, 16, 118);
      ctx.beginPath();
      ctx.moveTo(cx - 9, 594);
      ctx.lineTo(cx + 9, 594);
      ctx.lineTo(cx + 6, 636);
      ctx.lineTo(cx - 6, 636);
      ctx.closePath();
      ctx.fill();

      // F-holes
      ctx.strokeStyle = '#210b03';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 26, 536);
      ctx.bezierCurveTo(cx - 34, 558, cx - 18, 578, cx - 26, 596);
      ctx.moveTo(cx + 26, 536);
      ctx.bezierCurveTo(cx + 34, 558, cx + 18, 578, cx + 26, 596);
      ctx.stroke();

      // Bridge
      ctx.fillStyle = '#e7c68c';
      ctx.fillRect(cx - 16, 574, 32, 6);

      // Vibrating cello strings
      ctx.strokeStyle = '#f2e4c2';
      ctx.lineWidth = 1.25;
      for (let i = -1.5; i <= 1.5; i += 1) {
        const sx = cx + i * 3.8;
        const amp = vibe * Math.sin(time * 38 + i) * 3.5;
        ctx.beginPath();
        ctx.moveTo(sx, 408);
        ctx.quadraticCurveTo(sx + amp, 530, sx, 594);
        ctx.stroke();
      }

      if (isHovered) {
        ctx.strokeStyle = P.brassBright;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(cx, 540, 68, 162, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawStool(ctx) {
      const sx = 270;
      const sy = 602;
      ctx.save();

      // Floor shadow
      ctx.fillStyle = 'rgba(18, 9, 4, 0.42)';
      ctx.beginPath();
      ctx.ellipse(sx, 714, 42, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      // Turned legs
      ctx.strokeStyle = '#533219';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx - 18, sy + 6);
      ctx.lineTo(sx - 30, 710);
      ctx.moveTo(sx + 18, sy + 6);
      ctx.lineTo(sx + 30, 710);
      ctx.moveTo(sx, sy + 8);
      ctx.lineTo(sx, 704);
      ctx.stroke();

      // Footrest rung
      ctx.strokeStyle = '#6f4523';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(sx - 24, 672);
      ctx.lineTo(sx + 24, 672);
      ctx.stroke();

      // Round wooden seat
      ctx.fillStyle = '#8b5930';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 42, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ba854d';
      ctx.beginPath();
      ctx.ellipse(sx, sy - 4, 42, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _drawPrimaryWorkbench(ctx, time, guitarHovered) {
      const bx = 294;
      const by = 508;
      const bw = 492;
      const topH = 44;

      ctx.save();

      // Floor shadow beneath heavy bench
      ctx.fillStyle = 'rgba(14, 7, 3, 0.48)';
      ctx.fillRect(bx + 12, 704, bw - 8, 22);

      // Thick mortise legs
      const legs = [bx + 26, bx + bw - 54];
      for (const lx of legs) {
        ctx.fillStyle = '#472a15';
        ctx.fillRect(lx, by + topH, 28, 174);
        ctx.fillStyle = '#663f22';
        ctx.fillRect(lx, by + topH, 10, 174);
      }

      // Lower stretcher shelf
      ctx.fillStyle = '#57361d';
      ctx.fillRect(bx + 42, 650, bw - 84, 16);
      // Stacked tonewood blocks under bench
      ctx.fillStyle = '#cfa366';
      ctx.fillRect(bx + 80, 628, 92, 22);
      ctx.fillStyle = '#b98849';
      ctx.fillRect(bx + 188, 634, 86, 16);
      ctx.fillStyle = '#dfc08b';
      ctx.fillRect(bx + 300, 626, 78, 24);

      // Bench front apron with dovetail accents
      ctx.fillStyle = P.benchApron;
      ctx.fillRect(bx, by + topH - 2, bw, 36);
      ctx.strokeStyle = '#311c0c';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by + topH - 2, bw, 36);

      // Front wooden vise on left side of bench
      ctx.fillStyle = '#734723';
      ctx.fillRect(bx + 46, by + topH + 2, 72, 28);
      ctx.strokeStyle = '#2d1a0b';
      ctx.strokeRect(bx + 46, by + topH + 2, 72, 28);
      ctx.fillStyle = P.brassMid;
      ctx.beginPath();
      ctx.arc(bx + 82, by + topH + 16, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5d391b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(bx + 54, by + topH + 26);
      ctx.lineTo(bx + 110, by + topH + 6);
      ctx.stroke();

      // Tabletop perspective slab
      ctx.fillStyle = this.woodPattern || P.benchTopMid;
      ctx.beginPath();
      ctx.moveTo(bx + 26, by - 28);
      ctx.lineTo(bx + bw - 22, by - 28);
      ctx.lineTo(bx + bw, by + topH);
      ctx.lineTo(bx, by + topH);
      ctx.closePath();
      ctx.fill();

      // Sunlit warmth across top surface
      const topLight = ctx.createLinearGradient(bx, by - 28, bx + bw, by + topH);
      topLight.addColorStop(0, 'rgba(255, 226, 165, 0.34)');
      topLight.addColorStop(0.55, 'rgba(235, 190, 120, 0.08)');
      topLight.addColorStop(1, 'rgba(65, 36, 14, 0.28)');
      ctx.fillStyle = topLight;
      ctx.fill();

      // Front bevel lip
      ctx.fillStyle = '#7a4d26';
      ctx.fillRect(bx, by + topH - 12, bw, 12);
      ctx.fillStyle = 'rgba(255, 228, 178, 0.26)';
      ctx.fillRect(bx, by + topH - 12, bw, 2.5);

      // Small benchtop props: brass ruler, rosin cake, curled shavings
      ctx.fillStyle = P.brassMid;
      ctx.fillRect(bx + 356, by + 16, 86, 5);
      // Ledger notebook
      ctx.save();
      ctx.translate(bx + 422, by - 4);
      ctx.rotate(-0.14);
      ctx.fillStyle = '#3c2519';
      ctx.fillRect(-30, -18, 60, 36);
      ctx.fillStyle = P.parchment;
      ctx.fillRect(-26, -15, 24, 30);
      ctx.fillRect(2, -15, 24, 30);
      ctx.restore();
      // Amber rosin cake
      ctx.fillStyle = '#b4621d';
      ctx.beginPath();
      ctx.ellipse(bx + 332, by + 10, 11, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // === PARLOR ACOUSTIC GUITAR resting on cradle ===
      this._drawGuitarOnBench(ctx, 486, 514, time, guitarHovered);

      ctx.restore();
    }

    _drawGuitarOnBench(ctx, gx, gy, time, isHovered) {
      const vibe = this.stringVibe.guitar;
      ctx.save();
      ctx.translate(gx, gy);

      // Padded cradle shadow
      ctx.fillStyle = 'rgba(30, 16, 7, 0.4)';
      ctx.beginPath();
      ctx.ellipse(-6, 16, 108, 36, 0, 0, Math.PI * 2);
      ctx.fill();

      // Cradle blocks
      ctx.fillStyle = '#5c3920';
      ctx.fillRect(-94, -18, 12, 42);
      ctx.fillRect(36, -14, 12, 36);

      // Guitar rosewood side thickness (depth)
      ctx.fillStyle = '#4e2715';
      ctx.beginPath();
      ctx.ellipse(-42, 6, 58, 40, 0, 0, Math.PI * 2);
      ctx.ellipse(26, 6, 42, 31, 0, 0, Math.PI * 2);
      ctx.fill();

      // Spruce soundboard top
      const topGrad = ctx.createLinearGradient(-100, -40, 70, 35);
      topGrad.addColorStop(0, '#f0cf92');
      topGrad.addColorStop(0.55, '#dfb06a');
      topGrad.addColorStop(1, '#c38e49');
      ctx.fillStyle = topGrad;
      ctx.strokeStyle = '#4e2912';
      ctx.lineWidth = 2.5;

      // Lower bout
      ctx.beginPath();
      ctx.ellipse(-42, 0, 58, 40, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Upper bout
      ctx.beginPath();
      ctx.ellipse(26, 0, 42, 31, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Smooth waist blend matching spruce gradient
      ctx.fillStyle = topGrad;
      ctx.fillRect(-16, -24, 24, 48);

      // Soundhole + decorative rosette rings
      ctx.strokeStyle = '#6f3e1e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-8, 0, 19, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = P.brassBright;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(-8, 0, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#1f120a';
      ctx.beginPath();
      ctx.arc(-8, 0, 14, 0, Math.PI * 2);
      ctx.fill();

      // Ebony bridge & bone saddle
      ctx.fillStyle = P.ebony;
      ctx.fillRect(-68, -16, 10, 32);
      ctx.fillStyle = '#f3e8d2';
      ctx.fillRect(-64, -12, 2.5, 24);

      // Neck & fretboard extending right
      ctx.fillStyle = '#2d1c14';
      ctx.fillRect(10, -7.5, 118, 15);
      // Brass fret wires
      ctx.strokeStyle = '#c8b288';
      ctx.lineWidth = 1;
      for (let fx = 22; fx <= 118; fx += 9.5) {
        ctx.beginPath();
        ctx.moveTo(fx, -7);
        ctx.lineTo(fx, 7);
        ctx.stroke();
      }
      // Headstock & tuning machines
      ctx.fillStyle = '#3f2213';
      ctx.beginPath();
      ctx.moveTo(128, -9);
      ctx.lineTo(156, -12);
      ctx.lineTo(156, 12);
      ctx.lineTo(128, 9);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = P.brassBright;
      for (const py of [-14, 14]) {
        for (const px of [136, 144, 152]) {
          ctx.beginPath();
          ctx.arc(px, py, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 6 guitar strings with live pluck oscillation
      ctx.strokeStyle = 'rgba(247, 236, 206, 0.9)';
      for (let i = 0; i < 6; i++) {
        const sy = -5.5 + i * 2.2;
        const amp = vibe * Math.sin(time * 48 + i * 1.4) * 3.8;
        ctx.lineWidth = 0.7 + (5 - i) * 0.12;
        ctx.beginPath();
        ctx.moveTo(-63, sy);
        ctx.quadraticCurveTo(30, sy + amp, 128, sy);
        ctx.stroke();
      }

      if (isHovered) {
        ctx.strokeStyle = P.brassBright;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-114, -46, 280, 96, 16);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawSecondaryWorkbench(ctx, time, violinHovered, periscopeHovered) {
      const bx = 918;
      const by = 514;
      const bw = 398;
      const topH = 40;

      ctx.save();

      // Floor shadow
      ctx.fillStyle = 'rgba(14, 7, 3, 0.46)';
      ctx.fillRect(bx + 12, 706, bw - 10, 20);

      // Legs
      ctx.fillStyle = '#422613';
      ctx.fillRect(bx + 26, by + topH, 24, 168);
      ctx.fillRect(bx + bw - 50, by + topH, 24, 168);

      // Cross brace
      ctx.fillStyle = '#5a361b';
      ctx.fillRect(bx + 42, 656, bw - 84, 13);

      // Front apron
      ctx.fillStyle = '#54331a';
      ctx.fillRect(bx, by + topH - 2, bw, 32);

      // Tabletop surface
      ctx.fillStyle = this.woodPattern || P.benchTopMid;
      ctx.beginPath();
      ctx.moveTo(bx + 20, by - 26);
      ctx.lineTo(bx + bw - 18, by - 26);
      ctx.lineTo(bx + bw, by + topH);
      ctx.lineTo(bx, by + topH);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(40, 22, 8, 0.22)';
      ctx.fill();

      // Lip
      ctx.fillStyle = '#704421';
      ctx.fillRect(bx, by + topH - 10, bw, 10);

      // === VIOLIN-IN-MOLD ===
      this._drawViolinMold(ctx, 1035, 514, time, violinHovered);

      // === G1419 BRASS PERISCOPE standing prominently on right bench ===
      this._drawBrassPeriscope(ctx, 1188, 510, time, periscopeHovered);

      // Ceramic brush crock & amber varnish bottle on right edge
      ctx.fillStyle = '#a89f8d';
      ctx.fillRect(1262, 480, 26, 36);
      ctx.fillStyle = '#3a2212';
      ctx.fillRect(1267, 456, 3, 28);
      ctx.fillRect(1274, 452, 3, 30);
      ctx.fillRect(1281, 460, 3, 24);
      ctx.fillStyle = '#d4b885';
      ctx.fillRect(1266, 450, 5, 8);

      ctx.restore();
    }

    _drawViolinMold(ctx, x, y, time, isHovered) {
      ctx.save();
      ctx.translate(x, y);

      // Walnut outer mold block
      ctx.fillStyle = '#472a16';
      ctx.beginPath();
      ctx.roundRect(-72, -32, 144, 66, 12);
      ctx.fill();
      ctx.strokeStyle = '#261409';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Carved spruce violin plate inside mold
      ctx.fillStyle = '#e3c083';
      ctx.strokeStyle = '#8b5c2d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(-26, 0, 26, 22, 0, 0, Math.PI * 2);
      ctx.ellipse(22, 0, 20, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Subtle cam clamps gripping the mold
      const clamps = [
        [-60, -28],
        [-22, -30],
        [44, -26],
        [20, 28]
      ];
      for (const [cx, cy] of clamps) {
        ctx.fillStyle = P.brassMid;
        ctx.beginPath();
        ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2a180d';
        ctx.fillRect(cx - 2, cy - 10, 4, 8);
      }

      if (isHovered) {
        ctx.strokeStyle = P.brassBright;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-78, -38, 156, 78, 14);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawBrassPeriscope(ctx, x, y, time, isHovered) {
      ctx.save();
      ctx.translate(x, y);

      // Contact shadow
      ctx.fillStyle = 'rgba(20, 10, 4, 0.42)';
      ctx.beginPath();
      ctx.ellipse(0, 14, 34, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // Heavy cast brass tripod base
      ctx.fillStyle = P.brassDark;
      ctx.beginPath();
      ctx.ellipse(0, 10, 28, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = P.brassMid;
      ctx.fillRect(-10, -4, 20, 16);

      // Vertical burnished brass optical column
      const colGrad = ctx.createLinearGradient(-11, 0, 11, 0);
      colGrad.addColorStop(0, '#785219');
      colGrad.addColorStop(0.35, '#f4d389');
      colGrad.addColorStop(0.7, '#b5812f');
      colGrad.addColorStop(1, '#5d3d10');
      ctx.fillStyle = colGrad;
      ctx.fillRect(-10, -76, 20, 74);

      // Center focusing ring & micrometer knob
      ctx.fillStyle = '#8b6120';
      ctx.fillRect(-14, -40, 28, 10);
      ctx.fillStyle = P.brassBright;
      ctx.beginPath();
      ctx.arc(19, -35, 6, 0, Math.PI * 2);
      ctx.fill();

      // Upper 45-degree prism housing box
      ctx.fillStyle = colGrad;
      ctx.beginPath();
      ctx.roundRect(-24, -104, 48, 32, 6);
      ctx.fill();
      ctx.strokeStyle = '#4e330d';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Glowing cyan-tinted objective prism lens (pulses gently)
      const glow = 0.55 + Math.sin(time * 2.4) * 0.18;
      ctx.fillStyle = `rgba(120, 224, 255, ${glow})`;
      ctx.beginPath();
      ctx.ellipse(-18, -88, 7, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = P.brassBright;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Eyepiece barrel pointing right
      ctx.fillStyle = '#3b240d';
      ctx.fillRect(22, -95, 12, 14);

      // Subtle engraved badge
      ctx.fillStyle = '#2f1c08';
      ctx.font = 'bold 6.5px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('G1419', 0, -85);

      if (isHovered) {
        ctx.strokeStyle = '#9ee8ff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-38, -112, 82, 134, 10);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawHangingLamp(ctx, time) {
      const lx = 498;
      const sway = Math.sin(time * 0.55) * 2.5;
      ctx.save();

      // Cord
      ctx.strokeStyle = '#1f1610';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx + sway, 248);
      ctx.stroke();

      // Conical green/brass banker-workshop shade
      ctx.translate(lx + sway, 248);
      ctx.fillStyle = '#2e4e3d';
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(14, 0);
      ctx.lineTo(44, 28);
      ctx.lineTo(-44, 28);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = P.brassMid;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Warm glowing bulb
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(0, 29, 9, 0, Math.PI * 2);
      ctx.fill();

      // Soft warm light cone onto guitar workbench
      const cone = ctx.createRadialGradient(0, 32, 12, 0, 180, 245);
      cone.addColorStop(0, 'rgba(255, 224, 148, 0.28)');
      cone.addColorStop(0.55, 'rgba(255, 210, 120, 0.09)');
      cone.addColorStop(1, 'rgba(255, 200, 100, 0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(-36, 28);
      ctx.lineTo(36, 28);
      ctx.lineTo(240, 290);
      ctx.lineTo(-240, 290);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    _drawSunbeams(ctx, time) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const pulse = 0.085 + Math.sin(time * 0.4) * 0.012;

      const beam1 = ctx.createLinearGradient(150, 120, 620, 740);
      beam1.addColorStop(0, `rgba(255, 232, 168, ${pulse * 1.45})`);
      beam1.addColorStop(0.65, `rgba(255, 218, 138, ${pulse * 0.7})`);
      beam1.addColorStop(1, 'rgba(255, 210, 120, 0)');
      ctx.fillStyle = beam1;
      ctx.beginPath();
      ctx.moveTo(150, 118);
      ctx.lineTo(352, 118);
      ctx.lineTo(760, 760);
      ctx.lineTo(365, 760);
      ctx.closePath();
      ctx.fill();

      const beam2 = ctx.createLinearGradient(210, 180, 880, 620);
      beam2.addColorStop(0, `rgba(255, 236, 178, ${pulse * 0.8})`);
      beam2.addColorStop(1, 'rgba(255, 220, 140, 0)');
      ctx.fillStyle = beam2;
      ctx.beginPath();
      ctx.moveTo(220, 160);
      ctx.lineTo(355, 220);
      ctx.lineTo(940, 640);
      ctx.lineTo(660, 640);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    _drawDustMotes(ctx, time) {
      ctx.save();
      for (const m of this.dustMotes) {
        // Brighten motes passing through the diagonal sunbeam band
        const inBeam = m.x > 140 + m.y * 0.25 && m.x < 430 + m.y * 0.55;
        const alpha = m.alpha * (inBeam ? 1.0 : 0.26) * (0.75 + Math.sin(time * 2 + m.phase) * 0.25);
        ctx.fillStyle = `rgba(255, 238, 185, ${alpha})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawRipples(ctx) {
      ctx.save();
      for (const rp of this.ripples) {
        ctx.strokeStyle = rp.color;
        ctx.globalAlpha = Math.max(0, rp.alpha);
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawHotspotIndicators(ctx, hoveredId, visitedIds, time) {
      ctx.save();
      for (const hs of CFG.HOTSPOTS) {
        const cx = hs.x + hs.w / 2;
        const cy = hs.y + hs.h / 2;
        const isHovered = hs.id === hoveredId;
        const isVisited = visitedIds.has(hs.id);

        if (isHovered || !isVisited) {
          const r = isHovered ? 9 : 5.5 + Math.sin(time * 3 + cx) * 1.4;
          ctx.beginPath();
          ctx.arc(cx, hs.y + 12, r, 0, Math.PI * 2);
          ctx.fillStyle = isHovered ? '#f5d78e' : 'rgba(242, 208, 132, 0.55)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(28, 16, 8, 0.75)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  Luthier.WorkshopRenderer = WorkshopRenderer;
})(window);
