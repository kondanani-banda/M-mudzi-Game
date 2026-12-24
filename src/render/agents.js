// Villagers with daily routines, livestock and road traffic.
import * as THREE from 'three';
import { BUILDINGS, MATERIAL_BUILDINGS, SURNAMES } from '../sim/data.js';
import { MAP_H, MAP_W, ROADS, T, terrainAt } from '../sim/map.js';
import { Kit, reseed, rnd } from './kit.js';

const FIRST = ['Chikondi', 'Thokozani', 'Mphatso', 'Tadala', 'Kondwani', 'Yamikani', 'Chimwemwe', 'Takondwa', 'Limbani', 'Alinafe', 'Dalitso', 'Temwa', 'Pemphero', 'Zikomo', 'Mayamiko', 'Lusayo'];
const LAST = SURNAMES;
const CLOTH = ['#c0392b', '#2e6fb5', '#e3a21f', '#2f8a4c', '#8e3f8a', '#d96a2b', '#1f8a8a', '#e8dfc8', '#31456e'];

// A full day lasts this many seconds at normal speed.
export const DAY_SECONDS = 48;

function person(seed, child) {
  reseed(seed * 17 + 3);
  const k = new Kit();
  const cloth = CLOTH[Math.floor(rnd() * CLOTH.length)];
  const woman = rnd() < 0.55;
  const skin = ['#5a3522', '#6b412a', '#4a2c1d'][seed % 3];
  if (woman) k.cyl(0, 0.04, 0, 0.075, 0.12, 0.27, cloth, 7);
  else for (const x of [-0.045, 0.045]) k.box(x, 0, 0, 0.06, 0.27, 0.07, '#3a3a48');
  k.cyl(0, 0.27, 0, 0.085, 0.07, 0.22, woman ? CLOTH[Math.floor(rnd() * CLOTH.length)] : cloth, 7);
  k.ball(0, 0.575, 0, 0.078, skin, 1, 1);
  if (woman) k.ball(0, 0.625, -0.01, 0.075, cloth, 0.6, 1);
  for (const x of [-0.105, 0.105]) k.box(x, 0.28, 0, 0.035, 0.2, 0.045, skin);
  const load = rnd();
  if (!child && load < 0.16) k.cyl(0, 0.66, 0, 0.09, 0.07, 0.14, '#e2b21c', 8);
  const mesh = k.mesh();
  mesh.scale.setScalar(child ? 0.9 : 1.3);
  return mesh;
}

