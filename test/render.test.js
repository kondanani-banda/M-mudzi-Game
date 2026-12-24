// Rendering: buildings are batched per chunk and the crowd is instanced, so a
// big town keeps a small, bounded number of draw calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BuildingBatch } from '../src/render/batch.js';
import { Agents } from '../src/render/agents.js';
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

test('a fresh game starts with no buildings drawn', () => {
  const scene = new THREE.Scene();
  const batch = new BuildingBatch(scene, 14, 11);
  batch.clear();
  assert.equal(scene.children.length, 0);
  assert.deepEqual(batch.stats(), { meshes: 0, vertices: 0, signs: 0, buildings: 0 });
});
