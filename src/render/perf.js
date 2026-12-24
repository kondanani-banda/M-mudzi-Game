// Frame-time governor: keeps the game playable on weak hardware by trading
// visual detail for frames instead of letting the browser crawl.
//
// It watches a rolling window of frame times, steps down a quality tier when
// the median frame is too slow, and creeps back up when there is headroom to
// spare. Choices are deliberately conservative: dropping detail is cheap and
// instant, raising it again waits a while so the game cannot oscillate.
export const TIERS = ['minimum', 'low', 'medium', 'high'];

export const QUALITY = {
  high: { pixelRatio: 1.5, shadowSize: 1536, shadows: true, vegetation: 1, rain: 1, villagers: 130, animals: 44 },
  medium: { pixelRatio: 1.25, shadowSize: 1024, shadows: true, vegetation: 0.8, rain: 0.75, villagers: 100, animals: 34 },
  low: { pixelRatio: 1, shadowSize: 512, shadows: true, vegetation: 0.55, rain: 0.5, villagers: 70, animals: 22 },
  minimum: { pixelRatio: 0.75, shadowSize: 0, shadows: false, vegetation: 0.3, rain: 0.25, villagers: 45, animals: 12 },
};

export const qualityOf = (tier) => QUALITY[TIERS.includes(tier) ? tier : 'high'];

// A first guess before a single frame has been measured.
export function detectTier(env = {}) {
  const cores = env.hardwareConcurrency ?? 4;
  const memory = env.deviceMemory ?? 4; // Chrome and Android only
  const dpr = env.devicePixelRatio ?? 1;
  if (cores <= 2 || memory <= 2) return 'low';
  if (cores <= 4 || memory <= 4) return 'medium';
  // A 4K screen or a high-density phone shades far more pixels per frame.
  if (dpr >= 3) return 'medium';
  return 'high';
}

export class PerfGovernor {
  constructor({ tier = 'high', window = 45, slow = 22, fast = 13, cooldown = 1500, settle = 5000 } = {}) {
    this.index = Math.max(0, TIERS.indexOf(tier));
    this.samples = [];
    this.window = window;
    this.slow = slow;
    this.fast = fast;
    this.cooldown = cooldown;
    this.settle = settle;
    this.since = 0;
    this.fastRun = 0;
    this.slowRun = 0;
    this.framesSinceEval = 0;
    this.fps = 60;
    this.listeners = [];
    this.paused = false;
  }

  get tier() {
    return TIERS[this.index];
  }

  get quality() {
    return QUALITY[this.tier];
  }

  onChange(fn) {
    this.listeners.push(fn);
    return () => {
      const at = this.listeners.indexOf(fn);
      if (at >= 0) this.listeners.splice(at, 1);
    };
  }

  // Nothing measured while the tab is hidden or the WebGL context is lost.
  pause() {
    this.paused = true;
    this.samples.length = 0;
  }

  resume() {
    this.paused = false;
    this.samples.length = 0;
  }

  sample(dtSeconds) {
    const ms = dtSeconds * 1000;
    // Ignore stalls (background tab, devtools, shader compile): they say
    // nothing about steady-state cost and would drag quality down unfairly.
    if (this.paused || !(ms > 0) || ms > 250) return;
    this.samples.push(ms);
    if (this.samples.length > this.window) this.samples.shift();
    this.since += ms;
    this.framesSinceEval += 1;
    this.fps += (1000 / ms - this.fps) * 0.08;
    // Judge at most once per window so a single janky stretch is weighed once.
    if (this.samples.length < this.window || this.framesSinceEval < this.window) return;
    this.framesSinceEval = 0;

    const sorted = [...this.samples].sort((a, b) => a - b);
    const median = sorted[sorted.length >> 1];
    if (median > this.slow) {
      this.fastRun = 0;
      // Two slow windows in a row: one bad window can just be a heavy moment
      // (a month ticking over, a wave of smoke) rather than the device.
      this.slowRun += 1;
      if (this.index > 0 && this.slowRun >= 2 && this.since >= this.cooldown) this.adopt(this.index - 1);
      return;
    }
    this.slowRun = 0;
    if (median < this.fast && this.index < TIERS.length - 1) {
      this.fastRun += 1;
      // Two quiet windows in a row, well after the last change.
      if (this.fastRun >= 2 && this.since >= this.settle) {
        this.fastRun = 0;
        this.adopt(this.index + 1);
      }
      return;
    }
    this.fastRun = 0;
  }

  adopt(index) {
    this.index = Math.max(0, Math.min(TIERS.length - 1, index));
    this.since = 0;
    this.slowRun = 0;
    this.framesSinceEval = 0;
    this.samples.length = 0;
    for (const fn of this.listeners) fn(this.tier, this.quality);
  }
}
