// Rendering: buildings are batched per chunk and the crowd is instanced, so a
// big town keeps a small, bounded number of draw calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BuildingBatch } from '../src/render/batch.js';
import { Agents } from '../src/render/agents.js';
import { treeGeometry } from '../src/render/scene.js';
import { cropMesh } from '../src/render/models.js';
import { MAP_H, MAP_W } from '../src/sim/map.js';
import { MATERIAL } from '../src/render/kit.js';
import { BUILDINGS } from '../src/sim/data.js';
import { createGame } from '../src/sim/game.js';

const boxGeometry = (size = 1) => {
  const g = new THREE.BoxGeometry(size, size, size).toNonIndexed();
  const count = g.attributes.position.count;
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(0.6), 3));
  return g;
};

// A stand-in for createModel(): one merged bulk mesh, plus an optional sign.
const fakeModel = (id, { sign = null } = {}) => {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(boxGeometry(), MATERIAL);
  mesh.castShadow = true;
  group.add(mesh);
  if (sign) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 0.34), sign);
    plane.position.set(0, 1.2, 0.6);
    group.add(plane);
  }
  group.userData.id = id;
  return group;
};

const building = (id, x, z, extra = {}) => ({
  id, type: 'hut', x, z, progress: 1, broken: false, ...extra,
});

test('buildings collapse into one mesh per chunk', () => {
  const scene = new THREE.Scene();
  const batch = new BuildingBatch(scene, 14, 11);
  const state = [];
  for (let i = 0; i < 200; i++) {
    const b = building(i + 1, (i % 14) * 3.6, Math.floor(i / 14) * 3.4);
    state.push(b);
    batch.set(b.id, 'key', b, fakeModel(b.id), b.x + 1, b.z + 1);
  }
  batch.flush();
  const stats = batch.stats();
  assert.equal(stats.buildings, 200);
  // one mesh per occupied 14x11 chunk, i.e. an order of magnitude fewer than
  // the 200 buildings, and never more than the chunk grid holds
  assert.ok(stats.meshes <= 25, `expected one mesh per chunk, got ${stats.meshes}`);
  assert.ok(stats.meshes <= state.length / 8, 'chunks must merge several buildings each');
  assert.ok(stats.vertices > 0);
  // one merged mesh per occupied chunk, nothing else in the scene
  assert.equal(scene.children.length, stats.meshes);
});