function vehicle(kind) {
  reseed(kind.length * 101);
  const k = new Kit();
  const wheel = (x, z, r) => k.add(new THREE.TorusGeometry(r, r * 0.2, 5, 10), '#1d1d1d', x, r, z);
  const rider = (x, color) => {
    k.box(x, 0.3, 0, 0.13, 0.26, 0.14, color);
    k.ball(x + 0.03, 0.65, 0, 0.08, '#5a3522', 1, 1);
  };
  if (kind === 'bicycle' || kind === 'motorbike') {
    const moto = kind === 'motorbike';
    wheel(-0.23, 0, 0.14);
    wheel(0.23, 0, 0.14);
    k.rod([-0.23, 0.14, 0], [0, 0.3, 0], 0.025, moto ? '#b3261e' : '#222');
    k.rod([0.23, 0.14, 0], [0.12, 0.42, 0], 0.025, '#333');
    k.box(0, 0.22, 0, 0.3, moto ? 0.14 : 0.04, 0.09, moto ? '#b3261e' : '#333');
    rider(-0.02, moto ? '#2e6fb5' : '#2f8a4c');
    k.ball(-0.27, 0.42, 0, 0.14, '#ded3b4', 0.8, 1);
  } else if (kind === 'matola') {
    k.box(0, 0.17, 0, 1.3, 0.42, 0.62, '#e9e9e4');
    k.box(-0.08, 0.59, 0, 1.05, 0.22, 0.6, '#e9e9e4');
    k.box(-0.08, 0.6, 0, 0.92, 0.16, 0.63, '#31424f');
    k.box(0.45, 0.6, 0, 0.03, 0.16, 0.52, '#31424f');
    k.box(0, 0.3, 0, 1.32, 0.06, 0.63, '#2e6fb5');
    for (const x of [-0.4, 0.42]) for (const z of [-0.3, 0.3]) wheel(x, z, 0.14);
  } else if (kind === 'truck') {
    k.box(0.75, 0.22, 0, 0.55, 0.7, 0.68, '#b3261e');
    k.box(0.9, 0.62, 0, 0.27, 0.22, 0.69, '#31424f');
    k.box(-0.2, 0.22, 0, 1.3, 0.14, 0.7, '#555');
    for (let i = 0; i < 8; i++) k.box(-0.65 + (i % 4) * 0.3, 0.36 + Math.floor(i / 4) * 0.2, 0, 0.27, 0.19, 0.58, '#a98c4a');
    for (const x of [-0.65, -0.3, 0.75]) for (const z of [-0.33, 0.33]) wheel(x, z, 0.16);
  } else {
    for (const z of [-0.17, 0.17]) {
      k.box(0.55, 0.22, z, 0.48, 0.24, 0.2, z < 0 ? '#7a4a2c' : '#d8cbb4');
      k.box(0.84, 0.36, z, 0.16, 0.18, 0.14, '#5a3a26');
      for (const x of [0.38, 0.72]) k.box(x, 0, z, 0.06, 0.23, 0.06, '#5a3a26');
    }
    k.box(-0.3, 0.26, 0, 0.75, 0.08, 0.55, '#7a5533');
    for (const z of [-0.33, 0.33]) wheel(-0.3, z, 0.19);
    for (let i = 0; i < 5; i++) k.ball(-0.52 + (i % 3) * 0.22, 0.44 + (i > 2 ? 0.15 : 0), 0, 0.15, '#ded3b4', 0.8, 1);
    k.rod([0.05, 0.3, 0], [0.55, 0.35, 0], 0.025, '#6e4a2c');
  }
  return k.mesh();
}

function animal(kind, seed) {
  reseed(seed * 41);
  const k = new Kit();
  if (kind === 'cow') {
    const c = ['#8a5a32', '#e6dfd0', '#3b2b20'][seed % 3];
    k.box(0, 0.24, 0, 0.48, 0.26, 0.2, c);
    k.box(0.28, 0.32, 0, 0.15, 0.15, 0.13, c);
    for (const x of [-0.17, 0.17]) for (const z of [-0.07, 0.07]) k.box(x, 0, z, 0.036, 0.14, 0.036, c);
    k.rod([0.34, 0.37, -0.05], [0.4, 0.44, -0.1], 0.018, '#d8cdb4');
    k.rod([0.34, 0.37, 0.05], [0.4, 0.44, 0.1], 0.018, '#d8cdb4');
  } else if (kind === 'goat') {
    const c = ['#d8cbb4', '#4a3222', '#94704e'][seed % 3];
    k.box(0, 0.12, 0, 0.27, 0.14, 0.12, c);
    k.box(0.16, 0.22, 0, 0.1, 0.11, 0.08, c);
    for (const x of [-0.09, 0.09]) for (const z of [-0.04, 0.04]) k.box(x, 0, z, 0.028, 0.13, 0.028, c);
  } else {
    const c = ['#f1ead9', '#8a3b1e', '#2d2420'][seed % 3];
    k.ball(0, 0.09, 0, 0.065, c);
    k.ball(0.055, 0.15, 0, 0.035, c);
    k.box(0.095, 0.14, 0, 0.03, 0.015, 0.015, '#e0a020');
  }
  return k.mesh(false);
}

