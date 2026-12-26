/**
 * 超軽量 Canvas 紙吹雪 & 地雷爆発パーティクルアニメーション
 */

export class ConfettiManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.particles = [];
    this.shockwaves = [];
    this.animationId = null;
    this.isActive = false;

    if (this.canvas) {
      this.resize();
      window.addEventListener('resize', () => this.resize());
    }
  }

  resize() {
    if (!this.canvas) return;
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  start(count = 120, durationMs = 3500) {
    if (!this.canvas || !this.ctx) return;
    this.resize();
    this.stop();
    this.isActive = true;

    const colors = [
      '#ffd700', '#ff6b6b', '#48dbfb', '#1dd1a1', '#feca57',
      '#ff9ff3', '#54a0ff', '#facc15', '#ec4899', '#34d399'
    ];

    this.particles = [];
    this.shockwaves = [];
    const width = this.canvas.width;
    const height = this.canvas.height;

    for (let i = 0; i < count; i++) {
      this.particles.push({
        kind: 'confetti',
        x: width * 0.5 + (Math.random() - 0.5) * 160,
        y: height * 0.4 + (Math.random() - 0.5) * 80,
        vx: (Math.random() - 0.5) * 16,
        vy: -Math.random() * 14 - 6,
        size: Math.random() * 8 + 5,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * 360,
        rotationSpeed: (Math.random() - 0.5) * 10,
        gravity: 0.35 + Math.random() * 0.15,
        drag: 0.98,
        opacity: 1
      });
    }

    this._runLoop(durationMs);
  }

  /**
   * 地雷爆発用の火花＋衝撃波パーティクル
   */
  burstExplosion(count = 75, durationMs = 1300) {
    if (!this.canvas || !this.ctx) return;
    this.resize();
    this.stop();
    this.isActive = true;

    const colors = ['#ef4444', '#f97316', '#facc15', '#dc2626', '#fbbf24', '#374151'];
    const cx = this.canvas.width * 0.5;
    const cy = this.canvas.height * 0.45;

    this.particles = [];
    this.shockwaves = [
      { x: cx, y: cy, radius: 12, maxRadius: Math.min(this.canvas.width, this.canvas.height) * 0.55, color: 'rgba(239, 68, 68, 0.75)', lineWidth: 8 },
      { x: cx, y: cy, radius: 4, maxRadius: Math.min(this.canvas.width, this.canvas.height) * 0.38, color: 'rgba(250, 204, 21, 0.8)', lineWidth: 5 }
    ];

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 18 + 5;
      this.particles.push({
        kind: 'spark',
        x: cx + (Math.random() - 0.5) * 24,
        y: cy + (Math.random() - 0.5) * 24,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        size: Math.random() * 9 + 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * 360,
        rotationSpeed: (Math.random() - 0.5) * 16,
        gravity: 0.28,
        drag: 0.94,
        opacity: 1
      });
    }

    this._runLoop(durationMs);
  }

  _runLoop(durationMs) {
    const startTime = Date.now();

    const loop = () => {
      if (!this.isActive) return;
      const elapsed = Date.now() - startTime;
      const progress = elapsed / durationMs;

      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

      // 衝撃波の描画
      for (const sw of this.shockwaves) {
        const swProgress = Math.min(1, progress * 1.6);
        const currentR = sw.radius + (sw.maxRadius - sw.radius) * swProgress;
        const alpha = Math.max(0, 1 - swProgress);
        if (alpha > 0) {
          this.ctx.save();
          this.ctx.beginPath();
          this.ctx.arc(sw.x, sw.y, currentR, 0, Math.PI * 2);
          this.ctx.strokeStyle = sw.color;
          this.ctx.globalAlpha = alpha;
          this.ctx.lineWidth = sw.lineWidth * (1 - swProgress * 0.6);
          this.ctx.stroke();
          this.ctx.restore();
        }
      }

      let aliveCount = 0;
      for (const p of this.particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.vx *= p.drag;
        if (p.kind === 'spark') {
          p.vy *= p.drag;
        }
        p.rotation += p.rotationSpeed;

        const fadeStart = p.kind === 'spark' ? 0.35 : 0.6;
        if (progress > fadeStart) {
          p.opacity = Math.max(0, 1 - (progress - fadeStart) / (1 - fadeStart));
        }

        if (p.y < this.canvas.height + 40 && p.opacity > 0) {
          aliveCount++;
          this.ctx.save();
          this.ctx.translate(p.x, p.y);
          this.ctx.rotate((p.rotation * Math.PI) / 180);
          this.ctx.fillStyle = p.color;
          this.ctx.globalAlpha = p.opacity;
          if (p.kind === 'spark') {
            this.ctx.beginPath();
            this.ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
            this.ctx.fill();
          } else {
            this.ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
          }
          this.ctx.restore();
        }
      }

      if (elapsed < durationMs && aliveCount > 0) {
        this.animationId = requestAnimationFrame(loop);
      } else {
        this.stop();
      }
    };

    this.animationId = requestAnimationFrame(loop);
  }

  stop() {
    this.isActive = false;
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
    if (this.ctx && this.canvas) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
    this.particles = [];
    this.shockwaves = [];
  }
}
