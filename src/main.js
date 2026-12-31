import '@fontsource/orbitron/latin-500.css';
import '@fontsource/orbitron/latin-600.css';
import '@fontsource/orbitron/latin-700.css';
import '@fontsource/rajdhani/latin-500.css';
import '@fontsource/rajdhani/latin-600.css';
import '@fontsource/rajdhani/latin-700.css';
import './style.css';

import {
  DEFAULT_SETTINGS,
  OWNER_NAME,
  STATE_COPY,
  STORAGE_KEY,
  normalizeSettings,
  renderGreeting,
} from './config.js';
import { hexToRgb } from './color.js';
import { BackgroundFX } from './background.js';
import { HoloRenderer } from './hologram.js';
import { BrainRenderer } from './brain.js';
import { Telemetry } from './telemetry.js';
import { VoiceIO } from './voice.js';
import { createOfflineResponder } from './offline.js';
import { askGemini, testGemini } from './gemini.js';
import { SettingsPanel } from './settings-ui.js';
import { playSound } from './sound.js';

const $ = (id) => document.getElementById(id);

const els = {
  bgCanvas: $('bgCanvas'),
  holoCanvas: $('holoCanvas'),
  brainCanvas: $('brainCanvas'),
  brandName: $('brandName'),
  openSettings: $('openSettings'),
  stateChipText: $('stateChipText'),
  stageState: $('stageState'),
  stageSubline: $('stageSubline'),
  synapseValue: $('synapseValue'),
  synapseBar: $('synapseBar'),
  neuralMood: $('neuralMood'),
  fieldValue: $('fieldValue'),
  fieldBar: $('fieldBar'),
  reactorName: $('reactorName'),
  topbarTime: $('topbarTime'),
  topbarDate: $('topbarDate'),
  bigTime: $('bigTime'),
  bigDate: $('bigDate'),
  batteryBar: $('batteryBar'),
  batteryValue: $('batteryValue'),
  deviceValue: $('deviceValue'),
  memoryValue: $('memoryValue'),
  threadsValue: $('threadsValue'),
  heapValue: $('heapValue'),
  fpsValue: $('fpsValue'),
  consoleHint: $('consoleHint'),
  engineBadge: $('engineBadge'),
  transcript: $('transcript'),
  composer: $('composer'),
  micBtn: $('micBtn'),
  promptInput: $('promptInput'),
  sendBtn: $('sendBtn'),
  settingsDialog: $('settingsDialog'),
  settingsForm: $('settingsForm'),
  engineCardTitle: $('engineCardTitle'),
  engineCardCopy: $('engineCardCopy'),
};

function loadSettings() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return normalizeSettings(DEFAULT_SETTINGS);
    return normalizeSettings(JSON.parse(raw));
  } catch {
    return normalizeSettings(DEFAULT_SETTINGS);
  }
}

let settings = loadSettings();
let appState = 'idle';
let isThinking = false;
let speechToken = 0;
let speakingTimer = null;
let listenSession = 0;
let hasUserMessage = false;
let messages = [];
let geminiHistory = [];
let testBusy = false;
let panel = null;

const background = new BackgroundFX(els.bgCanvas);
const holo = new HoloRenderer(els.holoCanvas);
const brain = new BrainRenderer(els.brainCanvas);
const telemetry = new Telemetry({
  topbarTime: els.topbarTime,
  topbarDate: els.topbarDate,
  bigTime: els.bigTime,
  bigDate: els.bigDate,
  batteryBar: els.batteryBar,
  batteryValue: els.batteryValue,
  deviceValue: els.deviceValue,
  memoryValue: els.memoryValue,
  threadsValue: els.threadsValue,
  heapValue: els.heapValue,
  fpsValue: els.fpsValue,
});
const offline = createOfflineResponder();

const voice = new VoiceIO({
  onVoicesChanged: (voices) => {
    if (panel) panel.renderVoices(voices, settings.voiceURI);
  },
});

