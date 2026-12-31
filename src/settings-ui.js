import { COLOR_PRESETS } from './config.js';

const OUTPUT_FORMATS = {
  int: (value) => String(Math.round(value)),
  x: (value) => `${value.toFixed(2)}x`,
  percent01: (value) => `${Math.round(value * 100)}%`,
  percent: (value) => `${Math.round(value)}%`,
  decimal: (value) => value.toFixed(2),
};

/** Owns the Adjust drawer: fills controls, sends changes up, shows test results. */
export class SettingsPanel {
  constructor({ dialog, form, onChange, onPreset, onReset, onTestConnection, onTestVoice, onRefreshVoices }) {
    this.dialog = dialog;
    this.form = form;
    this.onChange = onChange;
    this.onPreset = onPreset;
    this.onReset = onReset;
    this.onTestConnection = onTestConnection;
    this.onTestVoice = onTestVoice;
    this.onRefreshVoices = onRefreshVoices;

    this.controls = Array.from(form.querySelectorAll('[data-setting]'));
    this.faceColor = form.querySelector('#faceColor');
    this.accentColor = form.querySelector('#accentColor');
    this.faceColorOut = form.querySelector('#faceColorOut');
    this.accentColorOut = form.querySelector('#accentColorOut');
    this.apiKeyInput = form.querySelector('#apiKey');
    this.keyToggle = form.querySelector('#toggleKey');
    this.testKeyBtn = form.querySelector('#testKey');
    this.testVoiceBtn = form.querySelector('#testVoice');
    this.testResult = form.querySelector('#testResult');
    this.voiceTestResult = form.querySelector('#voiceTestResult');
    this.voiceSelect = form.querySelector('#voiceSelect');
    this.presetRow = form.querySelector('#presetRow');
    this.saveState = dialog.querySelector('#saveState');

    this.isOpen = false;
    this.testBusy = false;
    this.voiceBusy = false;
    this.saveTimer = null;

    this.bind();
  }

  bind() {
    // No submit button lives in the form, but Enter in a text field can still
    // trigger implicit submission. Stop it so the page never reloads.
    this.form.addEventListener('submit', (event) => event.preventDefault());
    this.form.addEventListener('input', (event) => this.handleInput(event));
    this.form.addEventListener('change', (event) => this.handleCommit(event));

    this.presetRow.addEventListener('click', (event) => {
      const button = event.target.closest('[data-preset]');
      if (!button) return;
      const preset = COLOR_PRESETS.find((item) => item.id === button.dataset.preset);
      if (preset) this.onPreset?.(preset);
    });

    this.dialog.querySelector('#closeSettings').addEventListener('click', () => this.close());
    this.dialog.querySelector('#doneSettings').addEventListener('click', () => this.close());
    this.dialog.querySelector('#resetSettings').addEventListener('click', () => {
      this.onReset?.();
      this.clearInlineStatuses();
    });
    this.dialog.querySelector('#refreshVoices').addEventListener('click', () => this.onRefreshVoices?.());
    this.testVoiceBtn.addEventListener('click', () => this.onTestVoice?.());
    this.testKeyBtn.addEventListener('click', () => this.onTestConnection?.());
    this.keyToggle.addEventListener('click', () => this.toggleKeyVisibility());

    this.dialog.addEventListener('close', () => {
      this.isOpen = false;
      document.body.classList.remove('modal-open');
      this.resetKeyVisibility();
    });

    // Clicks on the backdrop hit the dialog element itself; clicks inside hit children.
    this.dialog.addEventListener('click', (event) => {
      if (event.target === this.dialog) this.close();
    });
  }

  open() {
    if (this.dialog.open) return;
    this.dialog.showModal();
    document.body.classList.add('modal-open');
    this.isOpen = true;
  }

  close() {
    if (this.dialog.open) this.dialog.close();
  }

  /* --------------------------------------------------------------- reading */

  readValue(control) {
    if (control.type === 'checkbox') return control.checked;
    if (control.type === 'range' || control.type === 'number') return Number(control.value);
    return control.value;
  }

  handleInput(event) {
    const control = event.target.closest?.('[data-setting]');
    if (!control || !this.form.contains(control)) return;
    if (control.type === 'radio' && !control.checked) return;

    const key = control.dataset.setting;
    this.updateOutput(control);
    this.updateColorLabels();
    this.updatePresets();
    if (key === 'apiKey' || key === 'model') this.clearTestResult();

    this.onChange?.(key, this.readValue(control), control);
  }

  handleCommit(event) {
    const control = event.target;
    if (!control.matches?.('input[type="text"], input[type="password"], input[type="search"], textarea')) return;
    const key = control.dataset.setting;
    if (!key) return;
    const normalized = this.onChange?.(key, control.value, control);
    if (typeof normalized === 'string') control.value = normalized;
  }

