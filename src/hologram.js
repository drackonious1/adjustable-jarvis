import { hexToRgb, mixRgb, rgba } from './color.js';

const TAU = Math.PI * 2;
const WHITE = [255, 255, 255];
const HOT = [244, 254, 255];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const lerp = (a, b, t) => a + (b - a) * t;
const fract = (value) => value - Math.floor(value);
const approach = (current, target, factor) => current + (target - current) * factor;

/* Face circuit half-traces. Mirrored halves are drawn on both sides. */
const FACE_TRACE_HALVES = [
  { points: [[0, -168], [0, -147]], mirror: false },
  { points: [[0, -147], [-22, -126], [-22, -108], [-32, -94]], mirror: true },
  { points: [[84, -72], [68, -72], [58, -62], [58, -48]], mirror: true },
  { points: [[82, 18], [66, 18], [52, 32], [52, 46], [40, 58]], mirror: true },
  { points: [[65, 70], [52, 70], [42, 80], [42, 90]], mirror: true },
];

const BODY_TRACE_HALVES = [
  { points: [[-44, 142], [-44, 158], [-30, 172]], mirror: true },
  { points: [[150, 162], [130, 176], [112, 186], [112, 200]], mirror: true },
  { points: [[206, 214], [186, 214], [170, 226], [170, 240]], mirror: true },
  { points: [[78, 174], [60, 190], [60, 206]], mirror: true },
];

function buildTraces(halfList) {
  const traces = [];
  halfList.forEach((half, index) => {
    const signs = half.mirror ? [-1, 1] : [1];
    for (const sign of signs) {
      const points = half.points.map(([x, y]) => [x * sign, y]);
      const segments = [];
      let total = 0;
      for (let i = 1; i < points.length; i += 1) {
        const length = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
        segments.push(length);
        total += length;
      }
      traces.push({
        points,
        segments,
        total,
        colorKey: index % 2 === 0 ? 'face' : 'accent',
        phase: (index * 0.271 + (sign < 0 ? 0.41 : 0)) % 1,
        speed: 0.085 + (index % 4) * 0.022,
      });
    }
  });
  return traces;
}

function pointOnTrace(trace, progress) {
  const wrapped = fract(progress);
  let distance = wrapped * trace.total;
  for (let i = 0; i < trace.segments.length; i += 1) {
    const length = trace.segments[i];
    if (distance <= length || i === trace.segments.length - 1) {
      const f = length > 0 ? clamp(distance / length, 0, 1) : 0;
      const a = trace.points[i];
      const b = trace.points[i + 1];
      return { x: lerp(a[0], b[0], f), y: lerp(a[1], b[1], f) };
    }
    distance -= length;
  }
  const last = trace.points[trace.points.length - 1];
  return { x: last[0], y: last[1] };
}

function buildFacePath() {
  const path = new Path2D();
  path.moveTo(0, -184);
  path.bezierCurveTo(-40, -184, -84, -160, -93, -114);
  path.bezierCurveTo(-99, -88, -96, -58, -92, -34);
  path.bezierCurveTo(-89, -10, -89, 12, -85, 33);
  path.bezierCurveTo(-78, 64, -61, 88, -31, 102);
  path.bezierCurveTo(-18, 108, -8, 110, 0, 110);
  path.bezierCurveTo(8, 110, 18, 108, 31, 102);
  path.bezierCurveTo(61, 88, 78, 64, 85, 33);
  path.bezierCurveTo(89, 12, 89, -10, 92, -34);
  path.bezierCurveTo(96, -58, 99, -88, 93, -114);
  path.bezierCurveTo(84, -160, 40, -184, 0, -184);
  path.closePath();
  return path;
}

function buildBodyPath() {
  const path = new Path2D();
  path.moveTo(-58, 134);
  path.bezierCurveTo(-92, 142, -148, 154, -188, 178);
  path.bezierCurveTo(-222, 198, -242, 222, -248, 252);
  path.lineTo(248, 252);
  path.bezierCurveTo(242, 222, 222, 198, 188, 178);
  path.bezierCurveTo(148, 154, 92, 142, 58, 134);
  path.closePath();
  return path;
}

function buildNeckPath() {
  const path = new Path2D();
  path.moveTo(-39, 92);
  path.bezierCurveTo(-36, 112, -41, 130, -57, 142);
  path.lineTo(57, 142);
  path.bezierCurveTo(41, 130, 36, 112, 39, 92);
  path.closePath();
  return path;
}

function buildCollarPath() {
  const path = new Path2D();
  path.moveTo(-58, 133);
  path.lineTo(-40, 158);
  path.lineTo(-27, 173);
  path.lineTo(0, 186);
  path.lineTo(27, 173);
  path.lineTo(40, 158);
  path.lineTo(58, 133);
  path.lineTo(36, 146);
  path.lineTo(0, 167);
  path.lineTo(-36, 146);
  path.closePath();
  return path;
}

function buildSideContour() {
  const path = new Path2D();
  path.moveTo(58, 134);
  path.bezierCurveTo(92, 142, 148, 154, 188, 178);
  path.bezierCurveTo(222, 198, 242, 222, 248, 252);
  return path;
}

function buildShoulderPlate() {
  const path = new Path2D();
  path.moveTo(76, 170);
  path.bezierCurveTo(108, 176, 134, 190, 150, 208);
  path.bezierCurveTo(130, 222, 106, 228, 78, 232);
  path.bezierCurveTo(66, 214, 66, 188, 76, 170);
  path.closePath();
  return path;
}

function buildShoulderSeam() {
  const path = new Path2D();
  path.moveTo(146, 160);
  path.bezierCurveTo(128, 176, 108, 190, 84, 200);
  path.bezierCurveTo(104, 210, 130, 212, 156, 206);
  return path;
}