panel = new SettingsPanel({
  dialog: els.settingsDialog,
  form: els.settingsForm,
  onChange: handleSettingChange,
  onPreset: handlePreset,
  onReset: handleReset,
  onTestConnection: handleTestConnection,
  onTestVoice: handleTestVoice,
  onRefreshVoices: handleRefreshVoices,
});

/* ------------------------------------------------------------------ settings */

function saveSettings() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    panel?.setSaveState('Saved in this browser', 'ok');
    return true;
  } catch {
    panel?.setSaveState('Could not save in this browser', 'error');
    return false;
  }
}

function updateEngineUI() {
  const hasKey = Boolean(settings.apiKey.trim());
  els.engineBadge.textContent = hasKey ? 'Gemini key saved' : 'Offline mode';
  els.engineBadge.dataset.mode = hasKey ? 'gemini' : 'offline';
  els.engineCardTitle.textContent = hasKey ? 'Gemini key saved' : 'Offline fallback ready';
  els.engineCardCopy.textContent = hasKey
    ? `Model: ${settings.model}. Replies go straight to Google from this browser.`
    : 'Add a free Gemini key for open-ended answers. Everything already works offline.';
}

function applySettings({ save = false, syncPanel = false } = {}) {
  const root = document.documentElement;
  const face = hexToRgb(settings.faceColor);
  const accent = hexToRgb(settings.accentColor);

  root.style.setProperty('--face', settings.faceColor);
  root.style.setProperty('--accent', settings.accentColor);
  root.style.setProperty('--face-rgb', `${face[0]}, ${face[1]}, ${face[2]}`);
  root.style.setProperty('--accent-rgb', `${accent[0]}, ${accent[1]}, ${accent[2]}`);
  root.style.setProperty('--glow-px', `${(settings.glow * 0.34).toFixed(1)}px`);
  root.style.setProperty('--glow-soft', (0.2 + (settings.glow / 100) * 0.8).toFixed(2));
  root.style.setProperty('--speed-factor', String(Number((1 / settings.speed).toFixed(3))));
  root.style.setProperty('--holo-opacity', String(settings.holoOpacity));
  root.dataset.bg = settings.background;
  document.body.dataset.scanlines = settings.scanlines ? 'on' : 'off';

  const length = Array.from(settings.assistantName).length;
  root.style.setProperty('--brand-size', `${length <= 9 ? 21 : length <= 12 ? 18 : 16}px`);
  root.style.setProperty('--brand-size-mobile', `${length <= 8 ? 18 : length <= 11 ? 16 : 13}px`);
  root.style.setProperty('--name-size', `${length <= 6 ? 16 : length <= 8 ? 13 : length <= 10 ? 11 : length <= 12 ? 9.5 : 8.5}px`);
  root.style.setProperty('--name-size-mobile', `${length <= 6 ? 17 : length <= 8 ? 15 : length <= 10 ? 12.5 : length <= 12 ? 11 : 10}px`);

  els.brandName.textContent = settings.assistantName;
  els.reactorName.textContent = settings.assistantName;
  els.promptInput.placeholder = `Message ${settings.assistantName}...`;
  els.holoCanvas.setAttribute(
    'aria-label',
    'A glowing holographic android face and shoulders, breathing and blinking inside a ring of light',
  );
  document.title = `${settings.assistantName} // Holographic Interface`;

  updateEngineUI();
  updateMicLabels();
  if (!hasUserMessage) refreshGreeting();
  if (syncPanel && panel) panel.sync(settings);
  if (save) saveSettings();
}

function handleSettingChange(key, raw) {
  // Let someone clear the name field while typing without the header flickering.
  if (key === 'assistantName' && !String(raw).trim()) return settings.assistantName;

  if (key === 'apiKey' || key === 'model') panel?.clearTestResult();

  const next = normalizeSettings({ ...settings, [key]: raw });
  const before = JSON.stringify(settings);
  settings = next;

  if (JSON.stringify(settings) !== before) {
    applySettings({ save: true, syncPanel: false });
  }

  // String values are echoed back so the form can show the trimmed version on blur.
  if (key === 'assistantName' || key === 'greeting' || key === 'apiKey' || key === 'model') {
    return settings[key];
  }
  return undefined;
}