// A* over the tile grid; roads are preferred and buildings avoided.
function findPath(blocked, from, to, roads) {
  const clampX = (v) => Math.max(0, Math.min(MAP_W - 1, Math.floor(v)));
  const clampZ = (v) => Math.max(0, Math.min(MAP_H - 1, Math.floor(v)));
  const start = clampZ(from[1]) * MAP_W + clampX(from[0]);
  const goal = clampZ(to[1]) * MAP_W + clampX(to[0]);
  const gx = goal % MAP_W;
  const gz = (goal / MAP_W) | 0;
  const cost = new Float32Array(MAP_W * MAP_H).fill(Infinity);
  const prev = new Int32Array(MAP_W * MAP_H).fill(-1);
  const open = [[0, start]];
  cost[start] = 0;
  while (open.length) {
    let best = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[best][0]) best = i;
    const [, cur] = open[best];
    open[best] = open[open.length - 1];
    open.pop();
    if (cur === goal) break;
    const cx = cur % MAP_W;
    const cz = (cur / MAP_W) | 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const x = cx + dx;
      const z = cz + dz;
      if (x < 0 || z < 0 || x >= MAP_W || z >= MAP_H) continue;
      const n = z * MAP_W + x;
      const t = terrainAt(x, z);
      if (t === T.WATER) continue;
      let step = t === T.ROAD || t === T.BRIDGE || roads?.has(n) ? 0.6 : t === T.HILL ? 3 : 1;
      if (blocked.has(n) && n !== goal) step += 12;
      const next = cost[cur] + step * (dx && dz ? 1.414 : 1);
      if (next < cost[n]) {
        cost[n] = next;
        prev[n] = cur;
        open.push([next + Math.hypot(gx - x, gz - z) * 0.6, n]);
      }
    }
  }
  const path = [[to[0], to[1]]];
  for (let n = prev[goal]; n >= 0 && n !== start; n = prev[n]) path.unshift([(n % MAP_W) + 0.5, ((n / MAP_W) | 0) + 0.5]);
  return path;
}

export class Agents {
  constructor(world) {
    this.world = world;
    this.group = new THREE.Group();
    world.scene.add(this.group);
    this.villagers = [];
    this.traffic = [];
    this.animals = [];
    this.clock = DAY_SECONDS * 0.3;
    this.key = '';
  }

  get hour() {
    return ((this.clock / DAY_SECONDS) * 24) % 24;
  }

  reset() {
    this.group.clear();
    this.villagers = [];
    this.traffic = [];
    this.animals = [];
    this.key = '';
  }

  // A spot just outside a building's front, or inside it for open areas.
  spot(b) {
    const d = (BUILDINGS[b.type] || MATERIAL_BUILDINGS[b.type]);
    const open = ['field', 'stalls', 'woodlot', 'kraal', 'market'].includes(b.type);
    if (open) return [b.x + 0.6 + rnd() * (d.w - 1.2), b.z + 0.6 + rnd() * (d.h - 1.2)];
    return [b.x + 0.3 + rnd() * (d.w - 0.6), b.z + d.h + 0.1 + rnd() * 0.6];
  }

