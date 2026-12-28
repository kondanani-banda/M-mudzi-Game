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
    pixelRatio: 1.5, antialias: true, shadowSize: 1536, shadows: true, shadowHz: 60, shadowExtent: 40,
    treeShadows: true,
    vegetation: 1, treeRound: 1, crops: 1, rain: 2600, terrain: 1, smoke: 60, villagers: 130, animals: 44,
  },
  medium: {
    pixelRatio: 1.25, antialias: false, shadowSize: 1024, shadows: true, shadowHz: 30, shadowExtent: 28,
    treeShadows: false,
    vegetation: 0.8, treeRound: 0, crops: 0.85, rain: 1800, terrain: 0.75, smoke: 36, villagers: 100, animals: 34,
  },
  low: {
    pixelRatio: 1, antialias: false, shadowSize: 512, shadows: true, shadowHz: 15, shadowExtent: 22,
    treeShadows: false,
    vegetation: 0.55, treeRound: 0, crops: 0.7, rain: 900, terrain: 0.55, smoke: 16, villagers: 70, animals: 22,
  },
  minimum: {
    pixelRatio: 0.75, antialias: false, shadowSize: 0, shadows: false, shadowHz: 0, shadowExtent: 16,
    treeShadows: false,
    vegetation: 0.28, treeRound: 0, crops: 0.4, rain: 300, terrain: 0.3, smoke: 0, villagers: 36, animals: 8,
  },
};

export const qualityOf = (tier) => QUALITY[TIERS.includes(tier) ? tier : 'high'];

// How much scenery a zoom level can afford. Pulled right back, the whole map is
// in frame and every instance still costs vertices while covering a few pixels;
// the small stuff (grass tufts, field crops) is not even visible at that height.
// The thresholds are camera distance from the point being looked at.
export function zoomFactor(distance) {
  if (!Number.isFinite(distance)) return 1;
  if (distance > 64) return 0.35;
  if (distance > 46) return 0.6;
  return 1;
}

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
    this.freezes = 0;
    this.worst = 0;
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
    this.freezes = 0;
    this.worst = 0;
    for (const fn of this.listeners) fn(this.tier, this.quality);
  }

  sample(dtSeconds) {
    const ms = dtSeconds * 1000;
    if (this.paused || !(ms > 0)) return;
    // A frame this long is a freeze the player can see. It used to be dropped
    // as "not steady state", which meant a phone stuck at two frames a second
    // never registered as slow and never lost detail. Freezes are counted
    // separately, and the sample is capped rather than discarded, so a single
    // hitch still cannot drag a healthy window down.
    if (ms > 100) this.freezes += 1;
    this.worst = Math.max(this.worst, ms);
    this.samples.push(Math.min(250, ms));
    if (this.samples.length > this.window) this.samples.shift();
    this.since += ms;
    this.framesSinceEval += 1;
    this.fps += (1000 / Math.min(250, ms) - this.fps) * 0.08;
    // Judge at most once per window so a single janky stretch is weighed once.
    if (this.samples.length < this.window || this.framesSinceEval < this.window) return;
    this.framesSinceEval = 0;

    const sorted = [...this.samples].sort((a, b) => a - b);
    const median = sorted[sorted.length >> 1];
    const freezes = this.freezes;
    const worst = this.worst;
    this.freezes = 0;
    this.worst = 0;
    // A window is bad when the typical frame is slow *or* when the game keeps
    // freezing, even if the frames in between are quick.
    if (median > this.slow || freezes >= 3) {
      this.fastRun = 0;
      // Two slow windows in a row: one bad window can just be a heavy moment
      // (a month ticking over, a wave of smoke) rather than the device.
      this.slowRun += 1;
      if (this.index > 0 && this.slowRun >= 2 && this.since >= this.cooldown) {
        // Hopeless (well under 30 fps, quarter-second freezes) skips two tiers
        // so a phone is not left crawling for another ten seconds.
        const hopeless = median > this.slow * 2 || worst > 200 || freezes >= 6;
        this.adopt(this.index - (hopeless ? 2 : 1));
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
