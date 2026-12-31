const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * Browser speech in both directions:
 *  - SpeechRecognition (Chrome, Edge, Android Chrome, newer Safari) for listening
 *  - SpeechSynthesis for talking back, with selectable voices
 * Every path degrades to typed chat when the browser does not offer the API.
 */
export class VoiceIO {
  constructor({ onVoicesChanged } = {}) {
    this.Recognition = window.SpeechRecognition || window.webkitSpeechRecognition || null;
    this.synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
    this.Utterance = typeof window.SpeechSynthesisUtterance === 'function' ? window.SpeechSynthesisUtterance : null;
    this.outputSupported = Boolean(this.synth && this.Utterance);
    this.onVoicesChanged = typeof onVoicesChanged === 'function' ? onVoicesChanged : null;

    this.voices = [];
    this.voiceSignature = '';
    this.attempt = null;
    this.active = false;

    this.speechToken = 0;
    this.speechTimer = null;
    this.speechStartTimer = null;
    this.speechStartWatch = null;
    this.primed = false;

    this.refreshVoices = this.refreshVoices.bind(this);
    this.cleanForSpeech = this.cleanForSpeech.bind(this);

    if (this.synth) {
      const handler = () => this.refreshVoices();
      if (typeof this.synth.addEventListener === 'function') {
        this.synth.addEventListener('voiceschanged', handler);
      } else {
        this.synth.onvoiceschanged = handler;
      }
      this.refreshVoices();
      window.setTimeout(this.refreshVoices, 350);
      window.setTimeout(this.refreshVoices, 1300);
    }
  }

  get recognitionSupported() {
    return Boolean(this.Recognition);
  }

  get isListening() {
    return this.active;
  }

  getVoices() {
    return this.voices;
  }

  refreshVoices() {
    if (!this.synth) return this.voices;
    let raw = [];
    try {
      raw = this.synth.getVoices() || [];
    } catch {
      raw = [];
    }

    const seen = new Set();
    const voices = raw
      .filter((voice) => {
        const key = voice.voiceURI || voice.name;
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => {
        const aEnglish = String(a.lang || '').toLowerCase().replace('_', '-').startsWith('en') ? 0 : 1;
        const bEnglish = String(b.lang || '').toLowerCase().replace('_', '-').startsWith('en') ? 0 : 1;
        if (aEnglish !== bEnglish) return aEnglish - bEnglish;
        return String(a.name || '').localeCompare(String(b.name || ''));
      });

    this.voices = voices;
    const signature = voices.map((voice) => voice.voiceURI || voice.name).join('|');
    if (signature !== this.voiceSignature) {
      this.voiceSignature = signature;
      this.onVoicesChanged?.(voices);
    }
    return voices;
  }

  /** Call from a user gesture once so iOS Safari lets later async speech play. */
  prime() {
    if (this.primed || !this.outputSupported) return;
    this.primed = true;
    try {
      const utterance = new this.Utterance(' ');
      utterance.volume = 0;
      this.synth.speak(utterance);
    } catch {
      // Priming is best-effort only.
    }
  }

  cleanForSpeech(text) {
    return String(text ?? '')
      .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/https?:\/\/\S+/g, 'link')
      .replace(/[*_#>~|]/g, ' ')
      .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 700);
  }

  /* ------------------------------------------------------------ listening */

  /**
   * Start one listening attempt. Calls onStart after the recognizer starts and
   * exactly one of onEnd(result) when it finishes, errors, or is cancelled.
   */
  start({ language = 'en-US', onStart, onInterim, onEnd } = {}) {
    if (!this.Recognition || this.attempt) return false;
    this.cancelSpeech();

    let recognition;
    try {
      recognition = new this.Recognition();
    } catch {
      onEnd?.({ error: 'start-failed' });
      return false;
    }

    const attempt = {
      settled: false,
      finalText: '',
      recognition,
      timer: null,
      stopFallback: null,
      onInterim: typeof onInterim === 'function' ? onInterim : null,
      onEnd: typeof onEnd === 'function' ? onEnd : null,
    };
    this.attempt = attempt;
    this.active = true;

    const finish = (result) => this.finishAttempt(attempt, result);

    try {
      recognition.lang = language || 'en-US';
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;
    } catch {
      // Some engines ignore optional settings; defaults are still usable.
    }

    recognition.onresult = (event) => {
      if (attempt.settled) return;
      let interim = '';
      let finalText = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i]?.[0]?.transcript || '';
        if (event.results[i]?.isFinal) finalText += piece;
        else interim += piece;
      }
      if (finalText.trim()) attempt.finalText = `${attempt.finalText} ${finalText}`.trim();
      attempt.onInterim?.(interim.trim(), attempt.finalText);
    };

    recognition.onerror = (event) => {
      const code = event?.error || 'unknown';
      if (code === 'aborted') finish({ aborted: true });
      else finish({ error: code });
    };

    recognition.onend = () => {
      if (attempt.finalText.trim()) finish({ text: attempt.finalText.trim() });
      else finish({ empty: true });
    };