  sync(state) {
    this.roads = new Set([...(state.roads || []), ...(state.bridges || [])].map(([x, z]) => z * MAP_W + x));
    const h = state.herd || { cattle: 10, goats: 24, chickens: 50 };
    const key = `${state.buildings.map((b) => `${b.id}:${b.type}${b.progress >= 1 ? '!' : ''}`).join()}|${state.transport}|${state.plough}|${Math.round(state.pop / 25)}|${Math.round(h.cattle / 3)}:${Math.round(h.goats / 6)}`;
    if (key === this.key) return;
    this.key = key;
    reseed((state.seed || 265) + 77);
    this.families = state.families || [];
    const ready = state.buildings.filter((b) => b.progress >= 1);
    const of = (...types) => ready.filter((b) => types.includes(b.type));
    this.places = {
      home: of('hut', 'brickhouse', 'townblock'),
      water: of('borehole', 'well', 'solarpump', 'kiosk'),
      field: of('field', 'kraal', 'woodlot'),
      market: of('stalls', 'market', 'golosale', 'tailor', 'bikeshop', 'chigayo', 'depot'),
      school: of('school', 'brickschool', 'secondary'),
    };
    this.blocked = new Set();
    for (const b of state.buildings) {
      if (['field', 'stalls', 'woodlot', 'market'].includes(b.type)) continue;
      const d = (BUILDINGS[b.type] || MATERIAL_BUILDINGS[b.type]);
      for (let z = b.z; z < b.z + d.h; z++) for (let x = b.x; x < b.x + d.w; x++) this.blocked.add(z * MAP_W + x);
    }

    const target = Math.min(130, Math.round(20 + state.pop / 16));
    while (this.villagers.length < target) this.spawn(this.villagers.length);
    while (this.villagers.length > target) this.group.remove(this.villagers.pop().mesh);

    const wanted = ['bicycle', 'bicycle'];
    if (state.transport >= 1) wanted.push('bicycle', 'bicycle');
    if (state.transport >= 2) wanted.push('motorbike', 'motorbike');
    if (state.transport >= 3) wanted.push('matola', 'matola');
    if (state.transport >= 4) wanted.push('truck', 'truck');
    if (state.plough >= 1 || state.tier >= 2) wanted.push('oxcart');
    for (const t of this.traffic) this.group.remove(t.mesh);
    this.traffic = wanted.map((kind, i) => {
      const mesh = vehicle(kind);
      this.group.add(mesh);
      const speed = { bicycle: 1.5, motorbike: 3, matola: 3.2, truck: 2.4, oxcart: 0.6 }[kind];
      return { mesh, road: i % 2, t: ((i * 0.37) % 1), dir: i % 3 ? 1 : -1, speed };
    });

    for (const a of this.animals) this.group.remove(a.mesh);
    this.animals = [];
    const yards = of('kraal', 'hut', 'crib');
    const total = Math.max(1, h.cattle + h.goats + h.chickens);
    const shown = Math.min(48, Math.round(total / 3));
    const cattleShare = Math.round(shown * h.cattle / total);
    const goatShare = Math.round(shown * h.goats / total);
    for (let i = 0; i < shown && yards.length; i++) {
      const home = yards[i % yards.length];
      const kind = i < cattleShare ? 'cow' : i < cattleShare + goatShare ? 'goat' : 'chicken';
      const mesh = animal(kind, i);
      const [x, z] = this.spot(home);
      mesh.position.set(x, 0, z);
      this.group.add(mesh);
      this.animals.push({ mesh, home: [x, z], to: [x, z], wait: rnd() * 3 });
    }
  }

  spawn(i) {
    const child = i % 4 === 3;
    const mesh = person(i + 1, child);
    const homes = this.places.home;
    const home = homes.length ? homes[i % homes.length] : null;
    const pos = home ? this.spot(home) : [28, 28];
    mesh.position.set(pos[0], 0, pos[1]);
    mesh.userData.villager = i;
    this.group.add(mesh);
    const family = this.families[i % Math.max(1, this.families.length)] || null;
    this.villagers.push({
      mesh, child, home, pos, path: [], wait: rnd() * 3, step: 0,
      name: `${FIRST[(i * 7) % FIRST.length]} ${family?.surname || LAST[(i * 5) % LAST.length]}`,
      family,
      age: child ? 6 + (i % 9) : 18 + ((i * 13) % 45),
      activity: 'At home', speed: 1.1 + rnd() * 0.5,
    });
  }