function handlePreset(preset) {
  settings = normalizeSettings({
    ...settings,
    faceColor: preset.face,
    accentColor: preset.accent,
  });
  applySettings({ save: true });
  panel?.sync(settings);
}

function handleReset() {
  settings = normalizeSettings({ ...DEFAULT_SETTINGS, apiKey: settings.apiKey });
  applySettings({ save: true });
  panel?.sync(settings);
  panel?.clearInlineStatuses();
}

async function handleTestConnection() {
  if (testBusy) return;
  primeSpeech();

  const key = settings.apiKey.trim();
  if (!key) {
    panel.setTestResult('Add a Gemini API key first, then test it here.', 'warn');
    return;
  }

  testBusy = true;
  panel.setTestBusy(true);
  panel.setTestResult(`Contacting ${settings.model}…`, 'info');

  try {
    const result = await testGemini({ apiKey: key, model: settings.model });
    panel.setTestResult(`Connected to ${result.model} in ${result.ms} ms.`, 'ok');
    playSound('reply', settings);
  } catch (error) {
    panel.setTestResult(error?.message || 'Connection failed. Check the key and model.', 'error');
    playSound('error', settings);
  } finally {
    testBusy = false;
    panel.setTestBusy(false);
  }
}

function handleTestVoice() {
  primeSpeech();

  if (!voice.outputSupported) {
    panel.setVoiceResult('Speech output is not supported in this browser.', 'warn');
    return;
  }
  if (panel.voiceBusy) return;

  if (voice.isListening) {
    listenSession += 1;
    voice.cancel();
  }
  stopCurrentSpeech();
  if (appState === 'speaking' || appState === 'listening') updateAppState('idle');
  resetHint();

  panel.setVoiceBusy(true);
  panel.setVoiceResult('Speaking…', 'info');
  voice.speak(
    `This is ${settings.assistantName}. Voice test complete.`,
    voiceSettings(),
    {
      onEnd: (info) => {
        panel.setVoiceBusy(false);
        if (info?.ok) panel.setVoiceResult('Voice test complete.', 'ok');
        else panel.setVoiceResult('Voice playback failed. Try another voice, or check this device\'s speech settings.', 'error');
      },
    },
  );
}

function handleRefreshVoices() {
  const voices = voice.refreshVoices();
  panel.renderVoices(voices, settings.voiceURI);
  if (voices.length) {
    panel.setVoiceResult(`Found ${voices.length} voice${voices.length === 1 ? '' : 's'} on this device.`, 'info');
  } else {
    panel.setVoiceResult('No extra voices are ready yet. Some browsers load them late or only offer the default.', 'warn');
  }
}

function voiceSettings() {
  return {
    voiceURI: settings.voiceURI,
    rate: settings.rate,
    pitch: settings.pitch,
    language: settings.language,
  };
}

/* ---------------------------------------------------------------- transcript */

function refreshGreeting() {
  const greeting = renderGreeting(settings.greeting, { name: settings.assistantName });
  messages = greeting ? [{ role: 'assistant', text: greeting, source: 'greeting' }] : [];
  renderTranscript();
}

const SOURCE_LABELS = {
  greeting: 'Online',
  user: 'You',
  gemini: 'Gemini',
  offline: 'Offline reply',
  fallback: 'Offline fallback',
};

function createMessageElement(message) {
  const row = document.createElement('div');
  row.className = `msg msg--${message.role}`;

  if (message.role === 'assistant') {
    const avatar = document.createElement('span');
    avatar.className = 'msg__avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = Array.from(settings.assistantName)[0]?.toUpperCase() || 'J';
    row.append(avatar);
  }

  const body = document.createElement('div');
  body.className = 'msg__body';

  const bubble = document.createElement('div');
  bubble.className = 'msg__bubble';
  bubble.textContent = message.text;

  const meta = document.createElement('div');
  meta.className = 'msg__meta';
  meta.textContent = SOURCE_LABELS[message.source] || (message.role === 'user' ? 'You' : 'Reply');

  if (message.note) {
    const note = document.createElement('span');
    note.className = 'msg__note';
    note.textContent = `Gemini unavailable: ${message.note}`;
    meta.append(note);
  }

  body.append(bubble, meta);
  row.append(body);
  return row;
}

