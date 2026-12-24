import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/game.js';
import { T, distToPolyline, terrainAt, ROADS, RIVER } from '../src/sim/map.js';

const adjacentToRoad = () => {
  for (let z = 0; z < sim.MAP_H; z++) for (let x = 0; x < sim.MAP_W; x++) {
    if (terrainAt(x, z) !== T.GRASS) continue;
    const near = ROADS.some((r) => distToPolyline(x + 0.5, z + 0.5, r) < 1.8);
    if (near) return [x, z];
  }
  return null;
};

test('feeder roads must connect to the network and block buildings', () => {
  const s = sim.createGame('village');
  s.money = 1e8;
  const tile = adjacentToRoad();
  assert.ok(tile, 'found a grass tile next to the main road');
  assert.equal(sim.buildRoad(s, 'road', ...tile).ok, true);
  assert.equal(s.roads.length, 1);
  assert.equal(sim.canPlace(s, 'latrine', ...tile).ok, false, 'cannot build on a road');
  const far = [48, 40];
  assert.equal(sim.canBuildRoad(s, 'road', ...far).ok, false, 'isolated road rejected');
  assert.equal(sim.buildRoad(s, 'road', ...tile).ok, false, 'no duplicate tile');
});

test('bridges span river tiles between two banks', () => {
  const s = sim.createGame('village');
  s.money = 1e8;
  // Find a water tile with land or bridge access on opposite sides once linked.
  let found = null;
  for (let z = 0; z < sim.MAP_H; z++) for (let x = 0; x < sim.MAP_W; x++) {
    if (terrainAt(x, z) !== T.WATER) continue;
    const land = (i, j) => i >= 0 && j >= 0 && i < sim.MAP_W && j < sim.MAP_H && terrainAt(i, j) !== T.WATER;
    if ((land(x - 1, z) && land(x + 1, z)) || (land(x, z - 1) && land(x, z + 1))) { found = [x, z]; break; }
  }
  assert.ok(found, 'found a narrow river crossing');
  assert.equal(sim.canBuildRoad(s, 'road', ...found).ok, false);
  assert.equal(sim.buildRoad(s, 'bridge', ...found).ok, true);
  assert.equal(s.bridges.length, 1);
  assert.equal(sim.roadAt(s, ...found), T.BRIDGE);
});

test('feeder roads improve sale prices and survive save migration', () => {
  const s = sim.createGame('village');
  const before = sim.salePrice(s, 'groundnuts');
  s.money = 1e8;
  const tile = adjacentToRoad();
  assert.ok(sim.buildRoad(s, 'road', ...tile).ok);
  assert.ok(sim.salePrice(s, 'groundnuts') > before);
  const migrated = sim.migrate(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(migrated.roads, s.roads);
  assert.deepEqual(migrated.bridges, s.bridges);
});

test('removing a road refunds half its cost and updates terrain', () => {
  const s = sim.createGame('village');
  s.money = 1e8;
  const tile = adjacentToRoad();
  const before = s.money;
  assert.ok(sim.buildRoad(s, 'road', ...tile).ok);
  assert.equal(s.money, before - 45000);
  const res = sim.removeRoad(s, ...tile);
  assert.ok(res.ok);
  assert.equal(res.refund, 22500);
  assert.equal(s.roads.length, 0);
  assert.equal(sim.removeRoad(s, ...tile).ok, false);
});
