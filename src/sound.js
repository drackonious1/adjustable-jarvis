let audioContext = null;

const PATTERNS = {
  listen: [
    [523.25, 0, 0.09, 'sine', 0.035],
    [783.99, 0.09, 0.14, 'sine', 0.03],
  ],
  send: [
    [659.25, 0, 0.05, 'triangle', 0.028],
    [880, 0.05, 0.08, 'sine', 0.022],
  ],
  reply: [
    [783.99, 0, 0.09, 'sine', 0.028],
    [1046.5, 0.09, 0.11, 'sine', 0.025],
    [1318.51, 0.2, 0.17, 'sine', 0.022],
  ],
  error: [
    [246.94, 0, 0.12, 'triangle', 0.035],
    [185, 0.13, 0.2, 'triangle', 0.03],
  ],
  open: [
    [440, 0, 0.06, 'sine', 0.024],
    [659.25, 0.06, 0.1, 'sine', 0.02],
  ],
};

/** Tiny Web Audio chimes. No audio files; all sounds are generated in the browser. */
export function playSound(kind, settings) {
  if (!settings || settings.soundEffects === false) return;
  const pattern = PATTERNS[kind];
  if (!pattern) return;

  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioContext) audioContext = new AudioCtx();
    if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});

    const now = audioContext.currentTime;
    for (const [frequency, offset, duration, type, volume] of pattern) {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, now + offset);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(volume, now + offset + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + duration);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(now + offset);
      oscillator.stop(now + offset + duration + 0.03);
    }
  } catch {
    // Audio is a nice-to-have. Never let it interrupt the interface.
  }
}
