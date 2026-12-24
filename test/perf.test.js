// The frame-time governor must actually react to slow frames, be reluctant to
// raise quality again, and never leave its tier table.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PerfGovernor, QUALITY, TIERS, detectTier, qualityOf } from '../src/render/perf.js';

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
  }
  assert.equal(QUALITY.minimum.shadows, false);
});

test('detectTier reads the device hints', () => {
  assert.equal(detectTier({ hardwareConcurrency: 2, deviceMemory: 2 }), 'low');
  assert.equal(detectTier({ hardwareConcurrency: 4, deviceMemory: 4 }), 'medium');
  assert.equal(detectTier({ hardwareConcurrency: 8, deviceMemory: 8, devicePixelRatio: 1 }), 'high');
  assert.equal(detectTier({ hardwareConcurrency: 8, deviceMemory: 8, devicePixelRatio: 3 }), 'medium');
  assert.equal(qualityOf('nonsense'), QUALITY.high);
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

test('stalls and hidden tabs do not trigger a downgrade', () => {
  const governor = new PerfGovernor({ tier: 'high', cooldown: 10 });
  for (let i = 0; i < 100; i++) governor.sample(1.2); // 1.2s hitch each time
  assert.equal(governor.tier, 'high');
  assert.equal(governor.samples.length, 0);
  governor.pause();
  feed(governor, 50, 300);
  assert.equal(governor.tier, 'high');
  governor.resume();
  feed(governor, 50, 120);
  assert.equal(governor.tier, 'medium');
});

test('the reported fps tracks the frame time', () => {
  const governor = new PerfGovernor({ tier: 'high' });
  feed(governor, 1000 / 30, 300);
  assert.ok(Math.abs(governor.fps - 30) < 3, `fps ${governor.fps} should be near 30`);
});