function buildArmSeam() {
  const path = new Path2D();
  path.moveTo(226, 204);
  path.bezierCurveTo(208, 218, 188, 230, 160, 240);
  path.bezierCurveTo(186, 244, 214, 246, 236, 240);
  return path;
}

function buildEarPath() {
  const path = new Path2D();
  path.moveTo(86, -51);
  path.lineTo(100, -45);
  path.lineTo(106, -19);
  path.lineTo(101, 8);
  path.lineTo(89, 25);
  path.bezierCurveTo(94, 6, 96, -28, 86, -51);
  path.closePath();
  return path;
}

function buildEarTrace() {
  const path = new Path2D();
  path.moveTo(93, -37);
  path.lineTo(98, -16);
  path.lineTo(94, 5);
  return path;
}

function drawArc(ctx, radius, start, sweep, width, color, alpha, blur, glowScale) {
  ctx.save();
  ctx.strokeStyle = rgba(color, alpha);
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.shadowColor = rgba(color, 0.95);
  ctx.shadowBlur = blur * glowScale;
  ctx.beginPath();
  ctx.arc(0, 0, radius, start, start + sweep);
  ctx.stroke();
  ctx.restore();
}

/**
 * Procedural jellyfish-light hologram: an android face and shoulders drawn
 * entirely on a 2D canvas. Nothing is loaded from outside the bundle.
 */
