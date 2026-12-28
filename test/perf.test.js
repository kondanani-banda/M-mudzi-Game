// The frame-time governor must actually react to slow frames, be reluctant to
// raise quality again, and never leave its tier table.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PerfGovernor, QUALITY, TIERS, detectTier, isMobile, qualityOf, zoomFactor } from '../src/render/perf.js';

const feed = (governor, ms, frames) => {
  for (let i = 0; i < frames; i++) governor.sample(ms / 1000);
};

test('every tier describes a cheaper picture than the one above it', () => {
  assert.deepEqual(TIERS, ['minimum', 'low', 'medium', 'high']);
  for (let i = 1; i < TIERS.length; i++) {
    const better = QUALITY[TIERS[i]];
    const worse = QUALITY[TIERS[i - 1]];
    assert.ok(better.pixelRatio >= worse.pixelRatio, `${TIERS[i]} must not render fewer pixels than ${TIERS[i - 1]}`);
    assert.ok(better.vegetation >= worse.vegetation, `${TIERS[i]} must not draw less scenery`);
    assert.ok(better.rain >= worse.rain);
    assert.ok(better.villagers >= worse.villagers);
    assert.ok(better.animals >= worse.animals);
    if (worse.shadows) assert.ok(better.shadowSize >= worse.shadowSize);
    assert.ok(better.shadowExtent >= worse.shadowExtent, 'a better tier may not shrink the shadow box');
    assert.ok(better.treeShadows >= worse.treeShadows ? 1 : 0);
  }
  assert.equal(QUALITY.minimum.shadows, false);
  // Leafy canopies are the most expensive thing on screen, so the cheap tiers
  // use the faceted (20-triangle) version rather than the round one.
  assert.equal(QUALITY.high.treeRound, 1);
  for (const tier of ['medium', 'low', 'minimum']) assert.equal(QUALITY[tier].treeRound, 0);
  for (let i = 1; i < TIERS.length; i++) assert.ok(QUALITY[TIERS[i]].crops >= QUALITY[TIERS[i - 1]].crops);
});

test('detectTier reads the device hints', () => {
  assert.equal(detectTier({ hardwareConcurrency: 2, deviceMemory: 2 }), 'low');
  assert.equal(detectTier({ hardwareConcurrency: 4, deviceMemory: 4 }), 'medium');
  assert.equal(detectTier({ hardwareConcurrency: 8, deviceMemory: 8, devicePixelRatio: 1 }), 'high');
  assert.equal(detectTier({ hardwareConcurrency: 8, deviceMemory: 8, devicePixelRatio: 3 }), 'medium');
  assert.equal(qualityOf('nonsense'), QUALITY.high);
});

test('phones start low however many cores they report', () => {
  const android = 'Mozilla/5.0 (Linux; Android 10; VOG-L29) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
  // A Huawei P30 Pro: eight cores, 6-8 GB, a 3x display. None of that means it
  // can afford desktop detail on a Mali GPU.
  assert.equal(isMobile({ userAgent: android }), true);
  assert.equal(detectTier({ userAgent: android, hardwareConcurrency: 8, deviceMemory: 6, devicePixelRatio: 3 }), 'low');
  // A cheap phone with a very dense screen goes straight to the floor.
  assert.equal(detectTier({ userAgent: android, hardwareConcurrency: 4, deviceMemory: 2, devicePixelRatio: 3.8 }), 'minimum');
  // Touch-only tablets and laptops are told apart by their user agent.
  assert.equal(isMobile({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120', coarsePointer: true, screenWidth: 1440 }), false);
  assert.equal(isMobile({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120', coarsePointer: true, screenWidth: 800 }), true);
  // And no phone tier pays for multi-sampled antialiasing.
  for (const tier of ['minimum', 'low', 'medium']) assert.equal(QUALITY[tier].antialias, false);
});

test('slow frames step the tier down and notify', () => {
  const seen = [];
  const governor = new PerfGovernor({ tier: 'high', cooldown: 500 });
  governor.onChange((tier, quality) => seen.push([tier, quality]));
  feed(governor, 40, 45); // one full window at 25 fps
  assert.equal(governor.tier, 'high', 'a single window is not enough to judge');
  feed(governor, 40, 60);
  assert.equal(governor.tier, 'medium');
  assert.equal(seen.length, 1);
  assert.equal(seen[0][0], 'medium');
  assert.equal(seen[0][1], QUALITY.medium);
  feed(governor, 40, 120);
  assert.equal(governor.tier, 'low');
});

test('quality never goes below the minimum tier', () => {
  const governor = new PerfGovernor({ tier: 'low', cooldown: 100 });
  feed(governor, 60, 400);
  assert.equal(governor.tier, 'minimum');
  assert.equal(governor.index, 0);
});

test('headroom raises quality again, but only after a long quiet spell', () => {
  const governor = new PerfGovernor({ tier: 'low', settle: 4000 });
  feed(governor, 8, 45 * 3); // 125 fps, but not long enough yet
  assert.equal(governor.tier, 'low');
  feed(governor, 8, 45 * 60); // plenty of settled good frames
  assert.ok(governor.index > TIERS.indexOf('low'), `expected an upgrade, still at ${governor.tier}`);
});

test('one stall is forgiven, a run of freezes is not', () => {
  const governor = new PerfGovernor({ tier: 'high', cooldown: 10 });
  // A single 1.2s hitch (a tab switch, a shader compile) among healthy frames.
  feed(governor, 12, 20);
  governor.sample(1.2);
  feed(governor, 12, 40);
  assert.equal(governor.tier, 'high', 'one stall among fast frames must not cost detail');

  // A phone that keeps freezing: quarter-second stalls between short frames.
  const frozen = new PerfGovernor({ tier: 'low', cooldown: 10 });
  for (let i = 0; i < 120; i++) frozen.sample(i % 3 === 0 ? 0.28 : 0.012);
  assert.equal(frozen.tier, 'minimum', `freezes must reach the floor, got ${frozen.tier}`);
  governor.pause();
  feed(governor, 50, 300);
  assert.equal(governor.tier, 'high');
  governor.resume();
  feed(governor, 50, 120);
  // 20 fps is severe, so the governor skips a tier rather than creeping down.
  assert.ok(governor.index < TIERS.indexOf('high'), `expected a downgrade, got ${governor.tier}`);
});

test('a device crawling at a few frames a second still loses detail', () => {
  // The old governor dropped every frame slower than 250 ms as "not steady
  // state", so a phone rendering at 3 fps stayed on the tier that broke it.
  const governor = new PerfGovernor({ tier: 'high', cooldown: 100 });
  feed(governor, 333, 200);
  assert.equal(governor.tier, 'minimum');
});

test('the reported fps tracks the frame time', () => {
  const governor = new PerfGovernor({ tier: 'high' });
  feed(governor, 1000 / 30, 300);
  assert.ok(Math.abs(governor.fps - 30) < 3, `fps ${governor.fps} should be near 30`);
});

test('zooming out buys back scenery', () => {
  // At the far end of the camera the whole map is in frame, so the same
  // instance costs vertices to draw a couple of pixels.
  assert.equal(zoomFactor(20), 1, 'close in, draw everything');
  assert.equal(zoomFactor(46), 1);
  assert.equal(zoomFactor(52), 0.6);
  assert.equal(zoomFactor(85), 0.35);
  assert.ok(zoomFactor(70) < zoomFactor(50), 'further out may never mean more scenery');
  assert.equal(zoomFactor(NaN), 1, 'a nonsense distance falls back to full detail');
});
