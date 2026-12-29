(function (global) {
  'use strict';

  const Luthier = (global.Luthier = global.Luthier || {});
  const CFG = Luthier.CONFIG;
  const P = CFG.PALETTE;

  /**
   * Phase 3: Slowly patrolling Clockwork Workshop Sentry.
   * Moves steadily along a horizontal patrol route across the workshop benches
   * and can intercept optical beams.
   */
  class SentryPatrol {
    constructor(customConfig) {
      const sc = customConfig || CFG.SENTRY;
      this.config = sc;
      this.x = sc.startX;
      this.y = sc.y;
      this.minX = sc.minX;
      this.maxX = sc.maxX;
      this.speed = sc.speed;
      this.radius = sc.radius;
      this.dir = sc.dir || 1; // 1 = right, -1 = left
      this.pauseTimer = 0;
      this.isBlockingBeam = false;
      // Phase 15: Synchronized patrol window
      this.syncPeriod = sc.syncPeriod || 0;
      this.syncWindow = sc.syncWindow || 0;
      this.syncTimer = sc.syncOffset || 0;
      this.inSafeWindow = false;
      this.isMaster = Boolean(sc.isMaster);
    }

    reset() {
      const sc = this.config || CFG.SENTRY;
      this.x = sc.startX;
      this.y = sc.y;
      this.dir = sc.dir || 1;
      this.pauseTimer = 0;
      this.isBlockingBeam = false;
      this.syncTimer = sc.syncOffset || 0;
      this.inSafeWindow = false;
      this.isMaster = Boolean(sc.isMaster);
    }

    update(dt) {
      if (this.syncPeriod > 0) {
        this.syncTimer = (this.syncTimer + dt) % this.syncPeriod;
        this.inSafeWindow = this.syncTimer >= (this.syncPeriod - this.syncWindow);
        if (this.inSafeWindow) {
          return; // Synchronized pause creates a temporary safe window
        }
      }

      if (this.pauseTimer > 0) {
        this.pauseTimer = Math.max(0, this.pauseTimer - dt);
        return;
      }

      this.x += this.dir * this.speed * dt;
      if (this.x >= this.maxX) {
        this.x = this.maxX;
        this.dir = -1;
        this.pauseTimer = 0.65;
      } else if (this.x <= this.minX) {
        this.x = this.minX;
        this.dir = 1;
        this.pauseTimer = 0.65;
      }
    }

    /**
     * Ray-circle intersection test for optical beam collision.
     * Returns distance t along ray if hit, or null.
     */
    intersectRay(ox, oy, dx, dy, maxT) {
      const fx = ox - this.x;
      const fy = oy - this.y;
      const b = 2 * (fx * dx + fy * dy);
      const c = fx * fx + fy * fy - this.radius * this.radius;
      const disc = b * b - 4 * c;
      if (disc < 0) return null;

      const sqrtDisc = Math.sqrt(disc);
      const t1 = (-b - sqrtDisc) / 2;
      const t2 = (-b + sqrtDisc) / 2;
      if (t1 > 12 && t1 < maxT) return t1;
      if (t2 > 12 && t2 < maxT) return t2;
      return null;
    }

    render(ctx, time, isPlaying) {
      const x = this.x;
      const y = this.y;
      const bob = Math.sin(time * 4.5) * 2.2;

      ctx.save();

      // Subtle patrol track rail
      if (isPlaying) {
        ctx.strokeStyle = 'rgba(212, 166, 86, 0.16)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 8]);
        ctx.beginPath();
        ctx.moveTo(this.minX, y + 30);
        ctx.lineTo(this.maxX, y + 30);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Contact shadow
      ctx.fillStyle = 'rgba(14, 7, 3, 0.42)';
      ctx.beginPath();
      ctx.ellipse(x, y + 30, 22, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(x, y + bob);

      // Clockwork brass wheeled base
      ctx.fillStyle = '#4a3014';
      ctx.beginPath();
      ctx.roundRect(-16, 12, 32, 14, 5);
      ctx.fill();
      ctx.fillStyle = P.brassMid;
      ctx.beginPath();
      ctx.arc(-10, 26, 5, 0, Math.PI * 2);
      ctx.arc(10, 26, 5, 0, Math.PI * 2);
      ctx.fill();

      // Cylindrical brass automaton torso
      const bodyGrad = ctx.createLinearGradient(-15, 0, 15, 0);
      bodyGrad.addColorStop(0, '#6e4b18');
      bodyGrad.addColorStop(0.4, '#e8c170');
      bodyGrad.addColorStop(1, '#583b12');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.roundRect(-14, -14, 28, 28, 6);
      ctx.fill();
      ctx.strokeStyle = '#33200a';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Rotating top sensor dome
      ctx.fillStyle = '#3d280f';
      ctx.beginPath();
      ctx.arc(0, -14, 12, Math.PI, 0);
      ctx.fill();

      // Glowing optical sentry eye (Master Sentry has crimson core)
      const eyeX = this.dir * 6;
      const eyeColor = this.isBlockingBeam ? '#ff5c5c' : this.isMaster ? '#ff7eb6' : '#ffae42';
      ctx.fillStyle = eyeColor;
      ctx.beginPath();
      ctx.arc(eyeX, -4, this.isMaster ? 6.5 : 5.5, 0, Math.PI * 2);
      ctx.fill();

      // Master Sentry brass halo crown
      if (this.isMaster) {
        ctx.strokeStyle = '#ffd97d';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -18, 15, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      }

      const eyeGlow = ctx.createRadialGradient(eyeX, -4, 2, eyeX, -4, 24);
      eyeGlow.addColorStop(0, this.isBlockingBeam ? 'rgba(255, 85, 85, 0.55)' : 'rgba(255, 174, 66, 0.35)');
      eyeGlow.addColorStop(1, 'rgba(255, 85, 85, 0)');
      ctx.fillStyle = eyeGlow;
      ctx.beginPath();
      ctx.arc(eyeX, -4, 24, 0, Math.PI * 2);
      ctx.fill();

      // Alert ring when blocking beam, or cyan/green ring during synchronized safe window
      if (this.isBlockingBeam && isPlaying) {
        ctx.strokeStyle = 'rgba(255, 107, 107, 0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, this.radius + 4 + Math.sin(time * 10) * 2, 0, Math.PI * 2);
        ctx.stroke();
      } else if (this.inSafeWindow && isPlaying) {
        ctx.strokeStyle = 'rgba(110, 231, 135, 0.85)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, this.radius + 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Movement direction chevron indicator above sentry
      if (isPlaying && !this.inSafeWindow) {
        ctx.fillStyle = 'rgba(242, 208, 132, 0.8)';
        ctx.beginPath();
        const cx = this.dir * 12;
        ctx.moveTo(cx + this.dir * 6, -28);
        ctx.lineTo(cx - this.dir * 2, -32);
        ctx.lineTo(cx - this.dir * 2, -24);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }
  }

  Luthier.SentryPatrol = SentryPatrol;
})(window);
