import test from 'node:test';
import assert from 'node:assert/strict';
import { findPath } from '../src/render/agents.js';
import { MAP_H, MAP_W, T, terrainAt } from '../src/sim/map.js';
import { BUILDINGS } from '../src/sim/data.js';
import { createGame } from '../src/sim/game.js';

const idx = (x, z) => Math.floor(z) * MAP_W + Math.floor(x);
const blockedFor = (state) => {
  const set = new Set();
  for (const b of state.buildings) {
    if (['field', 'stalls', 'woodlot', 'market'].includes(b.type)) continue;
    const d = BUILDINGS[b.type];
    for (let z = b.z; z < b.z + d.h; z++) for (let x = b.x; x < b.x + d.w; x++) set.add(z * MAP_W + x);
  }
  return set;
};

test('a path walks tile by tile and ends at the destination', () => {
  const path = findPath(new Set(), [20.4, 30.6], [26.5, 24.5]);
  assert.ok(path.length > 1);
  assert.deepEqual(path.at(-1), [26.5, 24.5]);
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1];
    const [bx, bz] = path[i];
    assert.ok(Math.abs(bx - ax) <= 1.01 && Math.abs(bz - az) <= 1.01, `step ${i} jumps`);
  }
});

test('paths never cross the river', () => {
  for (const [from, to] of [[[12, 30], [50, 8]], [[45, 20], [8, 40]], [[28, 5], [30, 40]]]) {
    const path = findPath(new Set(), from, to);
    for (const [x, z] of path) {
      assert.notEqual(terrainAt(Math.floor(x), Math.floor(z)), T.WATER, `path through water at ${x},${z}`);
    }
  }
});

test('buildings are avoided when a detour is cheap', () => {
  const wall = new Set();
  for (let z = 20; z <= 26; z++) wall.add(idx(30, z));
  const path = findPath(wall, [25.5, 23.5], [36.5, 23.5]);
  assert.deepEqual(path.at(-1), [36.5, 23.5]);
  for (const [x, z] of path) assert.ok(!wall.has(idx(x, z)), `walked through a building at ${x},${z}`);
});

test('an enclosed destination still returns a usable path', () => {
  const box = new Set();
  for (let x = 20; x <= 24; x++) { box.add(idx(x, 20)); box.add(idx(x, 24)); }
  for (let z = 21; z <= 23; z++) { box.add(idx(20, z)); box.add(idx(24, z)); }
  const path = findPath(box, [10.5, 22.5], [22.5, 22.5]);
  assert.deepEqual(path.at(-1), [22.5, 22.5]);
});

test('busy maps finish quickly instead of flooding the queue', () => {
  // This exact layout used to make the open list grow without bound and hang
  // the game for minutes.
  const state = createGame('centre');
  const blocked = blockedFor(state);
  const started = Date.now();
  for (let i = 0; i < 120; i++) {
    const from = [26.8 + (i % 7), 43.6 - (i % 5)];
    const to = [31.2 - (i % 6), 5.2 + (i % 4)];
    const path = findPath(blocked, from, to);
    assert.deepEqual(path.at(-1), to, `destination reached for ${from}`);
  }
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 4000, `120 paths took ${elapsed}ms`);
});

test('random pairs across the whole map all terminate with a destination', () => {
  const state = createGame('village');
  const blocked = blockedFor(state);
  let seed = 99;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 200; i++) {
    const from = [rnd() * MAP_W, rnd() * MAP_H];
    const to = [rnd() * MAP_W, rnd() * MAP_H];
    const path = findPath(blocked, from, to);
    assert.deepEqual(path.at(-1), to, `no destination for ${from} → ${to}`);
    for (const [x, z] of path) {
      assert.ok(Number.isFinite(x) && Number.isFinite(z));
      assert.ok(x >= 0 && x <= MAP_W && z >= 0 && z <= MAP_H, `point ${x},${z} off the map`);
    }
  }
});

test('trips do not leak state into each other', () => {
  // The frontier lives in module-level typed arrays, so a trip that forgets to
  // reset them would hand the next villager a path from the previous one.
  const first = findPath(new Set(), [20.5, 30.5], [40.5, 12.5]);
  for (let i = 0; i < 500; i++) findPath(new Set(), [8.5, 8.5], [70.5, 60.5]);
  const again = findPath(new Set(), [20.5, 30.5], [40.5, 12.5]);
  assert.deepEqual(again, first);
});
