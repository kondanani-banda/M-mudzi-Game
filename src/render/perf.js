// Frame-time governor: keeps the game playable on weak hardware by trading
// visual detail for frames instead of letting the browser crawl.
//
// Phones need a different starting point from desktops: a Kirin or Snapdragon
// reports eight cores and plenty of RAM, so core counts say nothing, while a
// tile-based GPU pays dearly for multi-sample antialiasing, a 1536px shadow map
// re-rendered every frame and a 1.5x pixel ratio. Mobile therefore starts at
// "low" and the governor judges the rest from real frame times.
export const TIERS = ['minimum', 'low', 'medium', 'high'];

export const QUALITY = {
  high: {
    pixelRatio: 1.5, antialias: true, shadowSize: 1536, shadows: true, shadowHz: 60,
    vegetation: 1, treeRound: 1, crops: 1, rain: 2600, terrain: 1, smoke: 60, villagers: 130, animals: 44,
  },
  medium: {
    pixelRatio: 1.25, antialias: false, shadowSize: 1024, shadows: true, shadowHz: 30,
    vegetation: 0.8, treeRound: 0, crops: 0.85, rain: 1800, terrain: 0.75, smoke: 36, villagers: 100, animals: 34,
  },
  low: {
    pixelRatio: 1, antialias: false, shadowSize: 512, shadows: true, shadowHz: 15,
    vegetation: 0.55, treeRound: 0, crops: 0.7, rain: 900, terrain: 0.55, smoke: 16, villagers: 70, animals: 22,
  },
  minimum: {
    pixelRatio: 0.85, antialias: false, shadowSize: 0, shadows: false, shadowHz: 0,
    vegetation: 0.28, treeRound: 0, crops: 0.5, rain: 400, terrain: 0.4, smoke: 0, villagers: 45, animals: 12,
  },
};

export const qualityOf = (tier) => QUALITY[TIERS.includes(tier) ? tier : 'high'];

// Phones and tablets: a coarse pointer on a small screen, or a mobile user agent.
export function isMobile(env = {}) {
  if (typeof env.mobile === 'boolean') return env.mobile;
  const ua = env.userAgent ?? '';
  if (/Android|iPhone|iPod|iPad|Windows Phone|Mobile Safari|HuaweiBrowser|MIUI/i.test(ua)) return true;
  return Boolean(env.coarsePointer) && (env.screenWidth ?? 1024) < 900;
}

// A first guess before a single frame has been measured.
export function detectTier(env = {}) {
  const cores = env.hardwareConcurrency ?? 4;
  const memory = env.deviceMemory ?? 4;
  const dpr = env.devicePixelRatio ?? 1;
  if (isMobile(env)) {
    // Judged by device class rather than by core count, which phones inflate.
    if (cores <= 4 || memory <= 2 || dpr >= 3.5) return 'minimum';
    return 'low';
  }
  if (cores <= 2 || memory <= 2) return 'low';
  if (cores <= 4 || memory <= 4) return 'medium';
  // A 4K monitor shades far more pixels per frame than a laptop panel.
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

  // Nothing measured while the tab is hidden, pinned, or the context is lost.
  pause() {
    this.paused = true;
    this.samples.length = 0;
  }

  resume() {
    this.paused = false;
    this.samples.length = 0;
  }

  // Pins a tier by hand: the governor stops second-guessing the choice.
  pin(tier) {
    const index = TIERS.indexOf(tier);
    if (index < 0) return;
    this.index = index;
    this.samples.length = 0;
    this.since = 0;
    this.slowRun = 0;
    this.fastRun = 0;
    for (const fn of this.listeners) fn(this.tier, this.quality);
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
      if (this.index > 0 && this.slowRun >= 2 && this.since >= this.cooldown) {
        // Severely slow (below ~23 fps) means "this tier is hopeless": skip one.
        this.adopt(this.index - (median > this.slow * 2 ? 2 : 1));
      }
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
    this.fastRun = 0;
    this.framesSinceEval = 0;
    this.samples.length = 0;
    for (const fn of this.listeners) fn(this.tier, this.quality);
  }
}
