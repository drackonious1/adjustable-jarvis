import { hexToRgb, mixRgb, rgba } from './color.js';

const TAU = Math.PI * 2;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const fract = (value) => value - Math.floor(value);

function buildOutline() {
  const path = new Path2D();
  path.moveTo(0, -82);
  path.bezierCurveTo(-20, -94, -58, -92, -84, -70);
  path.bezierCurveTo(-106, -52, -120, -22, -112, 10);
  path.bezierCurveTo(-106, 38, -86, 62, -54, 76);
  path.bezierCurveTo(-32, 86, -12, 86, 0, 78);
  path.bezierCurveTo(12, 86, 32, 86, 54, 76);
  path.bezierCurveTo(86, 62, 106, 38, 112, 10);
  path.bezierCurveTo(120, -22, 106, -52, 84, -70);
  path.bezierCurveTo(58, -92, 20, -94, 0, -82);
  path.closePath();
  return path;
}

function mirroredFold(points) {
  const make = (sign) => {
    const path = new Path2D();
    points.forEach(([x, y, x2, y2, x3, y3, x4, y4], index) => {
      if (index === 0) path.moveTo(sign * x, y);
      else path.lineTo(sign * x, y);
      if (typeof x2 === 'number') path.bezierCurveTo(sign * x2, y2, sign * x3, y3, sign * x4, y4);
    });
    return path;
  };
  return [make(-1), make(1)];
}

function buildFolds() {
  const folds = [
    // Outer folds
    [[-100, -18], [-78, -36, -62, -10, -44, -24], [-26, -38, -12, -24, -8, -12]],
    [[-108, 12], [-84, 0, -70, 28, -46, 18], [-26, 10, -12, 18, -6, 28]],
    [[-78, -64], [-64, -50, -46, -62, -32, -50], [-22, -42, -14, -46, -10, -52]],
    [[-94, 42], [-78, 34, -64, 52, -44, 46], [-34, 42, -26, 52, -22, 64]],
    [[-62, 68], [-50, 58, -38, 70, -28, 62]],
    [[-48, -84], [-40, -70, -26, -76, -18, -64]],
    [[-72, 4], [-60, -4, -50, 10, -40, 4]],
  ];
  return folds.flatMap((fold) => mirroredFold(fold));
}

function buildFissure() {
  const path = new Path2D();
  path.moveTo(0, -80);
  path.bezierCurveTo(-7, -52, 6, -24, -2, 4);
  path.bezierCurveTo(-8, 24, 4, 50, 0, 78);
  return path;
}

function energyFor(state) {
  if (state === 'thinking') return 1;
  if (state === 'listening') return 0.76;
  if (state === 'speaking') return 0.68;
  return 0.36;
}