export class HoloRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.scale = 1;
    this.cx = 0;
    this.cy = 0;
    this.isSmall = false;
    this.t = 0;

    this.particles = [];
    this.particleCount = -1;

    this.pose = { listen: 0, think: 0, speak: 0 };
    this.mouth = 0.035;
    this.blinkTimer = 1.7;
    this.blinkElapsed = 0;
    this.blinkDuration = 0.16;
    this.blinking = false;
    this.blinkAmount = 0;

    this.faceTraces = buildTraces(FACE_TRACE_HALVES);
    this.bodyTraces = buildTraces(BODY_TRACE_HALVES);

    this.facePath = buildFacePath();
    this.bodyPath = buildBodyPath();
    this.neckPath = buildNeckPath();
    this.collarPath = buildCollarPath();
    this.sideContour = buildSideContour();
    this.shoulderPlate = buildShoulderPlate();
    this.shoulderSeam = buildShoulderSeam();
    this.armSeam = buildArmSeam();
    this.earPath = buildEarPath();
    this.earTrace = buildEarTrace();

    this.style = null;
    this.eye = { open: 1, lookX: 0, lookY: 0 };

    this.resize = this.resize.bind(this);
    if ('ResizeObserver' in window) {
      this.observer = new ResizeObserver(this.resize);
      this.observer.observe(canvas);
    }
    window.addEventListener('resize', this.resize, { passive: true });
    this.resize();
  }

  resize() {
    const w = Math.max(1, this.canvas.clientWidth || 0);
    const h = Math.max(1, this.canvas.clientHeight || 0);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === this.w && h === this.h && dpr === this.dpr) return;

    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.isSmall = w < 520;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.scale = Math.min(w / 455, h / 440);
    this.cx = w / 2;
    this.cy = h * 0.49;
    this.particleCount = -1;
  }

  ensureParticles(density) {
    const count = Math.round((clamp(density, 0, 100) / 100) * (this.isSmall ? 56 : 86));
    if (count === this.particleCount) return;
    this.particleCount = count;
    this.particles = Array.from({ length: count }, (_, index) => {
      const bokeh = Math.random() < 0.14;
      return {
        x: -242 + Math.random() * 484,
        y: -204 + Math.random() * 446,
        radius: bokeh ? 2.3 + Math.random() * 1.7 : 0.65 + Math.random() * 1.5,
        alpha: bokeh ? 0.17 + Math.random() * 0.16 : 0.34 + Math.random() * 0.5,
        phase: Math.random() * TAU,
        speed: 0.35 + Math.random() * 1.1,
        tint: Math.random(),
        front: index % 3 !== 0,
      };
    });
  }

  frame(dt, settings, state) {
    const { ctx, w, h } = this;
    if (w < 2 || h < 2) return;

    const dtReal = clamp(dt, 0.001, 0.05);
    const dtScaled = dtReal * settings.speed;
    this.t += dtScaled;
    const t = this.t;

    this.ensureParticles(settings.particleDensity);

    // Pose fades between states instead of snapping.
    const poseRate = 1 - Math.exp(-6.5 * dtReal);
    this.pose.listen = approach(this.pose.listen, state === 'listening' ? 1 : 0, poseRate);
    this.pose.think = approach(this.pose.think, state === 'thinking' ? 1 : 0, poseRate);
    this.pose.speak = approach(this.pose.speak, state === 'speaking' ? 1 : 0, poseRate);

    // Blink on a loose, natural timer in animation time.
    this.blinkTimer -= dtScaled;
    if (!this.blinking && this.blinkTimer <= 0) {
      this.blinking = true;
      this.blinkElapsed = 0;
    }
    if (this.blinking) {
      this.blinkElapsed += dtScaled;
      const progress = clamp(this.blinkElapsed / this.blinkDuration, 0, 1);
      this.blinkAmount = Math.sin(Math.PI * progress);
      if (progress >= 1) {
        this.blinking = false;
        this.blinkAmount = 0;
        this.blinkTimer = 2.3 + Math.random() * 3.3 + (state === 'listening' ? 0.7 : 0);
      }
    }

    // Mouth opens in syllables while speaking.
    const syllable =
      0.24 +
      0.76 *
        Math.pow(Math.abs(Math.sin(t * 9.6) * 0.62 + Math.sin(t * 14.1 + 1.4) * 0.38), 0.85);
    const mouthTarget = state === 'speaking' ? syllable : state === 'listening' ? 0.075 : 0.035;
    this.mouth = approach(this.mouth, mouthTarget, 1 - Math.exp(-(state === 'speaking' ? 18 : 8) * dtReal));

    const face = hexToRgb(settings.faceColor);
    const accent = hexToRgb(settings.accentColor);
    const light = mixRgb(face, WHITE, 0.6);
    const glowScale = 0.28 + (clamp(settings.glow, 0, 100) / 100) * 1.32;
    const traceBoost = 0.14 + 0.78 * Math.max(this.pose.listen * 0.85, this.pose.think, this.pose.speak * 0.82);

    this.style = {
      face,
      accent,
      light,
      glowScale,
      traceBoost,
      state,
      settings,
      t,
      pose: this.pose,
    };

    const baseOpen = 1 + 0.1 * this.pose.listen - 0.045 * this.pose.think - 0.055 * this.pose.speak;
    const blinkStrength = state === 'speaking' ? 0.8 : 1;
    this.eye.open = clamp(baseOpen * (1 - 0.95 * this.blinkAmount * blinkStrength), 0.055, 1.16);
    this.eye.lookX = -1.65 * this.pose.think + Math.sin(t * 0.7) * 0.45 * (1 - this.pose.think) + 0.7 * this.pose.listen * Math.sin(t * 0.8);
    this.eye.lookY = -2.0 * this.pose.think + 0.25 * this.pose.listen * Math.sin(t * 0.6 + 1) + 0.3 * this.pose.speak;

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(this.cx, this.cy);
    ctx.scale(this.scale, this.scale);

    this.drawBackdrop(ctx);
    this.drawParticles(ctx, false);
    this.drawBody(ctx);
    this.drawHead(ctx);
    this.drawFrontFx(ctx);
    this.drawParticles(ctx, true);

    ctx.restore();
  }

  /* ---------------------------------------------------------------- backdrop */

  drawBackdrop(ctx) {
    const { face, accent, light, glowScale, t, pose } = this.style;

    // Aura and projection beam
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const aura = ctx.createRadialGradient(0, -16, 8, 0, -4, 252);
    aura.addColorStop(0, rgba(face, 0.18 + pose.listen * 0.07 + pose.speak * 0.03));
    aura.addColorStop(0.36, rgba(accent, 0.105));
    aura.addColorStop(0.7, rgba(accent, 0.04));
    aura.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = aura;
    ctx.fillRect(-270, -270, 540, 540);

    const beam = ctx.createLinearGradient(0, 252, 0, -84);
    beam.addColorStop(0, rgba(face, 0.17 + pose.listen * 0.04));
    beam.addColorStop(0.45, rgba(face, 0.052));
    beam.addColorStop(1, rgba(face, 0));
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(-198, 252);
    ctx.lineTo(-82, -84);
    ctx.lineTo(82, -84);
    ctx.lineTo(198, 252);
    ctx.closePath();
    ctx.fill();

    // Soft projector pool at the base
    const pool = ctx.createRadialGradient(0, 246, 2, 0, 246, 154);
    pool.addColorStop(0, rgba(face, 0.32));
    pool.addColorStop(0.45, rgba(accent, 0.11));
    pool.addColorStop(1, rgba(accent, 0));
    ctx.save();
    ctx.translate(0, 246);
    ctx.scale(1, 0.25);
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.arc(0, 0, 154, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.restore();

    // Projector rings
    ctx.save();
    ctx.lineCap = 'round';
    ctx.shadowColor = rgba(face, 0.85);
    ctx.shadowBlur = 12 * glowScale;
    ctx.strokeStyle = rgba(face, 0.55);
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.ellipse(0, 242, 182, 25, 0, 0, TAU);
    ctx.stroke();
    ctx.shadowBlur = 8 * glowScale;
    ctx.strokeStyle = rgba(accent, 0.6);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(0, 242, 132, 16, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();

    // Halo around the head
    ctx.save();
    ctx.translate(0, -8);
    ctx.strokeStyle = rgba(face, 0.2);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, 190, 0, TAU);
    ctx.stroke();

    // Tick ring
    ctx.save();
    ctx.rotate(t * 0.022);
    for (let i = 0; i < 72; i += 1) {
      const angle = (i / 72) * TAU;
      const major = i % 6 === 0;
      const r1 = major ? 194 : 195;
      const r2 = major ? 204 : 199;
      ctx.strokeStyle = rgba(major ? light : face, major ? 0.58 : 0.3);
      ctx.lineWidth = major ? 1.6 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * r1, Math.sin(angle) * r1);
      ctx.lineTo(Math.cos(angle) * r2, Math.sin(angle) * r2);
      ctx.stroke();
    }
    ctx.restore();

    drawArc(ctx, 190, t * 0.22, 0.68, 2.6, face, 0.92, 14, glowScale);
    drawArc(ctx, 190, t * 0.22 + 2.05, 0.23, 1.5, accent, 0.86, 9, glowScale);
    drawArc(ctx, 176, -t * 0.31 + 1.1, 0.36, 1.25, accent, 0.65, 8, glowScale);
    drawArc(ctx, 167, t * 0.38 + 3.4, 0.56, 1.05, face, 0.5, 7, glowScale);
    drawArc(ctx, 176, -t * 0.31 + 4.2, 0.06, 1.3, light, 0.65, 7, glowScale);

    // Tilted orbit tracks
    ctx.save();
    ctx.rotate(-0.3 + Math.sin(t * 0.17) * 0.04);
    ctx.strokeStyle = rgba(accent, 0.23);
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 10]);
    ctx.lineDashOffset = -t * 15;
    ctx.beginPath();
    ctx.ellipse(0, 8, 224, 76, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(0.35 - Math.sin(t * 0.15) * 0.035);
    ctx.strokeStyle = rgba(face, 0.22);
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 12]);
    ctx.lineDashOffset = t * 11;
    ctx.beginPath();
    ctx.ellipse(0, -6, 208, 64, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();

    // Quiet sonar pulse, always alive
    const quiet = fract(t * 0.19);
    ctx.strokeStyle = rgba(face, (1 - quiet) * 0.14);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 118 + quiet * 82, 0, TAU);
    ctx.stroke();

    // Listening rings
    if (pose.listen > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i += 1) {
        const p = fract(t * 0.46 + i / 3);
        const alpha = (1 - p) * (1 - p) * 0.56 * pose.listen;
        ctx.strokeStyle = rgba(mixRgb(face, light, 0.35), alpha);
        ctx.lineWidth = 2.2 - p;
        ctx.shadowColor = rgba(face, 0.9);
        ctx.shadowBlur = 12 * glowScale;
        ctx.beginPath();
        ctx.ellipse(0, 0, 98 + p * 118, 92 + p * 116, 0, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Thinking orbit loops
    if (pose.think > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i += 1) {
        const start = t * (0.9 + i * 0.28) + i * 2.1;
        drawArc(ctx, 151 + i * 11, start, 0.42, 2 - i * 0.35, i % 2 ? accent : face, 0.4 * pose.think, 10, glowScale);
        drawArc(ctx, 151 + i * 11, start + 2.5, 0.1, 2.4 - i * 0.3, light, 0.75 * pose.think, 12, glowScale);
      }
      ctx.restore();
    }

    ctx.restore();
  }

  /* ------------------------------------------------------------------ body */

  drawBody(ctx) {
    const { face, accent, light, glowScale, t, traceBoost } = this.style;

    ctx.save();
    ctx.translate(0, Math.sin(t * 1.35) * 1.7);

    // Translucent shoulder fill
    const bodyFill = ctx.createLinearGradient(0, 132, 0, 252);
    bodyFill.addColorStop(0, rgba(face, 0.27));
    bodyFill.addColorStop(0.35, rgba(accent, 0.15));
    bodyFill.addColorStop(1, rgba(face, 0.035));
    ctx.fillStyle = bodyFill;
    ctx.fill(this.bodyPath);

    ctx.save();
    ctx.clip(this.bodyPath);
    ctx.strokeStyle = rgba(face, 0.075);
    ctx.lineWidth = 16;
    ctx.stroke(this.bodyPath);
    ctx.restore();

    // Shoulder panels, seams and top contour (mirrored)
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);

      ctx.fillStyle = rgba(face, 0.055);
      ctx.fill(this.shoulderPlate);
      ctx.strokeStyle = rgba(face, 0.32);
      ctx.lineWidth = 1.25;
      ctx.lineJoin = 'round';
      ctx.stroke(this.shoulderPlate);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = rgba(face, 0.9);
      ctx.shadowBlur = 13 * glowScale;
      const contour = ctx.createLinearGradient(58, 134, 248, 252);
      contour.addColorStop(0, rgba(light, 0.92));
      contour.addColorStop(0.45, rgba(face, 0.9));
      contour.addColorStop(1, rgba(accent, 0.85));
      ctx.strokeStyle = contour;
      ctx.lineWidth = 2.25;
      ctx.stroke(this.sideContour);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = rgba(face, 0.6);
      ctx.lineWidth = 1.55;
      ctx.stroke(this.shoulderSeam);
      ctx.stroke(this.armSeam);
      ctx.restore();

      ctx.restore();
    }

    // Neck
    const neckFill = ctx.createLinearGradient(0, 92, 0, 146);
    neckFill.addColorStop(0, rgba(face, 0.17));
    neckFill.addColorStop(1, rgba(accent, 0.12));
    ctx.fillStyle = neckFill;
    ctx.fill(this.neckPath);

    ctx.save();
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.strokeStyle = rgba(face, 0.74);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(side * 39, 94);
      ctx.bezierCurveTo(side * 36, 112, side * 41, 130, side * 56, 140);
      ctx.stroke();
      ctx.strokeStyle = rgba(accent, 0.56);
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(side * 24, 104);
      ctx.bezierCurveTo(side * 26, 118, side * 24, 130, side * 18, 138);
      ctx.stroke();
    }
    ctx.restore();

    // Collar and chest lines
    ctx.save();
    ctx.fillStyle = rgba(accent, 0.17);
    ctx.fill(this.collarPath);
    ctx.lineJoin = 'round';
    ctx.shadowColor = rgba(face, 0.85);
    ctx.shadowBlur = 9 * glowScale;
    ctx.strokeStyle = rgba(light, 0.8);
    ctx.lineWidth = 1.65;
    ctx.stroke(this.collarPath);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = rgba(face, 0.42);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-40, 158);
    ctx.lineTo(0, 197);
    ctx.lineTo(40, 158);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 197);
    ctx.lineTo(0, 204);
    ctx.stroke();
    ctx.restore();

    // Circuit traces on collar, chest and shoulders
    this.drawTraces(ctx, this.bodyTraces, 0.92);

    // Chest arc core
    ctx.save();
    const chestHalo = ctx.createRadialGradient(0, 214, 1, 0, 214, 36);
    chestHalo.addColorStop(0, rgba(light, 0.5));
    chestHalo.addColorStop(0.35, rgba(face, 0.3));
    chestHalo.addColorStop(1, rgba(face, 0));
    ctx.fillStyle = chestHalo;
    ctx.beginPath();
    ctx.arc(0, 214, 36, 0, TAU);
    ctx.fill();

    ctx.shadowColor = rgba(face, 0.95);
    ctx.shadowBlur = 12 * glowScale;
    ctx.strokeStyle = rgba(light, 0.9);
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(0, 214, 13, 0, TAU);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = rgba(accent, 0.9);
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -t * 9;
    ctx.beginPath();
    ctx.arc(0, 214, 18.5, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = rgba(HOT, 0.95);
    ctx.beginPath();
    ctx.arc(0, 214, 5.2, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  /* ------------------------------------------------------------------ head */

  drawHead(ctx) {
    const { face, accent, light, glowScale, t, pose } = this.style;

    const nod = -1.6 * pose.think + Math.sin(t * 5.3) * 1.1 * pose.speak + Math.sin(t * 1.35) * 1.1;
    const tilt =
      Math.sin(t * 0.43) * 0.012 +
      Math.sin(t * 0.27 + 1.2) * 0.007 -
      0.026 * pose.listen +
      0.012 * pose.think +
      Math.sin(t * 3.9) * 0.007 * pose.speak;

    ctx.save();
    ctx.translate(0, nod);
    ctx.rotate(tilt);

    // Android temple fins sit behind the face edge.
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.fillStyle = rgba(accent, 0.17);
      ctx.fill(this.earPath);
      ctx.shadowColor = rgba(face, 0.9);
      ctx.shadowBlur = 10 * glowScale;
      ctx.strokeStyle = rgba(light, 0.82);
      ctx.lineWidth = 1.85;
      ctx.lineJoin = 'round';
      ctx.stroke(this.earPath);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = rgba(face, 0.7);
      ctx.lineWidth = 1.25;
      ctx.stroke(this.earTrace);
      ctx.fillStyle = rgba(HOT, 0.95);
      ctx.beginPath();
      ctx.arc(97.5, -15, 2.1, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // Face fill, soft light planes, scan band, inner rim
    ctx.save();
    ctx.clip(this.facePath);

    const base = ctx.createRadialGradient(-14, -56, 8, 0, 0, 236);
    base.addColorStop(0, rgba(mixRgb(face, WHITE, 0.22), 0.35));
    base.addColorStop(0.42, rgba(face, 0.18));
    base.addColorStop(0.78, rgba(accent, 0.1));
    base.addColorStop(1, rgba(accent, 0.035));
    ctx.fillStyle = base;
    ctx.fillRect(-124, -212, 248, 344);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lightPlane = (x, y, r, alpha) => {
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, rgba(light, alpha));
      gradient.addColorStop(1, rgba(light, 0));
      ctx.fillStyle = gradient;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    lightPlane(0, -122, 58, 0.21);
    lightPlane(-49, 21, 33, 0.14);
    lightPlane(49, 21, 33, 0.14);
    lightPlane(0, 96, 28, 0.13);
    lightPlane(0, 28, 15, 0.1);
    ctx.restore();

    // Moving scan band, clipped to the face
    const scanY = -178 + fract(t * 0.2) * 288;
    const band = ctx.createLinearGradient(0, scanY - 15, 0, scanY + 15);
    band.addColorStop(0, rgba(light, 0));
    band.addColorStop(0.5, rgba(light, 0.12));
    band.addColorStop(1, rgba(light, 0));
    ctx.fillStyle = band;
    ctx.fillRect(-112, scanY - 15, 224, 30);

    // Inner rim glow
    ctx.strokeStyle = rgba(face, 0.1);
    ctx.lineWidth = 10;
    ctx.stroke(this.facePath);

    // Cheekbone and chin contour lines
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(light, 0.27);
    ctx.lineWidth = 1.35;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 78, 14);
      ctx.bezierCurveTo(side * 70, 24, side * 62, 34, side * 57, 46);
      ctx.stroke();

      ctx.strokeStyle = rgba(accent, 0.25);
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(side * 56, 58);
      ctx.bezierCurveTo(side * 47, 74, side * 40, 84, side * 31, 91);
      ctx.stroke();
      ctx.strokeStyle = rgba(light, 0.27);
      ctx.lineWidth = 1.35;
    }
    ctx.beginPath();
    ctx.moveTo(-13, 99);
    ctx.bezierCurveTo(-6, 105, 6, 105, 13, 99);
    ctx.stroke();
    ctx.restore();

    // Circuit traces on forehead, temples and cheeks
    this.drawTraces(ctx, this.faceTraces, 1);

    ctx.restore();

    // Features
    for (const side of [-1, 1]) this.drawBrow(ctx, side);
    for (const side of [-1, 1]) this.drawEye(ctx, side);
    this.drawNose(ctx);
    this.drawLips(ctx);

    // Luminous face silhouette
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const rim = ctx.createLinearGradient(0, -184, 0, 110);
    rim.addColorStop(0, rgba(light, 0.98));
    rim.addColorStop(0.34, rgba(face, 0.95));
    rim.addColorStop(0.74, rgba(face, 0.86));
    rim.addColorStop(1, rgba(accent, 0.95));
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2.3;
    ctx.shadowColor = rgba(face, 0.95);
    ctx.shadowBlur = 19 * glowScale;
    ctx.stroke(this.facePath);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = rgba(HOT, 0.48);
    ctx.lineWidth = 0.9;
    ctx.stroke(this.facePath);
    ctx.restore();

    ctx.restore();
  }

  drawBrow(ctx, side) {
    const { face, light, glowScale, pose } = this.style;
    const lift = -2.1 * pose.think - 1.2 * pose.listen + 0.7 * pose.speak;

    ctx.save();
    ctx.scale(side, 1);
    const brow = new Path2D();
    brow.moveTo(-79, -44 + lift * 0.6);
    brow.bezierCurveTo(-62, -59 + lift, -35, -59 + lift, -13, -48 + lift * 0.5);
    ctx.lineCap = 'round';
    ctx.shadowColor = rgba(face, 0.95);
    ctx.shadowBlur = 13 * glowScale;
    ctx.strokeStyle = rgba(mixRgb(face, light, 0.4), 0.9);
    ctx.lineWidth = 3.05;
    ctx.stroke(brow);
    ctx.shadowBlur = 4 * glowScale;
    ctx.strokeStyle = rgba(HOT, 0.9);
    ctx.lineWidth = 1.35;
    ctx.stroke(brow);
    ctx.restore();
  }

  drawEye(ctx, side) {
    const { face, accent, light, glowScale, pose, t } = this.style;
    const { open, lookX, lookY } = this.eye;
    const o = clamp(open, 0.055, 1.16);
    const openFactor = clamp(open, 0, 1);
    const localLookX = (side < 0 ? lookX : -lookX) * o;
    const localLookY = lookY * o;

    ctx.save();
    ctx.scale(side, 1);

    // Halo glow around the eye socket
    const halo = ctx.createRadialGradient(-40, -22, 2, -40, -22, 43);
    halo.addColorStop(0, rgba(light, (0.2 + pose.listen * 0.14 + pose.speak * 0.04) * openFactor + 0.03));
    halo.addColorStop(0.45, rgba(face, 0.12 * openFactor));
    halo.addColorStop(1, rgba(face, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(-86, -68, 92, 92);

    ctx.save();
    ctx.translate(-40, -22);

    const eyePath = new Path2D();
    eyePath.moveTo(-31, 1);
    eyePath.bezierCurveTo(-21, -17 * o, 10, -20 * o, 28, -2);
    eyePath.bezierCurveTo(17, 13 * o, -16, 16 * o, -31, 1);
    eyePath.closePath();

    const eyeFill = ctx.createLinearGradient(0, -20 * o, 0, 16 * o);
    eyeFill.addColorStop(0, rgba(accent, 0.78));
    eyeFill.addColorStop(0.32, rgba(face, 0.94));
    eyeFill.addColorStop(0.55, rgba(HOT, 0.99));
    eyeFill.addColorStop(0.82, rgba(face, 0.94));
    eyeFill.addColorStop(1, rgba(accent, 0.74));
    ctx.fillStyle = eyeFill;
    ctx.fill(eyePath);

    // Iris, pupil and specular highlight, clipped to the eye shape
    ctx.save();
    ctx.clip(eyePath);

    const ix = 2 + localLookX;
    const iy = -1 + localLookY;
    const ir = 8.3 + pose.listen * 0.55;
    const iris = ctx.createRadialGradient(ix, iy, 0.4, ix, iy, ir);
    iris.addColorStop(0, rgba(HOT, 1));
    iris.addColorStop(0.28, rgba(light, 0.99));
    iris.addColorStop(0.6, rgba(face, 0.94));
    iris.addColorStop(0.86, rgba(accent, 0.86));
    iris.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = iris;
    ctx.beginPath();
    ctx.arc(ix, iy, ir, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = rgba(light, 0.82);
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.arc(ix, iy, ir * 0.7, 0, TAU);
    ctx.stroke();

    ctx.save();
    ctx.shadowColor = rgba(face, 0.95);
    ctx.shadowBlur = 7 * glowScale;
    ctx.fillStyle = 'rgba(1, 8, 18, 0.93)';
    ctx.beginPath();
    ctx.ellipse(ix, iy, 1.8, 6.3, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.97)';
    ctx.beginPath();
    ctx.arc(ix - 2.4, iy - 2.7, 1.3, 0, TAU);
    ctx.fill();

    // Subtle animated shimmer in the iris
    const shimmer = 0.55 + 0.45 * Math.sin(t * 2.6 + side);
    ctx.strokeStyle = rgba(HOT, 0.34 * shimmer);
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.arc(ix, iy, ir * 0.48, t * 0.9, t * 0.9 + 2.2);
    ctx.stroke();

    ctx.restore();

    // Lash line, lower lid and wing
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const upper = new Path2D();
    upper.moveTo(-32, 1);
    upper.bezierCurveTo(-22, -18 * o, 10, -21.5 * o, 29.5, -2.5);
    ctx.save();
    ctx.shadowColor = rgba(face, 0.98);
    ctx.shadowBlur = (15 + pose.listen * 5) * glowScale;
    ctx.strokeStyle = rgba(mixRgb(face, light, 0.55), 0.97);
    ctx.lineWidth = 2.95;
    ctx.stroke(upper);
    ctx.restore();
    ctx.strokeStyle = rgba(HOT, 0.92);
    ctx.lineWidth = 1.25;
    ctx.stroke(upper);

    const lower = new Path2D();
    lower.moveTo(-30, 2.2);
    lower.bezierCurveTo(-18, 14.6 * o, 14, 14.2 * o, 28, -1.6);
    ctx.strokeStyle = rgba(face, 0.56);
    ctx.lineWidth = 1.3;
    ctx.stroke(lower);

    ctx.strokeStyle = rgba(HOT, 0.9);
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(-31, 1);
    ctx.lineTo(-40, 1 - 4.6 * o);
    ctx.stroke();

    ctx.restore();
    ctx.restore();
  }

  drawNose(ctx) {
    const { face, accent, light, glowScale } = this.style;

    ctx.save();
    ctx.lineCap = 'round';

    ctx.strokeStyle = rgba(face, 0.3);
    ctx.lineWidth = 1.35;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 8, -36);
      ctx.bezierCurveTo(side * 5, -14, side * 8, 8, side * 14, 25);
      ctx.stroke();
    }

    ctx.strokeStyle = rgba(light, 0.36);
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(-5.5, -30);
    ctx.bezierCurveTo(-3, -10, -6, 8, -11, 22);
    ctx.stroke();

    ctx.shadowColor = rgba(face, 0.9);
    ctx.shadowBlur = 8 * glowScale;
    ctx.strokeStyle = rgba(light, 0.72);
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.moveTo(-13, 33);
    ctx.bezierCurveTo(-8, 40, 8, 40, 13, 33);
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = rgba(accent, 0.5);
    ctx.lineWidth = 1.25;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 17, 36);
      ctx.bezierCurveTo(side * 21, 33, side * 20, 28, side * 17, 26);
      ctx.stroke();
    }

    ctx.fillStyle = rgba(light, 0.3);
    ctx.beginPath();
    ctx.arc(-11, 29, 1.2, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  drawLips(ctx) {
    const { face, accent, light, glowScale, pose } = this.style;
    const d = 11 * clamp(this.mouth, 0, 1);
    const open = clamp(this.mouth, 0, 1);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Inner mouth
    if (d > 0.7) {
      const cy = 71 + d * 0.48;
      ctx.save();
      ctx.shadowColor = rgba(face, 0.9);
      ctx.shadowBlur = (9 + open * 10) * glowScale;
      const cavity = ctx.createRadialGradient(0, cy + d * 0.22, 1, 0, cy, d * 0.6 + 5);
      cavity.addColorStop(0, 'rgba(2, 13, 27, 0.97)');
      cavity.addColorStop(0.7, 'rgba(1, 8, 17, 0.97)');
      cavity.addColorStop(1, 'rgba(3, 16, 32, 0.92)');
      ctx.fillStyle = cavity;
      ctx.beginPath();
      ctx.ellipse(0, cy, 20.5, d * 0.5 + 1.3, 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      const tongue = ctx.createLinearGradient(0, cy + 1, 0, cy + d * 0.5 + 5);
      tongue.addColorStop(0, rgba(face, 0));
      tongue.addColorStop(1, rgba(accent, 0.4));
      ctx.fillStyle = tongue;
      ctx.beginPath();
      ctx.ellipse(0, cy + 2, 13, d * 0.4, 0, 0, TAU);
      ctx.fill();
    }

    // Upper lip
    const upper = new Path2D();
    upper.moveTo(-26, 68);
    upper.bezierCurveTo(-17, 61.5, -7, 57.5, 0, 62.5);
    upper.bezierCurveTo(7, 57.5, 17, 61.5, 26, 68);
    upper.bezierCurveTo(16, 70.5, 7, 69.5, 0, 70);
    upper.bezierCurveTo(-7, 69.5, -16, 70.5, -26, 68);
    upper.closePath();

    const upperFill = ctx.createLinearGradient(0, 59, 0, 71);
    upperFill.addColorStop(0, rgba(light, 0.6));
    upperFill.addColorStop(0.55, rgba(face, 0.46));
    upperFill.addColorStop(1, rgba(accent, 0.46));
    ctx.fillStyle = upperFill;
    ctx.fill(upper);
    ctx.save();
    ctx.shadowColor = rgba(face, 0.92);
    ctx.shadowBlur = (8 + pose.speak * 6) * glowScale;
    ctx.strokeStyle = rgba(light, 0.88);
    ctx.lineWidth = 1.7;
    ctx.stroke(upper);
    ctx.restore();

    // Lower lip moves down as the mouth opens
    const lower = new Path2D();
    lower.moveTo(-26, 68);
    lower.bezierCurveTo(-16, 76 + d * 0.55, 16, 76 + d * 0.55, 26, 68);
    lower.bezierCurveTo(20, 84 + d, 7, 90 + d, 0, 90 + d);
    lower.bezierCurveTo(-7, 90 + d, -20, 84 + d, -26, 68);
    lower.closePath();

    const lowerFill = ctx.createLinearGradient(0, 71 + d * 0.3, 0, 92 + d);
    lowerFill.addColorStop(0, rgba(accent, 0.64));
    lowerFill.addColorStop(0.42, rgba(face, 0.58));
    lowerFill.addColorStop(1, rgba(light, 0.66));
    ctx.fillStyle = lowerFill;
    ctx.fill(lower);
    ctx.save();
    ctx.shadowColor = rgba(face, 0.95);
    ctx.shadowBlur = (10 + open * 8) * glowScale;
    ctx.strokeStyle = rgba(HOT, 0.92);
    ctx.lineWidth = 1.95;
    ctx.stroke(lower);
    ctx.restore();

    // Glossy highlight
    ctx.strokeStyle = rgba(HOT, 0.52);
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.moveTo(-9, 80 + d * 0.82);
    ctx.bezierCurveTo(-4, 84 + d * 0.82, 4, 84 + d * 0.82, 9, 80 + d * 0.82);
    ctx.stroke();

    // Mouth corners
    ctx.fillStyle = rgba(accent, 0.9);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * 26.5, 68.3, 1.15, 0, TAU);
      ctx.fill();
    }

    ctx.restore();
  }

  /* ---------------------------------------------------------------- traces */

  drawTraces(ctx, traces, alphaScale) {
    const { face, accent, light, glowScale, t, traceBoost } = this.style;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const trace of traces) {
      const color = trace.colorKey === 'accent' ? accent : face;

      // Base track. No shadow blur here: bright lines and packets carry the glow.
      ctx.strokeStyle = rgba(mixRgb(color, light, 0.35), (0.46 + traceBoost * 0.28) * alphaScale);
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      trace.points.forEach(([x, y], index) => {
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Solder-point junctions
      for (let i = 0; i < trace.points.length; i += 1) {
        const [x, y] = trace.points[i];
        const isEnd = i === 0 || i === trace.points.length - 1;
        ctx.fillStyle = rgba(light, (isEnd ? 0.97 : 0.8) * alphaScale);
        ctx.beginPath();
        ctx.arc(x, y, isEnd ? 1.95 : 1.35, 0, TAU);
        ctx.fill();
      }

      // Light packets running along the track
      const packetCount = traceBoost > 0.55 ? 2 : 1;
      for (let k = 0; k < packetCount; k += 1) {
        const p = fract(t * trace.speed * (1 + traceBoost * 0.65) + trace.phase + k * 0.5);
        const pos = pointOnTrace(trace, p);
        const tail = pointOnTrace(trace, p - 0.055);
        const fade = Math.sin(Math.PI * p);

        ctx.strokeStyle = rgba(face, (0.68 + traceBoost * 0.3) * alphaScale * fade);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(tail.x, tail.y);
        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();

        ctx.fillStyle = rgba(HOT, 0.97 * alphaScale * Math.max(0.25, fade));
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 2.2, 0, TAU);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  /* ------------------------------------------------------------- particles */

  drawParticles(ctx, frontOnly) {
    const { face, accent, light, glowScale, t, pose } = this.style;
    if (!this.particles.length) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const particle of this.particles) {
      if (particle.front !== frontOnly) continue;

      let px = particle.x + Math.cos(t * particle.speed + particle.phase) * 16 + Math.sin(t * 0.37 + particle.phase * 1.7) * 7;
      let py = particle.y + Math.sin(t * particle.speed * 0.83 + particle.phase) * 20 + Math.cos(t * 0.31 + particle.phase) * 9;

      if (pose.listen > 0.001) {
        const pull = 1 - 0.17 * pose.listen;
        px *= pull;
        py = py * (1 - 0.07 * pose.listen) - 10 * pose.listen;
      }

      if (pose.think > 0.001) {
        const angle = t * 0.55 * pose.think * (particle.front ? 1 : -0.6);
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const nx = px * cos - (py - 10) * sin;
        const ny = px * sin + (py - 10) * cos + 10;
        px = lerp(px, nx, 0.65);
        py = lerp(py, ny, 0.65);
      }

      if (pose.speak > 0.001) {
        px += Math.sin(t * 2.2 + particle.phase) * 10 * pose.speak;
        py -= (14 + Math.sin(t * particle.speed * 2 + particle.phase) * 24) * pose.speak;
      }

      const twinkle = 0.55 + 0.45 * Math.sin(t * particle.speed * 1.9 + particle.phase);
      const alpha = particle.alpha * twinkle * (frontOnly ? 1 : 0.72);
      const color = particle.tint < 0.5 ? light : particle.tint < 0.82 ? face : accent;

      // A larger translucent disc gives a soft halo without a blur pass.
      const coreRadius = particle.radius * (0.82 + 0.28 * twinkle);
      ctx.fillStyle = rgba(color, alpha * 0.22);
      ctx.beginPath();
      ctx.arc(px, py, coreRadius * 2.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = rgba(color, alpha);
      ctx.beginPath();
      ctx.arc(px, py, coreRadius, 0, TAU);
      ctx.fill();
    }

    ctx.restore();
  }

  /* ---------------------------------------------------------------- front FX */

  drawFrontFx(ctx) {
    const { face, accent, light, glowScale, t, pose } = this.style;

    // Voice ripples leave the mouth area while speaking.
    if (pose.speak > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i += 1) {
        const p = fract(t * 0.9 + i / 3);
        const radius = 28 + p * 74;
        const alpha = (1 - p) * (1 - p) * 0.58 * pose.speak;
        ctx.strokeStyle = rgba(mixRgb(face, light, 0.3), alpha);
        ctx.lineWidth = 2.1 - p * 0.8;
        ctx.shadowColor = rgba(face, 0.9);
        ctx.shadowBlur = 10 * glowScale;
        ctx.beginPath();
        ctx.ellipse(0, 76, radius * 1.13, radius * 0.6, 0, Math.PI * 0.14, Math.PI * 0.86);
        ctx.stroke();
      }

      // Small sound ticks either side of the mouth
      for (const side of [-1, 1]) {
        for (let k = 0; k < 3; k += 1) {
          const pulse = 0.5 + 0.5 * Math.sin(t * 11 + k * 1.7 + (side > 0 ? 1.2 : 0));
          const x = side * (35 + k * 7 + pulse * 3);
          const y = 69 - k * 4;
          ctx.strokeStyle = rgba(light, (0.24 + pulse * 0.42) * pose.speak);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + side * 5.5, y - 0.8);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Sound arcs when listening are drawn tight around the lower face.
    if (pose.listen > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const side of [-1, 1]) {
        for (let k = 0; k < 2; k += 1) {
          const p = fract(t * 0.75 + k * 0.5 + (side > 0 ? 0.25 : 0));
          const alpha = (1 - p) * 0.5 * pose.listen;
          ctx.strokeStyle = rgba(light, alpha);
          ctx.lineWidth = 1.7;
          ctx.lineCap = 'round';
          ctx.shadowColor = rgba(face, 0.85);
          ctx.shadowBlur = 8 * glowScale;
          ctx.beginPath();
          ctx.arc(side * 96, -28, 16 + p * 24, side > 0 ? -0.55 : Math.PI - 0.55, side > 0 ? 0.55 : Math.PI + 0.55);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }
}
