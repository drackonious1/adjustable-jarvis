import { sanitizeHex } from './config.js';

const cache = new Map();

/** Convert a hex colour to an [r, g, b] array. Results are cached. */
export function hexToRgb(hex) {
  const safe = sanitizeHex(hex);
  const hit = cache.get(safe);
  if (hit) return hit;
  const value = [
    Number.parseInt(safe.slice(1, 3), 16),
    Number.parseInt(safe.slice(3, 5), 16),
    Number.parseInt(safe.slice(5, 7), 16),
  ];
  cache.set(safe, value);
  return value;
}

export function rgba(rgb, alpha = 1) {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

export function mixRgb(rgb, target, amount) {
  return [
    Math.round(rgb[0] + (target[0] - rgb[0]) * amount),
    Math.round(rgb[1] + (target[1] - rgb[1]) * amount),
    Math.round(rgb[2] + (target[2] - rgb[2]) * amount),
  ];
}

export function rgbToCss(rgb) {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}