/** Animated brain-shaped node graph for the Neural Network panel. */
export class BrainRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.t = 0;
    this.density = -1;
    this.nodes = [];
    this.edges = [];
    this.outline = buildOutline();
    this.folds = buildFolds();
    this.fissure = buildFissure();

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
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  buildGraph(density) {
    this.density = density;
    const count = Math.max(10, Math.round(10 + density * 0.3));
    const half = Math.ceil(count / 2);
    const nodes = [];
    const random = (min, max) => min + Math.random() * (max - min);

    for (const side of [-1, 1]) {
      for (let i = 0; i < half; i += 1) {
        const angle = Math.random() * TAU;
        const radius = Math.sqrt(Math.random()) * 0.86;
        let x = side * (49 + Math.cos(angle) * radius * 49);
        const y = -3 + Math.sin(angle) * radius * 68;
        if (Math.abs(x) < 7) x = side * 10;
        // Mirrored spawn keeps the two hemispheres balanced.
        nodes.push({
          x,
          y,
          radius: random(1.5, 2.8),
          phase: Math.random() * TAU,
          speed: random(0.55, 1.35),
          key: Math.random(),
        });
      }
    }

    const edges = [];
    const seen = new Set();
    const addEdge = (a, b) => {
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      const id = `${lo}:${hi}`;
      if (lo === hi || seen.has(id)) return;
      seen.add(id);
      edges.push({ a: lo, b: hi, phase: Math.random(), speed: random(0.55, 1.25) });
    };

    nodes.forEach((node, index) => {
      const nearest = nodes
        .map((other, otherIndex) => ({
          index: otherIndex,
          distance: Math.hypot(node.x - other.x, node.y - other.y),
        }))
        .filter((item) => item.index !== index)
        .sort((a, b) => a.distance - b.distance);

      addEdge(index, nearest[0].index);
      if (nearest[1] && nearest[1].distance < 54) addEdge(index, nearest[1].index);
      if (nearest[2] && nearest[2].distance < 34) addEdge(index, nearest[2].index);
    });

    // A few long links bridge the hemispheres.
    for (let i = 0; i < 3; i += 1) {
      const left = nodes
        .map((node, index) => ({ node, index }))
        .filter(({ node }) => node.x < 0)
        .sort((a, b) => Math.abs(a.node.y - (i - 1) * 26) - Math.abs(b.node.y - (i - 1) * 26))[0];
      const right = nodes
        .map((node, index) => ({ node, index }))
        .filter(({ node }) => node.x > 0)
        .sort((a, b) => Math.abs(a.node.y - left.node.y) - Math.abs(b.node.y - left.node.y))[0];
      if (left && right) addEdge(left.index, right.index);
    }

    this.nodes = nodes;
    this.edges = edges;
  }

  frame(dt, settings, state) {
    const { ctx, w, h } = this;
    if (!w || !h) return;
    if (this.density !== settings.particleDensity) this.buildGraph(settings.particleDensity);

    this.t += dt * settings.speed;
    const t = this.t;
    const face = hexToRgb(settings.faceColor);
    const accent = hexToRgb(settings.accentColor);
    const light = mixRgb(face, [255, 255, 255], 0.62);
    const glowScale = 0.3 + (settings.glow / 100) * 1.25;
    const energy = energyFor(state);

    const scale = Math.min(w / 304, h / 190) * 0.98;
    const cx = w / 2;
    const cy = h * 0.47;

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // Soft interior wash
    const wash = ctx.createRadialGradient(0, -8, 6, 0, 0, 122);
    wash.addColorStop(0, rgba(accent, 0.17));
    wash.addColorStop(0.55, rgba(face, 0.075));
    wash.addColorStop(1, rgba(face, 0));
    ctx.fillStyle = wash;
    ctx.fill(this.outline);

    // Base fill
    const fill = ctx.createLinearGradient(0, -90, 0, 88);
    fill.addColorStop(0, rgba(face, 0.12));
    fill.addColorStop(0.55, rgba(accent, 0.055));
    fill.addColorStop(1, rgba(accent, 0.13));
    ctx.fillStyle = fill;
    ctx.fill(this.outline);

    // Folds clipped inside the brain
    ctx.save();
    ctx.clip(this.outline);
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(face, 0.17 + energy * 0.05);
    ctx.lineWidth = 1.05;
    for (const fold of this.folds) ctx.stroke(fold);

    // Energy wave crossing the brain during active states
    if (energy > 0.5) {
      const sweep = -110 + fract(t * 0.22) * 220;
      const band = ctx.createLinearGradient(sweep - 36, 0, sweep + 36, 0);
      band.addColorStop(0, rgba(face, 0));
      band.addColorStop(0.5, rgba(face, 0.09 + energy * 0.07));
      band.addColorStop(1, rgba(face, 0));
      ctx.fillStyle = band;
      ctx.fillRect(sweep - 36, -95, 72, 190);
    }
    ctx.restore();

    // Outline and fissure
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = rgba(face, 0.9);
    ctx.shadowBlur = 14 * glowScale;
    const outlineGrad = ctx.createLinearGradient(-110, -80, 110, 82);
    outlineGrad.addColorStop(0, rgba(face, 0.95));
    outlineGrad.addColorStop(0.55, rgba(mixRgb(face, accent, 0.45), 0.82));
    outlineGrad.addColorStop(1, rgba(accent, 0.92));
    ctx.strokeStyle = outlineGrad;
    ctx.lineWidth = 1.9;
    ctx.stroke(this.outline);
    ctx.shadowBlur = 0;

    ctx.strokeStyle = rgba(light, 0.35);
    ctx.lineWidth = 1.35;
    ctx.stroke(this.fissure);
    ctx.strokeStyle = rgba(face, 0.18);
    ctx.lineWidth = 5;
    ctx.stroke(this.fissure);
    ctx.restore();

    // Edges
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const edge of this.edges) {
      const a = this.nodes[edge.a];
      const b = this.nodes[edge.b];
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.strokeStyle = rgba(face, 0.18 + energy * 0.09);
    ctx.lineWidth = 0.95;
    ctx.stroke();

    // Travelling pulses along some edges
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < this.edges.length; i += 1) {
      const edge = this.edges[i];
      const activeEdge = energy > 0.55 || i % 3 === 0 || edge.key > 0.72;
      if (!activeEdge) continue;
      const a = this.nodes[edge.a];
      const b = this.nodes[edge.b];
      const progress = fract(t * (0.2 + edge.speed * 0.14) * (0.9 + energy * 0.55) + edge.phase);
      const px = a.x + (b.x - a.x) * progress;
      const py = a.y + (b.y - a.y) * progress;
      const alpha = Math.sin(Math.PI * progress) * (0.5 + energy * 0.45);
      const tailX = a.x + (b.x - a.x) * Math.max(0, progress - 0.08);
      const tailY = a.y + (b.y - a.y) * Math.max(0, progress - 0.08);

      ctx.strokeStyle = rgba(mixRgb(face, light, 0.5), alpha);
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(px, py);
      ctx.stroke();

      ctx.fillStyle = rgba([245, 254, 255], alpha);
      ctx.beginPath();
      ctx.arc(px, py, 2.15, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // Nodes
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const node of this.nodes) {
      const pulse = 0.5 + 0.5 * Math.sin(t * (1.2 + node.speed) + node.phase);
      const active = 0.55 + energy * 0.45;
      const alpha = 0.45 + pulse * 0.5 * active;

      const halo = ctx.createRadialGradient(node.x, node.y, 0, node.x, node.y, node.radius * 4.6);
      halo.addColorStop(0, rgba(face, 0.36 * alpha));
      halo.addColorStop(1, rgba(face, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius * 4.6, 0, TAU);
      ctx.fill();

      ctx.fillStyle = rgba(node.key > 0.7 ? light : face, alpha);
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius * (0.78 + pulse * 0.28), 0, TAU);
      ctx.fill();

      if (node.key > 0.74) {
        ctx.fillStyle = rgba([250, 255, 255], alpha);
        ctx.beginPath();
        ctx.arc(node.x, node.y, 1.05, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();

    ctx.restore();

    // Oscilloscope strip along the bottom edge.
    ctx.save();
    const amp = (2.2 + energy * 5.2) * (0.6 + settings.glow / 100);
    const baseY = h - 9;
    const halfW = Math.min(w * 0.38, 148);
    ctx.beginPath();
    for (let i = 0; i <= 56; i += 1) {
      const f = i / 56;
      const x = w / 2 - halfW + f * halfW * 2;
      const envelope = Math.sin(Math.PI * f);
      const y =
        baseY +
        (Math.sin(f * 15 + t * 4.2) * 0.55 + Math.sin(f * 27 - t * 3.1) * 0.3 + Math.sin(f * 7 + t * 1.7) * 0.35) *
          amp *
          envelope;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(face, 0.34 + energy * 0.35);
    ctx.lineWidth = 1.25;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = rgba(face, 0.8);
    ctx.shadowBlur = 7 * glowScale;
    ctx.stroke();
    ctx.restore();
  }
}