function renderTranscript({ thinking = false } = {}) {
  const fragment = document.createDocumentFragment();
  for (const message of messages.slice(-8)) {
    fragment.append(createMessageElement(message));
  }

  if (thinking) {
    const row = document.createElement('div');
    row.className = 'msg msg--assistant msg--thinking';
    row.setAttribute('aria-label', 'Thinking');

    const avatar = document.createElement('span');
    avatar.className = 'msg__avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = Array.from(settings.assistantName)[0]?.toUpperCase() || 'J';

    const body = document.createElement('div');
    body.className = 'msg__body';
    const bubble = document.createElement('div');
    bubble.className = 'msg__bubble';
    for (let i = 0; i < 3; i += 1) {
      const dot = document.createElement('span');
      dot.className = 'typing-dot';
      bubble.append(dot);
    }
    const meta = document.createElement('div');
    meta.className = 'msg__meta';
    meta.textContent = 'Thinking';
    body.append(bubble, meta);
    row.append(avatar, body);
    fragment.append(row);
  }

  els.transcript.replaceChildren(fragment);
  els.transcript.scrollTop = els.transcript.scrollHeight;
}

/* -------------------------------------------------------------------- state */

function truncate(value, maxLength) {
  const chars = Array.from(String(value));
  return chars.length > maxLength ? `${chars.slice(0, maxLength - 1).join('')}…` : chars.join('');
}

function defaultHint() {
  return voice.recognitionSupported
    ? 'Tap the mic to talk, or type a message.'
    : 'Voice input is not available in this browser. Type a message below.';
}

function resetHint() {
  setHint(defaultHint(), 'info');
}

function setHint(text, tone = 'info') {
  els.consoleHint.textContent = text;
  if (tone === 'info') delete els.consoleHint.dataset.tone;
  else els.consoleHint.dataset.tone = tone;
}

function updateMicLabels() {
  const listening = appState === 'listening';
  els.micBtn.classList.toggle('is-listening', listening);
  els.micBtn.classList.toggle('is-busy', isThinking);
  els.micBtn.setAttribute('aria-pressed', listening ? 'true' : 'false');
  els.micBtn.setAttribute('aria-label', listening ? `Stop listening to ${settings.assistantName}` : `Talk to ${settings.assistantName}`);
  els.micBtn.title = listening ? 'Tap to stop listening' : `Talk to ${settings.assistantName}`;
}

function applyStateUI() {
  document.body.dataset.state = appState;
  const copy = STATE_COPY[appState] || STATE_COPY.idle;
  els.stateChipText.textContent = copy.chip;
  els.stageState.textContent = copy.label;
  els.stageSubline.textContent = copy.sub;
  els.neuralMood.textContent = copy.mood;
  updateMicLabels();
}

function updateAppState(next) {
  const safe = STATE_COPY[next] ? next : 'idle';
  appState = safe;
  applyStateUI();
}

function voiceErrorMessage(code) {
  const messagesByCode = {
    'not-allowed': 'Microphone access is blocked. Allow microphone access in your browser, or type below.',
    'service-not-allowed': 'Microphone access is blocked. Allow microphone access in your browser, or type below.',
    'no-speech': 'I did not hear anything. Tap the mic and try again.',
    'audio-capture': 'No microphone was found. Check your device, or type below.',
    network: 'Speech recognition needs a network connection in this browser. Type below, or try again.',
    'language-not-supported': 'This browser does not support the selected listening language. Pick another one in Adjust.',
    'start-failed': 'Voice input could not start. Tap the mic to try again, or type below.',
  };
  return messagesByCode[code] || 'Voice input stopped. Tap the mic to try again, or type below.';
}

/* -------------------------------------------------------------------- voice */