    // Longest single utterance. Stop cleanly and keep any final words.
    attempt.timer = window.setTimeout(() => {
      try {
        recognition.stop();
      } catch {
        finish(attempt.finalText.trim() ? { text: attempt.finalText.trim() } : { empty: true });
        return;
      }
      attempt.stopFallback = window.setTimeout(() => {
        finish(attempt.finalText.trim() ? { text: attempt.finalText.trim() } : { empty: true });
      }, 900);
    }, 20000);

    try {
      recognition.start();
    } catch {
      finish({ error: 'start-failed' });
      return false;
    }

    onStart?.();
    return true;
  }

  finishAttempt(attempt, result) {
    if (!attempt || attempt.settled) return;
    attempt.settled = true;
    window.clearTimeout(attempt.timer);
    window.clearTimeout(attempt.stopFallback);
    if (this.attempt === attempt) {
      this.attempt = null;
      this.active = false;
    }
    attempt.onEnd?.(result);
  }

  /** Ask the recognizer to finish; it still delivers any final words. */
  stop() {
    const attempt = this.attempt;
    if (!attempt) return;
    try {
      attempt.recognition.stop();
    } catch {
      this.finishAttempt(attempt, attempt.finalText.trim() ? { text: attempt.finalText.trim() } : { empty: true });
      return;
    }
    if (!attempt.stopFallback) {
      attempt.stopFallback = window.setTimeout(() => {
        this.finishAttempt(attempt, attempt.finalText.trim() ? { text: attempt.finalText.trim() } : { empty: true });
      }, 1500);
    }
  }

  /** Discard the current attempt immediately. No final callback is delivered. */
  cancel() {
    const attempt = this.attempt;
    if (!attempt) return;
    const recognition = attempt.recognition;
    this.finishAttempt(attempt, { aborted: true });
    try {
      recognition.abort();
    } catch {
      // Already stopped.
    }
  }

  /* -------------------------------------------------------------- speaking */

  cancelSpeech() {
    this.speechToken += 1;
    window.clearTimeout(this.speechTimer);
    window.clearTimeout(this.speechStartTimer);
    window.clearTimeout(this.speechStartWatch);
    this.speechTimer = null;
    this.speechStartTimer = null;
    this.speechStartWatch = null;
    try {
      this.synth?.cancel();
    } catch {
      // Nothing to cancel.
    }
  }

  /**
   * Speak text with the chosen browser voice. onEnd fires once with {ok} unless
   * the speech is cancelled first (then no callback fires).
   */
  speak(text, { voiceURI = '', rate = 1, pitch = 0.95, language = 'en-US' } = {}, { onEnd } = {}) {
    this.cancelSpeech();

    if (!this.outputSupported) {
      onEnd?.({ ok: false, reason: 'unsupported' });
      return;
    }

    const clean = this.cleanForSpeech(text);
    if (!clean) {
      onEnd?.({ ok: true, empty: true });
      return;
    }

    const token = this.speechToken;
    const utterance = new this.Utterance(clean);
    const wantedLang = String(language || 'en-US').toLowerCase().replace('_', '-');

    let voice = null;
    if (voiceURI) voice = this.voices.find((item) => (item.voiceURI || item.name) === voiceURI) || null;
    if (!voice) {
      voice =
        this.voices.find((item) => String(item.lang || '').toLowerCase().replace('_', '-').startsWith(wantedLang)) ||
        this.voices.find((item) => String(item.lang || '').toLowerCase().startsWith('en')) ||
        this.voices[0] ||
        null;
    }

    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || language || 'en-US';
    utterance.rate = clamp(Number(rate) || 1, 0.5, 2);
    utterance.pitch = clamp(Number(pitch) || 1, 0.5, 2);
    utterance.volume = 1;

    let done = false;
    let started = false;
    const finish = (info) => {
      if (done || token !== this.speechToken) return;
      done = true;
      window.clearTimeout(this.speechTimer);
      window.clearTimeout(this.speechStartTimer);
      window.clearTimeout(this.speechStartWatch);
      this.speechTimer = null;
      this.speechStartTimer = null;
      this.speechStartWatch = null;
      onEnd?.(info);
    };

    utterance.onstart = () => {
      started = true;
      window.clearTimeout(this.speechStartWatch);
      this.speechStartWatch = null;
    };
    utterance.onend = () => finish({ ok: true });
    utterance.onerror = (event) => {
      const code = event?.error || 'speech-error';
      if (code === 'interrupted' || code === 'canceled') return;
      finish({ ok: false, error: code });
    };

    // Safety net for browsers that occasionally drop onend (background tabs, iOS).
    this.speechTimer = window.setTimeout(
      () => finish({ ok: true, timeout: true }),
      Math.min(60000, 7000 + clean.length * 130),
    );

    // Chrome likes a small gap between cancel() and speak().
    this.speechStartTimer = window.setTimeout(() => {
      if (token !== this.speechToken || done) return;
      try {
        this.synth.speak(utterance);
      } catch {
        finish({ ok: false, error: 'speak-failed' });
      }
    }, 40);

    // Some browsers accept speak() and then stay silent (no voices, no audio
    // route, strict autoplay rules). Do not leave the HUD stuck in "speaking".
    this.speechStartWatch = window.setTimeout(() => {
      if (done || started || token !== this.speechToken) return;
      finish({ ok: false, error: 'no-start' });
      try {
        this.synth.cancel();
      } catch {
        // Nothing to cancel.
      }
    }, 3500);
  }
}
