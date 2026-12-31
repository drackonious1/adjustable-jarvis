/**
 * All adjustable defaults live here.
 * Edit this file to change what a fresh browser sees, or use the Adjust panel
 * in the app (which saves changes to localStorage).
 */

export const OWNER_NAME = 'Dale';
export const APP_VERSION = '1.6';
export const STORAGE_KEY = 'adjustableJarvis.settings.v1';

/** Current Gemini REST details, checked against ai.google.dev in December 2026. */
export const GEMINI_API_ROOT = 'https://generativelanguage.googleapis.com/v1beta';
export const GEMINI_KEY_URL = 'https://aistudio.google.com/apikey';

export const DEFAULT_SETTINGS = Object.freeze({
  // Identity
  assistantName: 'JARVIS',
  greeting: '{timeOfDay}, Dale. All systems are online. What can I do for you?',

  // Look
  faceColor: '#39dcff',
  accentColor: '#5b82ff',
  glow: 65,
  speed: 1,
  holoOpacity: 0.94,
  particleDensity: 55,
  background: 'grid',
  scanlines: true,
  soundEffects: true,

  // Voice
  voiceEnabled: true,
  voiceURI: '',
  rate: 1,
  pitch: 0.95,
  language: 'en-US',

  // Intelligence. The key is empty by default and is never committed.
  apiKey: '',
  model: 'gemini-3.8-flash',
});

export const COLOR_PRESETS = Object.freeze([
  { id: 'arc', label: 'Arc', face: '#39dcff', accent: '#5b82ff' },
  { id: 'ion', label: 'Ion', face: '#a78bff', accent: '#ff5fd2' },
  { id: 'bio', label: 'Bio', face: '#55ffbf', accent: '#2aa8ff' },
  { id: 'solar', label: 'Solar', face: '#ffc15a', accent: '#ff6a4a' },
  { id: 'ultra', label: 'Ultra', face: '#ff67d4', accent: '#7c6dff' },
]);

export const BACKGROUNDS = Object.freeze(['grid', 'stars', 'matrix']);

export const LANGUAGES = Object.freeze([
  { value: 'en-US', label: 'English (US)' },
  { value: 'en-GB', label: 'English (UK)' },
  { value: 'en-AU', label: 'English (Australia)' },
  { value: 'en-IN', label: 'English (India)' },
  { value: 'en-CA', label: 'English (Canada)' },
]);

export const LIMITS = Object.freeze({
  nameLength: 16,
  greetingLength: 160,
  modelLength: 80,
  glow: [0, 100],
  speed: [0.2, 2],
  holoOpacity: [0.2, 1],
  particleDensity: [0, 100],
  rate: [0.6, 1.6],
  pitch: [0.6, 1.5],
});

export const STATE_COPY = Object.freeze({
  idle: {
    chip: 'STANDBY',
    label: 'STANDBY',
    sub: 'Awaiting your command',
    mood: 'Calm',
  },
  listening: {
    chip: 'LISTENING',
    label: 'LISTENING',
    sub: 'Voice channel open',
    mood: 'Open',
  },
  thinking: {
    chip: 'PROCESSING',
    label: 'PROCESSING',
    sub: 'Reasoning engines engaged',
    mood: 'Focused',
  },
  speaking: {
    chip: 'RESPONDING',
    label: 'RESPONDING',
    sub: 'Voice synthesis active',
    mood: 'Active',
  },
});

function clamp(value, min, max, fallback) {
  const number = typeof value === 'number' ? value : Number.parseFloat(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function text(value, fallback, maxLength) {
  if (typeof value !== 'string') return fallback;
  return value.slice(0, maxLength);
}

function bool(value, fallback) {
  return typeof value === 'boolean' ? value : fallback;
}

/** Return a six-digit lowercase hex colour, or the fallback. */
export function sanitizeHex(value, fallback = DEFAULT_SETTINGS.faceColor) {
  const safeFallback = /^#[0-9a-f]{6}$/i.test(String(fallback)) ? String(fallback).toLowerCase() : '#39dcff';
  if (typeof value !== 'string') return safeFallback;
  let hex = value.trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(hex)) {
    hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
  }
  return /^#[0-9a-f]{6}$/.test(hex) ? hex : safeFallback;
}

/** Normalise anything loaded from storage or typed in settings. */
export function normalizeSettings(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  const d = DEFAULT_SETTINGS;

  const rawName = text(source.assistantName, d.assistantName, 80).replace(/\s+/g, ' ').trim();
  const greetingSource = typeof source.greeting === 'string' ? source.greeting : d.greeting;
  const rawModel = text(source.model, d.model, 200).trim().replace(/^models\//, '');
  const language = LANGUAGES.some((item) => item.value === source.language) ? source.language : d.language;

  return {
    assistantName: rawName.slice(0, LIMITS.nameLength) || d.assistantName,
    greeting: greetingSource.replace(/\s+/g, ' ').trim().slice(0, LIMITS.greetingLength),
    faceColor: sanitizeHex(source.faceColor, d.faceColor),
    accentColor: sanitizeHex(source.accentColor, d.accentColor),
    glow: Math.round(clamp(source.glow, ...LIMITS.glow, d.glow)),
    speed: Math.round(clamp(source.speed, ...LIMITS.speed, d.speed) * 100) / 100,
    holoOpacity: Math.round(clamp(source.holoOpacity, ...LIMITS.holoOpacity, d.holoOpacity) * 100) / 100,
    particleDensity: Math.round(clamp(source.particleDensity, ...LIMITS.particleDensity, d.particleDensity)),
    background: BACKGROUNDS.includes(source.background) ? source.background : d.background,
    scanlines: bool(source.scanlines, d.scanlines),
    soundEffects: bool(source.soundEffects, d.soundEffects),
    voiceEnabled: bool(source.voiceEnabled, d.voiceEnabled),
    voiceURI: text(source.voiceURI, d.voiceURI, 300),
    rate: Math.round(clamp(source.rate, ...LIMITS.rate, d.rate) * 100) / 100,
    pitch: Math.round(clamp(source.pitch, ...LIMITS.pitch, d.pitch) * 100) / 100,
    language,
    apiKey: text(source.apiKey, '', 300).replace(/[\r\n\t]/g, '').trim(),
    model: (rawModel || d.model).slice(0, LIMITS.modelLength),
  };
}

/** Expand {timeOfDay} and {name} in the greeting. */
export function renderGreeting(template, { name, now = new Date() } = {}) {
  const hour = now.getHours();
  const timeOfDay = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  return String(template ?? '')
    .replaceAll('{timeOfDay}', timeOfDay)
    .replaceAll('{name}', name || DEFAULT_SETTINGS.assistantName)
    .trim();
}

export function timeOfDay(now = new Date()) {
  const hour = now.getHours();
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}