function primeSpeech() {
  voice.prime();
}

function stopCurrentSpeech() {
  speechToken += 1;
  if (speakingTimer) {
    window.clearTimeout(speakingTimer);
    speakingTimer = null;
  }
  voice.cancelSpeech();
}

function startListening() {
  listenSession += 1;
  const session = listenSession;

  stopCurrentSpeech();
  if (appState === 'speaking') updateAppState('idle');

  voice.start({
    language: settings.language,
    onStart: () => {
      if (session !== listenSession) return;
      updateAppState('listening');
      setHint('Listening… speak now. Tap the mic again to stop.', 'active');
      playSound('listen', settings);
    },
    onInterim: (interim, finalText) => {
      if (session !== listenSession) return;
      const peek = String(interim || finalText || '').trim();
      if (peek) {
        setHint(`Listening: “${truncate(peek, 76)}”`, 'active');
        els.stageSubline.textContent = truncate(peek, 44);
      }
    },
    onEnd: (result) => {
      if (session !== listenSession) return;

      if (result?.text) {
        handleSubmit(result.text, { fromVoice: true });
        return;
      }

      if (result?.error) {
        updateAppState('idle');
        setHint(voiceErrorMessage(result.error), 'error');
        playSound('error', settings);
        return;
      }

      updateAppState('idle');
      if (result?.aborted) resetHint();
      else setHint('I did not catch that. Tap the mic and try again.', 'error');
    },
  });
}

function handleMicClick() {
  primeSpeech();

  if (!voice.recognitionSupported) {
    setHint(defaultHint(), 'error');
    playSound('error', settings);
    return;
  }

  if (voice.isListening) {
    voice.stop();
    setHint('Finishing listening…', 'info');
    return;
  }

  if (isThinking) {
    setHint('Still working on the last reply…', 'info');
    return;
  }

  startListening();
}

async function handleSubmit(rawText, { fromVoice = false } = {}) {
  const text = String(rawText ?? '').replace(/\s+/g, ' ').trim().slice(0, 1000);
  if (!text) return;

  if (isThinking) {
    setHint('Still working on the last reply…', 'info');
    return;
  }

  if (voice.isListening) {
    listenSession += 1;
    voice.cancel();
  }
  if (fromVoice) listenSession += 1;

  stopCurrentSpeech();
  isThinking = true;
  els.promptInput.value = '';
  hasUserMessage = true;
  messages.push({ role: 'user', text, source: 'user' });
  renderTranscript({ thinking: true });
  updateAppState('thinking');

  const requestSettings = { ...settings };
  const usingGemini = Boolean(requestSettings.apiKey.trim());
  setHint(usingGemini ? `Contacting Gemini (${requestSettings.model})…` : 'Thinking locally…', 'active');
  playSound('send', settings);

  const priorHistory = geminiHistory.slice(-12);
  let result;

  try {
    if (usingGemini) {
      try {
        const reply = await askGemini({
          apiKey: requestSettings.apiKey,
          model: requestSettings.model,
          name: requestSettings.assistantName,
          ownerName: OWNER_NAME,
          history: priorHistory,
          message: text,
        });
        geminiHistory.push(
          { role: 'user', parts: [{ text }] },
          { role: 'model', parts: [{ text: reply }] },
        );
        geminiHistory = geminiHistory.slice(-12);
        result = { text: reply, source: 'gemini' };
      } catch (error) {
        result = {
          text: offline.reply(text, settings, telemetry.snapshot()),
          source: 'fallback',
          note: error?.message || 'The Gemini request failed.',
        };
      }
    } else {
      result = {
        text: offline.reply(text, settings, telemetry.snapshot()),
        source: 'offline',
      };
    }
  } catch {
    result = {
      text: 'My local reply engine stumbled for a moment. Please try that again.',
      source: 'offline',
      note: 'The offline reply failed.',
    };
  }

  isThinking = false;
  messages.push({ role: 'assistant', text: result.text, source: result.source, note: result.note });
  renderTranscript();
  updateAppState('speaking');

  const token = ++speechToken;
  const finish = (info) => {
    if (token !== speechToken) return;
    if (speakingTimer) {
      window.clearTimeout(speakingTimer);
      speakingTimer = null;
    }
    if (appState !== 'speaking') return;
    updateAppState('idle');
    if (info && info.ok === false) {
      setHint('Voice playback was blocked. The reply is on screen. Tap the mic to try again.', 'error');
    } else {
      resetHint();
    }
  };

  playSound('reply', settings);

  if (voice.outputSupported && settings.voiceEnabled) {
    setHint('Tap the mic to interrupt and ask something new.', 'active');
    voice.speak(result.text, voiceSettings(), { onEnd: finish });
  } else {
    setHint(
      settings.voiceEnabled
        ? 'Tap the mic to ask again, or type a message.'
        : 'Voice replies are off. Tap the mic to ask again, or type a message.',
      'active',
    );
    const duration = Math.min(6500, Math.max(1300, result.text.length * 38));
    speakingTimer = window.setTimeout(() => finish(), duration);
  }
}

