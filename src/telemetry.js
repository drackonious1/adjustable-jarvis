const pad2 = (value) => String(value).padStart(2, '0');

const shortTimeFormat = new Intl.DateTimeFormat('en-US', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const fullTimeFormat = new Intl.DateTimeFormat('en-US', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
const shortDateFormat = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const longDateFormat = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function detectDevice() {
  const ua = navigator.userAgent || '';
  const touch = (navigator.maxTouchPoints || 0) > 0;

  if (/iPhone|iPod/i.test(ua)) return 'Phone · iOS';
  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && touch)) return 'Tablet · iPadOS';
  if (/Android/i.test(ua)) return /Mobile/i.test(ua) ? 'Phone · Android' : 'Tablet · Android';

  const platform = navigator.userAgentData?.platform || navigator.platform || '';
  if (/Win/i.test(platform)) return 'Desktop · Windows';
  if (/Mac/i.test(platform)) return 'Desktop · macOS';
  if (/Linux/i.test(platform)) return 'Desktop · Linux';
  return touch ? 'Touch device' : 'Desktop';
}

/** Live clock, battery and browser hardware readouts. Missing APIs show a clear fallback. */
export class Telemetry {
  constructor(elements) {
    this.els = elements;
    this.fps = 60;
    this.lastFpsPaint = 0;
    this.batteryLevel = null;
    this.batteryCharging = null;
    this.device = detectDevice();
    this.memory = null;
    this.threads = null;
    this.lastHeapPaint = 0;
    this.clockTimer = null;
  }

  start() {
    this.paintClock();
    this.clockTimer = window.setInterval(() => this.paintClock(), 250);

    this.els.deviceValue.textContent = this.device;
    this.els.deviceValue.title = navigator.userAgent || '';

    const memory = Number(navigator.deviceMemory);
    if (Number.isFinite(memory) && memory > 0) {
      this.memory = memory;
      this.els.memoryValue.textContent = `${memory} GB`;
      this.els.memoryValue.title = 'Approximate device memory class reported by the browser';
    } else {
      this.els.memoryValue.textContent = 'Not shared';
      this.els.memoryValue.title = 'This browser does not share device memory';
    }

    const threads = Number(navigator.hardwareConcurrency);
    if (Number.isFinite(threads) && threads > 0) {
      this.threads = threads;
      this.els.threadsValue.textContent = `${threads} thread${threads === 1 ? '' : 's'}`;
    } else {
      this.els.threadsValue.textContent = 'Not shared';
    }

    this.paintHeap();
    window.setInterval(() => this.paintHeap(), 1500);
    this.setupBattery();
  }

  setupBattery() {
    if (typeof navigator.getBattery !== 'function') {
      this.els.batteryValue.textContent = 'Not shared';
      this.els.batteryBar.style.width = '0%';
      this.els.batteryValue.title = 'The Battery Status API is not available in this browser';
      return;
    }

    navigator
      .getBattery()
      .then((battery) => {
        const paint = () => {
          const level = clamp(Math.round(battery.level * 100), 0, 100);
          this.batteryLevel = level;
          this.batteryCharging = Boolean(battery.charging);
          this.els.batteryBar.style.width = `${level}%`;
          this.els.batteryValue.textContent = `${level}%${battery.charging ? ' · charging' : ''}`;
        };
        paint();
        battery.addEventListener('levelchange', paint);
        battery.addEventListener('chargingchange', paint);
      })
      .catch(() => {
        this.els.batteryValue.textContent = 'Not shared';
        this.els.batteryValue.title = 'The browser did not share battery status';
      });
  }

  paintClock() {
    const now = new Date();
    this.els.topbarTime.textContent = shortTimeFormat.format(now);
    this.els.topbarDate.textContent = shortDateFormat.format(now);
    this.els.bigTime.textContent = fullTimeFormat.format(now);
    this.els.bigDate.textContent = longDateFormat.format(now);
  }

  paintHeap() {
    const memory = typeof performance !== 'undefined' ? performance.memory : null;
    if (memory && Number.isFinite(memory.usedJSHeapSize)) {
      const used = Math.round(memory.usedJSHeapSize / 1048576);
      this.els.heapValue.textContent = `${used} MB`;
      if (Number.isFinite(memory.jsHeapSizeLimit)) {
        const limit = Math.round(memory.jsHeapSizeLimit / 1048576);
        this.els.heapValue.title = `JavaScript heap in use: ${used} MB of a ${limit} MB limit (Chrome-reported, not total device RAM)`;
      }
    } else {
      this.els.heapValue.textContent = 'Not shared';
      this.els.heapValue.title = 'This browser does not expose JavaScript heap usage';
    }
  }

  /** Call once per animation frame so the FPS readout reflects real drawing speed. */
  sampleFrame(dt) {
    if (document.hidden || !Number.isFinite(dt) || dt < 0.004 || dt > 0.5) return;
    const instant = clamp(1 / dt, 1, 120);
    this.fps += (instant - this.fps) * 0.08;
  }

  tick(now) {
    if (now - this.lastFpsPaint < 500) return;
    this.lastFpsPaint = now;
    this.els.fpsValue.textContent = `${Math.round(this.fps)} fps`;
  }

  snapshot() {
    let localTime = '';
    try {
      localTime = fullTimeFormat.format(new Date());
    } catch {
      localTime = '';
    }
    return {
      batteryLevel: this.batteryLevel,
      batteryCharging: this.batteryCharging,
      online: typeof navigator.onLine === 'boolean' ? navigator.onLine : true,
      fps: Math.round(this.fps),
      device: this.device,
      memory: this.memory,
      threads: this.threads,
      localTime,
    };
  }
}

export { pad2 };
