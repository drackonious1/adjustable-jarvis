import { hexToRgb, mixRgb, rgba } from './color.js';

const TAU = Math.PI * 2;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const MATRIX_GLYPHS = '01アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン0123456789ABCDEF';

/** Full-viewport background that draws grid, stars, or matrix rain on one canvas. */
export class BackgroundFX {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.t = 0;
    this.mode = 'grid';
    this.modeKey = '';
    this.stars = [];
    this.gridStars = [];
    this.rain = [];

    this.resize = this.resize.bind(this);
    window.addEventListener('resize', this.resize, { passive: true });
    this.resize();
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.max(1, Math.round(this.w * this.dpr));
    this.canvas.height = Math.max(1, Math.round(this.h * this.dpr));
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.modeKey = '';
  }

  areaFactor() {
    const base = 1440 * 900;
    return clamp((this.w * this.h) / base, 0.38, 1.7);
  }

  build(settings) {
    this.mode = settings.background;
    const density = clamp(Number(settings.particleDensity) || 0, 0, 100);
    this.modeKey = `${this.mode}|${density}|${this.w}x${this.h}|${this.dpr}`;
    const area = this.areaFactor();

    if (this.mode === 'stars') {
      const count = Math.round((34 + density * 1.75) * area);
      this.stars = Array.from({ length: count }, () => {
        const big = Math.random() < 0.09;
        return {
          x: Math.random() * (this.w + 20),
          y: Math.random() * (this.h + 20),
          radius: big ? 1.3 + Math.random() * 1.3 : 0.45 + Math.random() * 1.05,
          alpha: 0.3 + Math.random() * 0.65,
          twinkle: 0.55 + Math.random() * 1.6,
          phase: Math.random() * TAU,
          driftX: (Math.random() - 0.5) * 5,
          driftY: (Math.random() - 0.5) * 3.5,
          tint: Math.random(),
          big,
        };
      });
    }

    if (this.mode === 'grid') {
      const count = Math.round((14 + density * 0.35) * area);
      this.gridStars = Array.from({ length: count }, () => ({
        x: Math.random() * this.w,
        y: Math.random() * this.h * 0.54,
        radius: 0.4 + Math.random() * 0.9,
        alpha: 0.12 + Math.random() * 0.35,
        phase: Math.random() * TAU,
      }));
    }

    if (this.mode === 'matrix') {
      const spacing = 37 - density * 0.11;
      const columns = Math.max(10, Math.ceil(this.w / spacing));
      this.rain = Array.from({ length: columns }, (_, index) => {
        const len = 8 + Math.floor(Math.random() * 16);
        const step = 19;
        return {
          x: (index + 0.5) * (this.w / columns) + (Math.random() - 0.5) * 7,
          y: Math.random() * (this.h + len * step * 2) - 80,
          speed: 55 + Math.random() * 150,
          len,
          step,
          seed: Math.floor(Math.random() * 97),
          alpha: 0.34 + Math.random() * 0.52,
          head: Math.random() < 0.3 ? 1 : 0,
        };
      });
    }
  }

  frame(dt, settings, state) {
    const { ctx, w, h } = this;
    if (!w || !h) return;

    const key = `${settings.background}|${settings.particleDensity}|${w}x${h}|${this.dpr}`;
    if (key !== this.modeKey) this.build(settings);
    this.t += dt * settings.speed;

    const face = hexToRgb(settings.faceColor);
    const accent = hexToRgb(settings.accentColor);
    const white = [236, 252, 255];

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    if (this.mode === 'stars') this.drawStars(face, accent, white);
    else if (this.mode === 'matrix') this.drawMatrix(dt, settings, face, accent, white);
    else this.drawGrid(face, accent, white, state);
    ctx.restore();
  }

  drawStars(face, accent, white) {
    const { ctx, w, h, t } = this;

    // Two soft nebula glows keep the star field from feeling flat.
    const glowA = ctx.createRadialGradient(w * 0.2, h * 0.22, 0, w * 0.2, h * 0.22, Math.max(w, h) * 0.48);
    glowA.addColorStop(0, rgba(accent, 0.13));
    glowA.addColorStop(0.45, rgba(accent, 0.04));
    glowA.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = glowA;
    ctx.fillRect(0, 0, w, h);

    const glowB = ctx.createRadialGradient(w * 0.82, h * 0.68, 0, w * 0.82, h * 0.68, Math.max(w, h) * 0.42);
    glowB.addColorStop(0, rgba(face, 0.09));
    glowB.addColorStop(1, rgba(face, 0));
    ctx.fillStyle = glowB;
    ctx.fillRect(0, 0, w, h);

    const wrapW = w + 24;
    const wrapH = h + 24;
    for (const star of this.stars) {
      const x = (((star.x + t * star.driftX) % wrapW) + wrapW) % wrapW - 12;
      const y = (((star.y + t * star.driftY) % wrapH) + wrapH) % wrapH - 12;
      const twinkle = 0.6 + 0.4 * Math.sin(t * star.twinkle + star.phase);
      const alpha = star.alpha * twinkle;
      const color = star.tint < 0.45 ? white : star.tint < 0.8 ? face : accent;

      if (star.big) {
        const halo = ctx.createRadialGradient(x, y, 0, x, y, star.radius * 7);
        halo.addColorStop(0, rgba(color, alpha * 0.55));
        halo.addColorStop(1, rgba(color, 0));
        ctx.fillStyle = halo;
        ctx.fillRect(x - star.radius * 7, y - star.radius * 7, star.radius * 14, star.radius * 14);

        ctx.strokeStyle = rgba(color, alpha * 0.65);
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(x - star.radius * 4.5, y);
        ctx.lineTo(x + star.radius * 4.5, y);
        ctx.moveTo(x, y - star.radius * 4.5);
        ctx.lineTo(x, y + star.radius * 4.5);
        ctx.stroke();
      }

      ctx.fillStyle = rgba(color, alpha);
      ctx.beginPath();
      ctx.arc(x, y, star.radius, 0, TAU);
      ctx.fill();
    }
  }

  drawGrid(face, accent, white) {
    const { ctx, w, h, t } = this;
    const horizon = h * 0.63;
    const floor = h - horizon;
    const cx = w * 0.5;

    // Quiet sky points above the horizon.
    for (const star of this.gridStars) {
      const alpha = star.alpha * (0.65 + 0.35 * Math.sin(t * 0.9 + star.phase));
      ctx.fillStyle = rgba(white, alpha);
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.radius, 0, TAU);
      ctx.fill();
    }

    // Aurora strip hugging the horizon.
    const sky = ctx.createLinearGradient(0, horizon - 150, 0, horizon + 12);
    sky.addColorStop(0, rgba(accent, 0));
    sky.addColorStop(0.72, rgba(accent, 0.075));
    sky.addColorStop(1, rgba(face, 0.17));
    ctx.fillStyle = sky;
    ctx.fillRect(0, horizon - 150, w, 164);

    const sun = ctx.createRadialGradient(cx, horizon, 0, cx, horizon, Math.min(w * 0.42, 380));
    sun.addColorStop(0, rgba(face, 0.2));
    sun.addColorStop(0.35, rgba(accent, 0.08));
    sun.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = sun;
    ctx.fillRect(cx - Math.min(w * 0.42, 380), horizon - Math.min(w * 0.42, 380), Math.min(w * 0.84, 760), Math.min(w * 0.42, 380) * 2);

    // Floor wash.
    const floorWash = ctx.createLinearGradient(0, horizon, 0, h);
    floorWash.addColorStop(0, rgba(face, 0.08));
    floorWash.addColorStop(0.35, rgba(accent, 0.03));
    floorWash.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = floorWash;
    ctx.fillRect(0, horizon, w, floor);

    // Perspective floor grid.
    ctx.save();
    ctx.lineCap = 'butt';

    // Radial lines from the vanishing point.
    const spread = Math.max(w * 0.115, 74);
    for (let i = -14; i <= 14; i += 1) {
      const bottomX = cx + i * spread;
      const grad = ctx.createLinearGradient(cx, horizon, bottomX, h);
      grad.addColorStop(0, rgba(face, 0.0));
      grad.addColorStop(0.22, rgba(face, 0.11));
      grad.addColorStop(1, rgba(i % 2 === 0 ? face : accent, 0.24));
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, horizon);
      ctx.lineTo(bottomX, h);
      ctx.stroke();
    }

    // Horizontal rails that move toward the viewer.
    const rails = 22;
    const phase = (t * 0.1) % 1;
    for (let i = 0; i < rails; i += 1) {
      const f = (i + phase) / rails;
      const y = horizon + floor * Math.pow(f, 2.35);
      const alpha = 0.025 + f * f * 0.2;
      ctx.strokeStyle = rgba(face, alpha);
      ctx.lineWidth = 0.7 + f * 1.05;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Horizon light bar.
    const line = ctx.createLinearGradient(0, 0, w, 0);
    line.addColorStop(0, rgba(face, 0));
    line.addColorStop(0.22, rgba(accent, 0.5));
    line.addColorStop(0.5, rgba(white, 0.9));
    line.addColorStop(0.78, rgba(accent, 0.5));
    line.addColorStop(1, rgba(face, 0));
    ctx.shadowColor = rgba(face, 0.9);
    ctx.shadowBlur = 18;
    ctx.strokeStyle = line;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    ctx.lineTo(w, horizon);
    ctx.stroke();
    ctx.restore();
  }

  drawMatrix(dt, settings, face, accent, white) {
    const { ctx, w, h, t } = this;
    const glyphs = MATRIX_GLYPHS;
    const fontSize = 15;

    ctx.save();
    ctx.font = `600 ${fontSize}px "Rajdhani", "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    for (const col of this.rain) {
      col.y += dt * col.speed * settings.speed;
      const trail = col.len * col.step;
      if (col.y - trail > h + 20) {
        col.y = -Math.random() * 160;
        col.len = 8 + Math.floor(Math.random() * 16);
        col.speed = 55 + Math.random() * 150;
        col.seed = Math.floor(Math.random() * 97);
      }

      for (let k = 0; k < col.len; k += 1) {
        const y = col.y - k * col.step;
        if (y < -col.step || y > h + col.step) continue;

        const life = 1 - k / col.len;
        const alpha = col.alpha * Math.pow(life, 1.8) * (k === 0 ? 1.35 : 1);
        const rowIndex = Math.floor((col.y - y) / col.step);
        const flicker = Math.floor(t * 2.2 + col.seed + rowIndex * 0.73);
        const char = glyphs[(col.seed * 7 + rowIndex * 11 + flicker * 5) % glyphs.length];

        if (k === 0) {
          // Bright leading glyph plus one soft echo instead of a per-column blur.
          ctx.fillStyle = rgba(face, Math.min(0.3, alpha * 0.35));
          ctx.fillText(char, col.x, y + 2);
          ctx.fillStyle = rgba(white, Math.min(0.94, alpha * 1.2));
        } else {
          const tint = mixRgb(accent, face, life);
          ctx.fillStyle = rgba(mixRgb(tint, white, k < 3 ? 0.4 : 0.08), Math.min(0.8, alpha));
        }
        ctx.fillText(char, col.x, y);
      }
    }

    // Soft dark fade at the top and bottom keeps the rain behind the HUD.
    const topFade = ctx.createLinearGradient(0, 0, 0, h * 0.28);
    topFade.addColorStop(0, 'rgba(1, 5, 12, 0.62)');
    topFade.addColorStop(1, 'rgba(1, 5, 12, 0)');
    ctx.fillStyle = topFade;
    ctx.fillRect(0, 0, w, h * 0.28);

    const bottomFade = ctx.createLinearGradient(0, h * 0.7, 0, h);
    bottomFade.addColorStop(0, 'rgba(1, 5, 12, 0)');
    bottomFade.addColorStop(1, 'rgba(1, 5, 12, 0.55)');
    ctx.fillStyle = bottomFade;
    ctx.fillRect(0, h * 0.7, w, h * 0.3);
    ctx.restore();
  }
}