/* --------------------------------------------------------------- decorative */

let lastSynapsePaint = 0;

function paintSynapse(now) {
  if (now - lastSynapsePaint < 170) return;
  lastSynapsePaint = now;

  const base = appState === 'thinking' ? 96 : appState === 'listening' ? 86 : appState === 'speaking' ? 79 : 67;
  const wobble = Math.sin(now * 0.0019) * 2.2 + Math.sin(now * 0.0047 + 1.3) * 1.1;
  const value = Math.max(5, Math.min(99, Math.round(base + wobble)));
  els.synapseValue.textContent = String(value);
  els.synapseBar.style.width = `${value}%`;

  const field = 98.4 + Math.sin(now * 0.0013) * 0.9 + Math.sin(now * 0.0031 + 0.5) * 0.4;
  els.fieldValue.textContent = `${field.toFixed(1)}%`;
  els.fieldBar.style.width = `${field}%`;
}

function loop(now) {
  if (!loop.last) loop.last = now;
  const dt = Math.min(0.05, Math.max(0.001, (now - loop.last) / 1000));
  loop.last = now;

  background.frame(dt, settings, appState);
  holo.frame(dt, settings, appState);
  brain.frame(dt, settings, appState);
  telemetry.sampleFrame(dt);
  telemetry.tick(now);
  paintSynapse(now);

  window.requestAnimationFrame(loop);
}

/* --------------------------------------------------------------------- wire */

els.openSettings.addEventListener('click', () => {
  playSound('open', settings);
  panel.open();
});

els.composer.addEventListener('submit', (event) => {
  event.preventDefault();
  primeSpeech();
  if (isThinking) {
    setHint('Still working on the last reply…', 'info');
    return;
  }
  const text = els.promptInput.value;
  if (!text.trim()) {
    els.promptInput.focus();
    return;
  }
  handleSubmit(text);
});

els.micBtn.addEventListener('click', handleMicClick);

for (const button of document.querySelectorAll('[data-prompt]')) {
  button.addEventListener('click', () => {
    primeSpeech();
    if (isThinking) {
      setHint('Still working on the last reply…', 'info');
      return;
    }
    handleSubmit(button.dataset.prompt);
  });
}

window.addEventListener('pointerdown', () => primeSpeech(), { once: true, passive: true, capture: true });
window.addEventListener('keydown', () => primeSpeech(), { once: true, capture: true });
window.addEventListener('pagehide', () => {
  listenSession += 1;
  voice.cancel();
  stopCurrentSpeech();
});

/* --------------------------------------------------------------------- boot */

if (!voice.recognitionSupported) {
  els.micBtn.classList.add('is-unavailable');
}
if (!voice.outputSupported) {
  els.micBtn.classList.add('is-unavailable');
}

appState = 'idle';
applySettings({ syncPanel: true });
panel.renderVoices(voice.getVoices(), settings.voiceURI);
applyStateUI();
setHint(defaultHint(), 'info');
telemetry.start();
window.requestAnimationFrame(loop);