  updateOutput(control) {
    if (!control?.dataset.output) return;
    const output = document.getElementById(control.dataset.output);
    if (!output) return;
    const value = Number(control.value);
    if (!Number.isFinite(value)) return;
    const formatter = OUTPUT_FORMATS[control.dataset.format] || ((number) => String(number));
    output.textContent = formatter(value);
  }

  updateAllOutputs() {
    this.controls.forEach((control) => this.updateOutput(control));
  }

  updateColorLabels() {
    if (this.faceColor && this.faceColorOut) this.faceColorOut.textContent = this.faceColor.value.toUpperCase();
    if (this.accentColor && this.accentColorOut) this.accentColorOut.textContent = this.accentColor.value.toUpperCase();
  }

  updatePresets() {
    const face = String(this.faceColor?.value || '').toLowerCase();
    const accent = String(this.accentColor?.value || '').toLowerCase();
    this.presetRow.querySelectorAll('[data-preset]').forEach((button) => {
      const preset = COLOR_PRESETS.find((item) => item.id === button.dataset.preset);
      const active = Boolean(preset && preset.face === face && preset.accent === accent);
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  /* ---------------------------------------------------------------- public */

  /** Copy a full settings object into the form controls. */
  sync(settings) {
    if (!settings) return;
    for (const control of this.controls) {
      const key = control.dataset.setting;
      if (!(key in settings)) continue;
      const value = settings[key];
      if (control.type === 'checkbox') {
        control.checked = Boolean(value);
      } else if (control.type === 'radio') {
        control.checked = control.value === value;
      } else {
        control.value = value ?? '';
      }
    }
    this.updateAllOutputs();
    this.updateColorLabels();
    this.updatePresets();
  }

  renderVoices(voices, selectedURI = '') {
    if (!this.voiceSelect) return;
    this.voiceSelect.replaceChildren(new Option('Auto (browser default)', ''));
    for (const voice of voices || []) {
      const uri = voice.voiceURI || voice.name;
      const label = `${voice.name || 'Voice'} (${voice.lang || 'unknown language'})`;
      this.voiceSelect.add(new Option(label, uri));
    }
    const available = new Set(Array.from(this.voiceSelect.options).map((option) => option.value));
    this.voiceSelect.value = selectedURI && available.has(selectedURI) ? selectedURI : '';
  }

  clearTestResult() {
    if (this.testBusy) return;
    if (this.testResult) {
      this.testResult.textContent = '';
      delete this.testResult.dataset.tone;
    }
  }

  clearInlineStatuses() {
    for (const element of [this.testResult, this.voiceTestResult]) {
      if (!element) continue;
      element.textContent = '';
      delete element.dataset.tone;
    }
  }

  setStatus(element, message, tone) {
    if (!element) return;
    element.textContent = message || '';
    if (tone) element.dataset.tone = tone;
    else delete element.dataset.tone;
  }

  setTestResult(message, tone) {
    this.setStatus(this.testResult, message, tone);
  }

  setVoiceResult(message, tone) {
    this.setStatus(this.voiceTestResult, message, tone);
  }

  setTestBusy(busy) {
    this.testBusy = Boolean(busy);
    if (!this.testKeyBtn) return;
    this.testKeyBtn.disabled = this.testBusy;
    this.testKeyBtn.textContent = this.testBusy ? 'Testing…' : 'Test connection';
  }

  setVoiceBusy(busy) {
    this.voiceBusy = Boolean(busy);
    if (!this.testVoiceBtn) return;
    this.testVoiceBtn.disabled = this.voiceBusy;
    this.testVoiceBtn.textContent = this.voiceBusy ? 'Speaking…' : 'Test voice';
  }

  setSaveState(message, tone = '') {
    if (!this.saveState) return;
    window.clearTimeout(this.saveTimer);
    this.saveState.textContent = message;
    if (tone) this.saveState.dataset.tone = tone;
    else delete this.saveState.dataset.tone;

    if (tone === 'ok') {
      this.saveTimer = window.setTimeout(() => {
        if (this.saveState.dataset.tone === 'ok') {
          this.saveState.textContent = 'Changes save automatically';
          delete this.saveState.dataset.tone;
        }
      }, 1900);
    }
  }

  toggleKeyVisibility() {
    if (!this.apiKeyInput) return;
    const show = this.apiKeyInput.type === 'password';
    this.apiKeyInput.type = show ? 'text' : 'password';
    this.keyToggle.setAttribute('aria-label', show ? 'Hide API key' : 'Show API key');
    this.keyToggle.setAttribute('aria-pressed', show ? 'true' : 'false');
  }

  resetKeyVisibility() {
    if (!this.apiKeyInput) return;
    this.apiKeyInput.type = 'password';
    this.keyToggle.setAttribute('aria-label', 'Show API key');
    this.keyToggle.setAttribute('aria-pressed', 'false');
  }
}