  // Daily schedule: water at dawn, fields or school, market, then home.
  plan(v, i) {
    const h = this.hour;
    const marketDay = Math.floor(this.clock / DAY_SECONDS) % 4 === 0;
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    let kind = 'home';
    let activity = 'Resting at home';
    if (h >= 5 && h < 8) {
      if (i % 2 === 0) [kind, activity] = ['water', 'Fetching water'];
      else activity = 'Preparing breakfast';
    } else if (h >= 8 && h < 14) {
      if (v.child) [kind, activity] = ['school', 'Learning and playing at school'];
      else if (i % 3 === 0 || (marketDay && i % 2 === 0)) [kind, activity] = ['market', marketDay ? 'At the weekly market' : 'Trading at the market'];
      else if (i % 7 === 0) [kind, activity] = ['water', 'Fetching water'];
      else [kind, activity] = ['field', 'Tending the fields'];
    } else if (h >= 14 && h < 18.5) {
      if (v.child) [kind, activity] = ['school', 'Playing football'];
      else if (i % 2 || marketDay) [kind, activity] = ['market', marketDay ? 'Visiting the weekly market' : 'Shopping and visiting'];
      else [kind, activity] = ['water', 'Fetching water'];
    }
    let place = kind === 'home' ? v.home : pick(this.places[kind] || []);
    if (!place) [place, activity] = [v.home, kind === 'school' ? 'At home (no school yet)' : 'Helping at home'];
    v.activity = activity;
    const to = place ? this.spot(place) : [24 + rnd() * 12, 24 + rnd() * 10];
    v.path = findPath(this.blocked, v.pos, to, this.roads);
  }

  pick(raycaster) {
    const hit = raycaster.intersectObjects(this.villagers.map((v) => v.mesh), false)[0];
    return hit ? this.villagers[hit.object.userData.villager] : null;
  }

  update(dt, speedFactor, mud) {
    this.clock += dt * speedFactor;
    const move = dt * speedFactor;
    let planned = 0;
    this.villagers.forEach((v, i) => {
      const night = this.hour >= 21 || this.hour < 5;
      v.mesh.visible = !(night && !v.path.length);
      if (!v.path.length) {
        v.wait -= move;
        if (v.wait <= 0 && planned < 2) {
          planned += 1;
          this.plan(v, i);
          v.wait = 2 + rnd() * 6;
        } else if (v.child && /football|school/.test(v.activity)) {
          v.path = [[v.pos[0] + (rnd() - 0.5) * 1.6, v.pos[1] + rnd() * 0.8 - 0.3]];
        }
        return;
      }
      const [tx, tz] = v.path[0];
      const dx = tx - v.pos[0];
      const dz = tz - v.pos[1];
      const d = Math.hypot(dx, dz);
      const step = v.speed * mud * move;
      if (d <= step) {
        v.pos = v.path.shift();
      } else {
        v.pos = [v.pos[0] + (dx / d) * step, v.pos[1] + (dz / d) * step];
        v.mesh.rotation.y = Math.atan2(dx, dz);
      }
      v.step += step * 9;
      v.mesh.position.set(v.pos[0], Math.abs(Math.sin(v.step)) * 0.04, v.pos[1]);
    });

    for (const t of this.traffic) {
      const line = ROADS[t.road];
      const lengths = line.slice(1).map((p, i) => Math.hypot(p[0] - line[i][0], p[1] - line[i][1]));
      const total = lengths.reduce((a, b) => a + b, 0);
      t.t = (t.t + (t.dir * t.speed * mud * move) / total + 1) % 1;
      let left = t.t * total;
      let s = 0;
      while (left > lengths[s]) left -= lengths[s++];
      const [ax, az] = line[s];
      const [bx, bz] = line[s + 1];
      const f = left / lengths[s];
      const nx = -(bz - az) / lengths[s];
      const nz = (bx - ax) / lengths[s];
      t.mesh.position.set(ax + (bx - ax) * f + nx * 0.4 * t.dir, 0, az + (bz - az) * f + nz * 0.4 * t.dir);
      t.mesh.rotation.y = Math.atan2(-(bz - az) * t.dir, (bx - ax) * t.dir);
    }

    for (const a of this.animals) {
      a.wait -= move;
      if (a.wait <= 0) {
        a.wait = 1 + rnd() * 5;
        a.to = [a.home[0] + (rnd() - 0.5) * 2, a.home[1] + rnd() - 0.3];
      }
      const dx = a.to[0] - a.mesh.position.x;
      const dz = a.to[1] - a.mesh.position.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.05) {
        const step = Math.min(d, 0.5 * move);
        a.mesh.position.x += (dx / d) * step;
        a.mesh.position.z += (dz / d) * step;
        a.mesh.rotation.y = Math.atan2(-dz, dx);
      }
    }
  }
}