test('a ray still finds the right building inside a merged chunk', () => {
  const scene = new THREE.Scene();
  const batch = new BuildingBatch(scene, 14, 11);
  const state = [];
  for (let i = 0; i < 40; i++) {
    const b = building(i + 1, (i % 5) * 10, Math.floor(i / 5) * 9);
    state.push(b);
    batch.set(b.id, 'key', b, fakeModel(b.id), b.x + 1, b.z + 1);
  }
  batch.flush();
  for (const b of state) {
    const ray = new THREE.Raycaster(new THREE.Vector3(b.x + 1, 40, b.z + 1), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObjects(batch.targets(), true)[0];
    assert.ok(hit, `no hit for building ${b.id}`);
    assert.equal(batch.resolve(hit), b.id);
  }
});

test('demolishing one building leaves the rest pickable', () => {
  const scene = new THREE.Scene();
  const batch = new BuildingBatch(scene, 14, 11);
  const state = [];
  for (let i = 0; i < 20; i++) {
    const b = building(i + 1, (i % 4) * 11, Math.floor(i / 4) * 10);
    state.push(b);
    batch.set(b.id, 'key', b, fakeModel(b.id), b.x + 1, b.z + 1);
  }
  batch.flush();
  const gone = state.splice(7, 1)[0];
  batch.remove(gone.id);
  batch.flush();
  assert.equal(batch.stats().buildings, 19);
  for (const b of state) {
    const ray = new THREE.Raycaster(new THREE.Vector3(b.x + 1, 40, b.z + 1), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObjects(batch.targets(), true)[0];
    assert.equal(hit ? batch.resolve(hit) : null, b.id, `building ${b.id} lost its pick target`);
  }
  assert.equal(scene.children.length, batch.stats().meshes);
});

test('signs are instanced per wording, not per building', () => {
  const scene = new THREE.Scene();
  const batch = new BuildingBatch(scene, 14, 11);
  const shopSign = new THREE.MeshBasicMaterial({ color: '#efe6d0' });
  const other = new THREE.MeshBasicMaterial({ color: '#22406b' });
  for (let i = 0; i < 30; i++) {
    const b = building(i + 1, (i % 6) * 8, Math.floor(i / 6) * 8);
    batch.set(b.id, 'key', b, fakeModel(b.id, { sign: i % 2 ? shopSign : other }), b.x + 1, b.z + 1);
  }
  batch.flush();
  const stats = batch.stats();
  assert.equal(stats.signs, 2, 'one instanced mesh per sign material');
  assert.equal(scene.children.length, stats.meshes + stats.signs);
  // the sign instance still points back at its own building
  const mesh = batch.signs.meshes()[0];
  const pool = batch.signs.byMesh.get(mesh);
  assert.equal(batch.resolve({ object: mesh, instanceId: 0 }), pool.members[0].id);
  // and removing a building shrinks its sign pool
  const before = pool.members.length;
  batch.remove(pool.members[0].id);
  assert.equal(batch.signs.byMesh.get(mesh).members.length, before - 1);
});

test('the crowd costs a fixed number of meshes however many people live there', () => {
  const scene = new THREE.Scene();
  const agents = new Agents({ scene });
  const state = createGame('village');
  state.pop = 2600;
  for (let i = 0; i < 40; i++) {
    state.buildings.push(building(100 + i, (i % 8) * 6, Math.floor(i / 8) * 8, { type: i % 4 ? 'hut' : 'crib' }));
  }
  agents.sync(state);
  assert.equal(agents.villagers.length, 130);
  assert.ok(agents.group.children.length <= 40, `expected instanced crowd, got ${agents.group.children.length} meshes`);
  const drawsOf = (n) => {
    agents.villagers.forEach((v) => assert.ok(v.slot < n, 'villager slots must be dense'));
  };
  drawsOf(130);
  for (let i = 0; i < 60; i++) agents.update(1 / 60, 1, 1);
  const v = agents.villagers[12];
  const ray = new THREE.Raycaster(new THREE.Vector3(v.pos[0], 20, v.pos[1]), new THREE.Vector3(0, -1, 0));
  assert.equal(agents.pick(ray), v);
});

test('placing a building does not rebuild traffic or livestock', () => {
  const scene = new THREE.Scene();
  const agents = new Agents({ scene });
  const state = createGame('village');
  state.pop = 900;
  for (let i = 0; i < 20; i++) {
    state.buildings.push(building(100 + i, (i % 5) * 9, Math.floor(i / 5) * 9, { type: i % 3 ? 'hut' : 'kraal' }));
  }
  agents.sync(state);
  const animals = agents.animals.slice();
  const traffic = agents.traffic.slice();
  const animalGoal = agents.animals.map((a) => a.home.join());
  const villagers = agents.villagers.slice();

  state.buildings.push(building(999, 40, 34));
  agents.sync(state);

  assert.equal(agents.animals.length, animals.length);
  assert.ok(agents.animals.every((a, i) => a === animals[i]), 'animals should keep their identity');
  assert.deepEqual(agents.animals.map((a) => a.home.join()), animalGoal, 'animals should stay in their yards');
  assert.ok(agents.traffic.every((t, i) => t === traffic[i]), 'traffic should not respawn');
  assert.ok(agents.villagers.every((v, i) => v === villagers[i]), 'villagers should keep walking');
});

test('shrinking the population releases instance slots', () => {
  const scene = new THREE.Scene();
  const agents = new Agents({ scene });
  const state = createGame('village');
  state.pop = 1600;
  for (let i = 0; i < 10; i++) state.buildings.push(building(100 + i, i * 9, 10, { type: 'hut' }));
  agents.sync(state);
  const before = agents.villagers.length;
  state.pop = 200;
  agents.sync(state);
  assert.ok(agents.villagers.length < before);
  for (const set of agents.people.sets) {
    if (!set) continue;
    assert.equal(set.members.length, set.mesh.count, 'instanced count must match the members');
    set.members.forEach((v, i) => assert.equal(v.slot, i));
  }
});

test('every NPC receives job-specific traits, gear, habits, pace, and 3D role appearance', () => {
  const scene = new THREE.Scene();
  const agents = new Agents({ scene });
  const state = createGame('centre');
  state.buildings.push(
    building(901, 10, 10, { type: 'clinic' }),
    building(902, 14, 10, { type: 'police' }),
    building(903, 18, 10, { type: 'school' }),
    building(904, 22, 10, { type: 'kiln' }),
  );
  agents.sync(state);

  const nurse = agents.villagers.find((v) => v.job === 'Nurse');
  const cop = agents.villagers.find((v) => v.job === 'Police officer');
  const brick = agents.villagers.find((v) => v.job === 'Brick maker');
  const pupil = agents.villagers.find((v) => v.job === 'Pupil');

  assert.ok(nurse && cop && brick && pupil, 'expected Nurse, Police officer, Brick maker, and Pupil roles');
  assert.notEqual(nurse.variant, cop.variant);
  assert.notEqual(cop.variant, brick.variant);
  assert.notEqual(brick.variant, pupil.variant);
  assert.ok(cop.speedMult > brick.speedMult, 'police officer walks faster than heavy-lifting brick maker');
  assert.equal(nurse.shift, 'evening');
  assert.equal(pupil.shift, 'school');
  assert.ok(nurse.traits.length >= 2 && nurse.gear && nurse.habit && nurse.experience);
  assert.notEqual(nurse.gear, cop.gear);
});

test('a fresh game starts with no buildings drawn', () => {
  const scene = new THREE.Scene();
  const batch = new BuildingBatch(scene, 14, 11);
  batch.clear();
  assert.equal(scene.children.length, 0);
  assert.deepEqual(batch.stats(), { meshes: 0, vertices: 0, signs: 0, buildings: 0 });
});

test('a full map still draws in a few dozen calls', () => {
  // 2x2 buildings tiled over every tile of the map: the worst case for the
  // building path, and the case the phone build has to survive.
  const scene = new THREE.Scene();
  const batch = new BuildingBatch(scene, 14, 11);
  let n = 0;
  for (let z = 0; z + 2 <= MAP_H; z += 2) {
    for (let x = 0; x + 2 <= MAP_W; x += 2) {
      const b = building(++n, x, z);
      batch.set(b.id, 'k', b, fakeModel(b.id), b.x + 1, b.z + 1);
    }
  }
  batch.flush();
  const stats = batch.stats();
  assert.ok(stats.buildings > 600, `expected a dense map, got ${stats.buildings} buildings`);
  assert.ok(stats.meshes <= 16, `one mesh per chunk, got ${stats.meshes}`);
  assert.equal(scene.children.length, stats.meshes);
  // and every one of them is still individually pickable
  for (const id of [1, 77, 300, stats.buildings]) {
    const b = { id, x: ((id - 1) % (MAP_W / 2)) * 2, z: Math.floor((id - 1) / (MAP_W / 2)) * 2 };
    const ray = new THREE.Raycaster(new THREE.Vector3(b.x + 1, 40, b.z + 1), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObjects(batch.targets(), true)[0];
    assert.equal(hit ? batch.resolve(hit) : null, id);
  }
});

test('cheap tiers use cheap trees', () => {
  const detail = (round) => {
    const g = treeGeometry('miombo', 52, round);
    return (g.index ? g.index.count : g.attributes.position.count) / 3;
  };
  assert.ok(detail(0) * 2 <= detail(1), 'a faceted canopy must be at least half the cost');
  assert.ok(detail(0) <= 100, `canopy should be under 100 triangles, was ${detail(0)}`);
});

test('field density thins the plants', () => {
  const material = new THREE.MeshBasicMaterial();
  const full = cropMesh('maize', BUILDINGS.field, material, 1);
  const thin = cropMesh('maize', BUILDINGS.field, material, 0.5);
  assert.ok(full.count > thin.count, 'a lower density must plant fewer stalks');
  assert.ok(thin.count >= full.count * 0.4, 'but not by dropping to nothing');
  assert.equal(thin.userData.spots.length, thin.count);
  for (const m of [full, thin]) { m.geometry.dispose(); m.dispose(); }
});

test('a big load is merged a few chunks at a time', () => {
  // A saved village is assembled over several frames instead of one long hang,
  // so the merge has to be resumable.
  const scene = new THREE.Scene();
  const batch = new BuildingBatch(scene, 14, 11);
  for (let i = 1; i <= 120; i++) {
    const b = building(i, (i % 8) * 2, Math.floor(i / 8) * 2);
    batch.set(b.id, 'k', b, fakeModel(b.id), b.x + 1, b.z + 1);
  }
  assert.ok(batch.dirty.size > 4, 'the fixture should touch many chunks');
  const before = batch.dirty.size;
  assert.equal(batch.flush(2), true, 'two chunks at a time must report leftovers');
  assert.equal(batch.dirty.size, before - 2);
  while (batch.flush(2));
  assert.equal(batch.dirty.size, 0);
  assert.equal(scene.children.length, batch.chunks.size);
});

test('agents toggle shadows cleanly and skip paused GPU matrix uploads', () => {
  const scene = new THREE.Scene();
  const agents = new Agents({ scene });
  const state = createGame('village');
  state.pop = 600;
  for (let i = 0; i < 6; i++) {
    state.buildings.push(building(200 + i, i * 6, 12, { type: i % 2 ? 'hut' : 'kraal' }));
  }
  agents.sync(state);

  agents.setShadows(false);
  for (const mesh of agents.people.meshes()) assert.equal(mesh.castShadow, false);
  for (const mesh of agents.wild.meshes()) assert.equal(mesh.castShadow, false);

  agents.setShadows(true);
  for (const mesh of agents.people.meshes()) assert.equal(mesh.castShadow, true);
  for (const mesh of agents.wild.meshes()) assert.equal(mesh.castShadow, true);

  agents.update(1 / 60, 0, 1); // flushes initial dirty pose
  const before = agents.people.meshes().map((m) => m.instanceMatrix.version);
  for (let i = 0; i < 10; i++) agents.update(1 / 60, 0, 1);
  const after = agents.people.meshes().map((m) => m.instanceMatrix.version);
  assert.deepEqual(after, before, 'paused agent updates must not re-upload unchanged instance matrices');
});

test('moving a building inside the same chunk relocates its merged mesh', () => {
  const scene = new THREE.Scene();
  const batch = new BuildingBatch(scene, 14, 11);
  const b = building(42, 2, 2);
  batch.set(b.id, 'hut:0', b, fakeModel(b.id), b.x + 1, b.z + 1);
  batch.flush();

  const oldRay = new THREE.Raycaster(new THREE.Vector3(3, 40, 3), new THREE.Vector3(0, -1, 0));
  assert.equal(batch.resolve(oldRay.intersectObjects(batch.targets(), true)[0]), 42);

  // Move inside the exact same 14x11 chunk with the same model key.
  b.x = 8;
  b.z = 6;
  assert.equal(batch.has(b.id, 'hut:0', b), false, 'batch.has must notice coordinate changes within the same chunk');
  batch.set(b.id, 'hut:0', b, fakeModel(b.id), b.x + 1, b.z + 1);
  batch.flush();

  const missOld = oldRay.intersectObjects(batch.targets(), true)[0];
  assert.equal(missOld, undefined, 'old tile must no longer hit moved building mesh');
  const newRay = new THREE.Raycaster(new THREE.Vector3(9, 40, 7), new THREE.Vector3(0, -1, 0));
  assert.equal(batch.resolve(newRay.intersectObjects(batch.targets(), true)[0]), 42);
});
