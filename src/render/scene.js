// The 3D world: terrain, river, vegetation, buildings, weather and camera.
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { BUILDINGS, MATERIAL_BUILDINGS, COVERAGE, ROAD_DEFS, SERVICE_GROUPS, isRainy } from '../sim/data.js';
import {
  HILL, MAP_H, MAP_W, RIVER, RIVER_HALF_WIDTH, ROADS, ROAD_HALF_WIDTH, T, distToPolyline, terrainAt,
} from '../sim/map.js';
import { Kit, MATERIAL, reseed, rnd } from './kit.js';
import { createModel, cropMesh, disposeModel } from './models.js';

const smooth = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function hash(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function noise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smooth(0, 1, x - ix);
  const fz = smooth(0, 1, z - iz);
  const a = hash(ix, iz) + (hash(ix + 1, iz) - hash(ix, iz)) * fx;
  const b = hash(ix, iz + 1) + (hash(ix + 1, iz + 1) - hash(ix, iz + 1)) * fx;
  return a + (b - a) * fz;
}

const riverDist = (x, z) => distToPolyline(x, z, RIVER);
const roadDist = (x, z) => Math.min(...ROADS.map((r) => distToPolyline(x, z, r)));

export function heightAt(x, z) {
  let h = 0;
  const hill = Math.hypot(x - HILL.x, z - HILL.z);
  h += 5.5 * smooth(HILL.r + 1, 0, hill) * (0.75 + 0.5 * noise(x * 0.35, z * 0.35));
  const outside = Math.max(0, -x, x - MAP_W, -z, z - MAP_H);
  h += smooth(1, 22, outside) * noise(x * 0.09, z * 0.09) * 3.2;
  const rd = riverDist(x, z);
  h = h * smooth(2, 7, rd) - 0.75 * smooth(RIVER_HALF_WIDTH + 0.7, RIVER_HALF_WIDTH - 0.6, rd);
  return h;
}

function grainTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f6f6f6';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const v = Math.floor(195 + Math.random() * 60);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2.5, 1 + Math.random() * 2.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(30, 25);
  return t;
}

function treeGeometry(kind, seed) {
  reseed(seed);
  const k = new Kit();
  if (kind === 'baobab') {
    k.cyl(0, 0, 0, 0.34, 0.62, 2.3, '#9a7d68', 9);
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      const end = [Math.cos(a) * 1.15, 2.75 + rnd() * 0.6, Math.sin(a) * 1.15];
      k.rod([0, 2.1, 0], end, 0.15, '#8f735f');
      k.ball(end[0], end[1] + 0.1, end[2], 0.5, '#66803a', 0.55);
    }
    k.ball(0, 3.2, 0, 0.6, '#6f8a3f', 0.6);
  } else if (kind === 'acacia') {
    k.rod([0, 0, 0], [0.15, 1.2, 0], 0.13, '#6b4a30');
    for (const [x, y, z] of [[0.8, 1.9, 0.2], [-0.6, 1.8, -0.4], [0.05, 2.15, 0.35]]) {
      k.rod([0.15, 1.1, 0], [x, y, z], 0.06, '#6b4a30');
      k.ball(x, y + 0.1, z, 0.8, '#5d7b2e', 0.32, 1);
      k.ball(x + 0.25, y + 0.2, z + 0.1, 0.55, '#728f36', 0.34, 1);
    }
  } else if (kind === 'miombo') {
    k.cyl(0, 0, 0, 0.07, 0.12, 0.8, '#5e432d', 6);
    k.ball(0, 1.15, 0, 0.62, '#4f7330', 0.85, 1);
    k.ball(0.35, 0.95, 0.15, 0.4, '#5d8236', 0.9, 1);
    k.ball(-0.3, 1.35, -0.1, 0.4, '#648a3a', 0.85, 1);
  } else if (kind === 'palm') {
    k.rod([0, 0, 0], [0.2, 2.3, 0], 0.11, '#8a7254');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      k.add(new THREE.BoxGeometry(1.15, 0.02, 0.24), '#4d7d2f', 0.2 + Math.cos(a) * 0.5, 2.25, Math.sin(a) * 0.5, 0, -a, -0.35);
    }
  } else if (kind === 'tuft') {
    for (let i = 0; i < 6; i++) {
      k.add(new THREE.ConeGeometry(0.035, 0.26 + rnd() * 0.15, 3), '#ffffff', (rnd() - 0.5) * 0.3, 0.13, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.7, 0, (rnd() - 0.5) * 0.7);
    }
  } else {
    k.ball(0, 0.1, 0, 0.3, '#8c7565', 0.7);
    k.ball(0.25, 0.05, 0.1, 0.18, '#9d8272', 0.8);
  }
  return k.geometry();
}

export class World {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#bcd6e6');
    this.scene.fog = new THREE.Fog('#c3d6dc', 60, 165);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.5, 500);
    this.controls = new MapControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, {
      enableDamping: true, minDistance: 8, maxDistance: 85, minPolarAngle: 0.25, maxPolarAngle: 1.17,
      screenSpacePanning: false, zoomToCursor: true,
    });
    this.resetCamera();

    this.hemi = new THREE.HemisphereLight('#e8f2ff', '#b98a62', 1.9);
    this.sun = new THREE.DirectionalLight('#ffe6bd', 2.5);
    this.sun.position.set(-4, 30, 40);
    this.sun.target.position.set(28, 0, 22);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -42, right: 42, top: 38, bottom: -38, near: 1, far: 110 });
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    // Warm pools of light around the settlement after dusk.
    this.nightLights = [[28, 2.4, 28], [38, 2.4, 19], [15, 2.4, 24]].map(([x, y, z]) => {
      const light = new THREE.PointLight('#ffb45a', 0, 18, 1.6);
      light.position.set(x, y, z);
      this.scene.add(light);
      return light;
    });

    this.buildings = new Map();
    this.raycaster = new THREE.Raycaster();
    this.smoke = [];
    this.wet = null;
    this.layoutKey = '';
    this.makeTerrain();
    this.makeRiver();
    this.makeMountains();
    this.makeVegetation();
    this.makeBridge();
    this.makeRain();
    this.makeGhost();
    this.makeSmoke();
    this.resize();
  }

  resetCamera() {
    const narrow = this.container.clientWidth < this.container.clientHeight;
    const dist = narrow ? 52 : 37;
    const pitch = 0.5;
    this.controls.target.set(29, 0, 27);
    this.camera.position.set(29 - dist * 0.08, dist * Math.sin(pitch), 27 + dist * Math.cos(pitch));
    this.controls.update();
  }

  focus(x, z) {
    const offset = this.camera.position.clone().sub(this.controls.target);
    this.controls.target.set(x, 0, z);
    this.camera.position.copy(this.controls.target).add(offset);
  }

  rotate(angle) {
    const offset = this.camera.position.clone().sub(this.controls.target);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
    this.camera.position.copy(this.controls.target).add(offset);
  }

  zoom(dir) {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const len = Math.max(this.controls.minDistance, Math.min(this.controls.maxDistance,
      offset.length() * (dir > 0 ? 0.82 : 1.22)));
    offset.setLength(len);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    // Lens shift: lift the horizon into view without tilting the camera.
    this.camera.setViewOffset(w, h, 0, -h * 0.15, w, h);
    this.camera.updateProjectionMatrix();
  }

  makeTerrain() {
    const x0 = -60;
    const z0 = -100;
    const w = 176;
    const d = 190;
    const geo = new THREE.PlaneGeometry(w, d, w * 2.5, d * 2.5);
    geo.rotateX(-Math.PI / 2);
    geo.translate(x0 + w / 2, 0, z0 + d / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
    geo.computeVertexNormals();
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));
    this.ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, map: grainTexture() }));
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);
  }

  paintTerrain(rainy, state) {
    const geo = this.ground.geometry;
    const roads = state?.roads || [];
    const bridges = state?.bridges || [];
    const onRoad = (x, z) => roads.some(([rx, rz]) => rx === x && rz === z);
    const onBridge = (x, z) => bridges.some(([bx, bz]) => bx === x && bz === z);
    const pos = geo.attributes.position;
    const col = geo.attributes.color;
    const c = new THREE.Color();
    const tone = (hex) => new THREE.Color(hex);
    const grassA = tone(rainy ? '#8ea84e' : '#b9aa5c');
    const grassB = tone(rainy ? '#b7b85e' : '#d6bb74');
    const earth = tone('#cf9060');
    const road = tone(rainy ? '#bc7248' : '#d08c5c');
    const rut = tone(rainy ? '#a65f3a' : '#e0a875');
    const bank = tone('#8d7450');
    const rock = tone('#a06a4c');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      c.copy(grassA).lerp(grassB, smooth(0.3, 0.7, noise(x * 0.22, z * 0.22)));
      // Bare red earth is concentrated around the trading centre.
      const village = smooth(19, 7, Math.hypot((x - 29) * 0.85, z - 27));
      const patch = smooth(0.45, 0.75, noise(x * 0.31 + 9, z * 0.31) * 0.65 + noise(x * 1.1, z * 1.1) * 0.35 + village * 0.3);
      c.lerp(earth, patch * (0.55 + village * 0.4));
      const rd = roadDist(x, z) + (noise(x * 2.3, z * 2.3) - 0.5) * 0.5;
      c.lerp(road, smooth(ROAD_HALF_WIDTH + 0.45, ROAD_HALF_WIDTH - 0.3, rd));
      c.lerp(rut, smooth(0.2, 0.05, Math.abs(rd - 0.42)) * 0.7);
      c.lerp(bank, smooth(RIVER_HALF_WIDTH + 1.3, RIVER_HALF_WIDTH, riverDist(x, z)));
      const hill = smooth(HILL.r, 2, Math.hypot(x - HILL.x, z - HILL.z));
      c.lerp(rock, hill * smooth(0.52, 0.72, noise(x * 0.8, z * 0.8)));
      const tx = Math.floor(x), tz = Math.floor(z);
      if (onRoad(tx, tz)) c.lerp(state.paved ? tone('#4a4a4a') : road, 0.9);
      if (onBridge(tx, tz)) c.lerp(tone('#8a6645'), 0.95);
      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  }

  makeRiver() {
    const curve = new THREE.CatmullRomCurve3(RIVER.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal', 0);
    const far = [[24, -55], [32, -24]].map(([x, z]) => new THREE.Vector3(x, 0, z));
    const pts = [...far, ...curve.getPoints(80), new THREE.Vector3(80, 0, 30), new THREE.Vector3(120, 0, 34)];
    const verts = [];
    const index = [];
    pts.forEach((p, i) => {
      const next = pts[Math.min(i + 1, pts.length - 1)];
      const prev = pts[Math.max(i - 1, 0)];
      const n = new THREE.Vector3(-(next.z - prev.z), 0, next.x - prev.x).normalize().multiplyScalar(RIVER_HALF_WIDTH + 0.15);
      verts.push(p.x + n.x, -0.22, p.z + n.z, p.x - n.x, -0.22, p.z - n.z);
      if (i) index.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    this.water = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ color: '#46808f', shininess: 110, specular: '#d8efff', side: THREE.DoubleSide, transparent: true, opacity: 0.93 }));
    this.scene.add(this.water);
  }

  makeMountains() {
    const peaks = [[-45, -75, 26, 17], [-8, -88, 22, 13], [20, -95, 30, 15], [52, -80, 20, 18], [80, -72, 28, 16], [112, -50, 30, 14], [-75, -35, 30, 18]];
    reseed(99);
    for (const [x, z, r, h] of peaks) {
      const geo = new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const n = 0.75 + noise(p.getX(i) * 3 + x, p.getZ(i) * 3 + z) * 0.5;
        p.setXYZ(i, p.getX(i) * r * n, p.getY(i) * h * 0.72 * n, p.getZ(i) * r * 0.6 * n);
      }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: z < -60 ? '#86a5b4' : '#789a9a', fog: false }));
      m.position.set(x, -0.5, z);
      this.scene.add(m);
    }
  }

  makeVegetation() {
    const spots = { baobab: [], acacia: [], miombo: [], palm: [], tuft: [], rock: [] };
    reseed(2024);
    const clear = (x, z, pad) => roadDist(x, z) > ROAD_HALF_WIDTH + pad && riverDist(x, z) > RIVER_HALF_WIDTH + pad * 0.7;
    const add = (kind, x, z, s) => spots[kind].push({ x, z, s, r: rnd() * Math.PI * 2, keep: rnd() });
    for (const [x, z, s] of [[18.5, 8, 1.25], [1, 20, 1.0], [-6, 36, 0.9], [57, 40, 1.1], [62, 6, 1]]) add('baobab', x, z, s);
    for (const [x, z] of [[24, 13], [23.4, 14.4], [51, 42], [44, 3], [49, 6]]) add('palm', x, z, 1);
    for (let i = 0; i < 1800; i++) {
      const x = -45 + rnd() * 145;
      const z = -50 + rnd() * 122;
      if (!clear(x, z, 1.2)) continue;
      const inside = x > 0 && x < MAP_W && z > 0 && z < MAP_H;
      const hill = Math.hypot(x - HILL.x, z - HILL.z) < HILL.r + 2;
      if (inside && !hill && rnd() > 0.1) continue;
      if (!inside && noise(x * 0.12, z * 0.12) < 0.45) continue;
      add(rnd() < 0.22 ? 'acacia' : 'miombo', x, z, 0.55 + rnd() * 0.65);
    }
    for (let i = 0; i < 5200; i++) {
      const x = -12 + rnd() * 80;
      const z = -12 + rnd() * 66;
      if (clear(x, z, 0.4)) add('tuft', x, z, 0.7 + rnd() * 0.7);
    }
    for (let i = 0; i < 90; i++) {
      const a = rnd() * 7;
      const d = rnd() * HILL.r;
      add('rock', HILL.x + Math.cos(a) * d, HILL.z + Math.sin(a) * d, 0.6 + rnd() * 1.8);
    }
    this.vegetation = Object.entries(spots).map(([kind, list], i) => {
      const material = kind === 'tuft' ? MATERIAL.clone() : MATERIAL;
      const mesh = new THREE.InstancedMesh(treeGeometry(kind, 50 + i), material, list.length);
      mesh.castShadow = kind !== 'tuft';
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      return { kind, list, mesh };
    });
  }

  // Hide plants under buildings; thin the woodland as forest cover falls.
  placeVegetation(state) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const covered = (x, z) => state.buildings.some((b) => {
      const d = BUILDINGS[b.type] || MATERIAL_BUILDINGS[b.type];
      return x > b.x - 0.7 && x < b.x + d.w + 0.7 && z > b.z - 0.7 && z < b.z + d.h + 0.7;
    });
    const cover = 0.25 + (state.forest / 100) * 0.85;
    for (const { kind, list, mesh } of this.vegetation) {
      list.forEach((t, i) => {
        const cut = (kind === 'miombo' && t.keep > cover) || covered(t.x, t.z);
        const s = cut ? 0 : t.s;
        q.setFromAxisAngle(up, t.r);
        m.compose(new THREE.Vector3(t.x, heightAt(t.x, t.z) - 0.04, t.z), q, new THREE.Vector3(s, s, s));
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  makeBridge() {
    const tiles = [];
    for (let z = 0; z < MAP_H; z++) for (let x = 0; x < MAP_W; x++) if (terrainAt(x, z) === T.BRIDGE) tiles.push([x + 0.5, z + 0.5]);
    const k = new Kit();
    for (const [x, z] of tiles) k.box(x, -0.06, z, 1.08, 0.12, 1.08, '#8a6645');
    const line = ROADS[1];
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, az] = line[i];
      const [bx, bz] = line[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const nx = (-(bz - az) / len) * 1.05;
      const nz = ((bx - ax) / len) * 1.05;
      for (let t = 0; t < len; t += 0.6) {
        const x = ax + ((bx - ax) * t) / len;
        const z = az + ((bz - az) * t) / len;
        if (riverDist(x, z) > RIVER_HALF_WIDTH + 0.5) continue;
        for (const s of [-1, 1]) {
          k.cyl(x + nx * s, -0.7, z + nz * s, 0.05, 0.06, 1.2, '#6e4a2c', 6);
          k.rod([x + nx * s, 0.42, z + nz * s], [x + nx * s + (bx - ax) / len * 0.6, 0.42, z + nz * s + (bz - az) / len * 0.6], 0.035, '#6e4a2c');
        }
      }
    }
    this.scene.add(k.mesh());
  }

  makeRain() {
    const n = 2600;
    const pos = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const x = -8 + Math.random() * 72;
      const y = Math.random() * 18;
      const z = -4 + Math.random() * 56;
      pos.set([x, y, z, x + 0.08, y + 0.6, z], i * 6);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#d6e8f5', transparent: true, opacity: 0.42 }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.scene.add(this.rain);
  }

  makeSmoke() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(c);
    for (let i = 0; i < 60; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: '#cfcac4', transparent: true, depthWrite: false }));
      s.visible = false;
      this.scene.add(s);
      this.smoke.push({ sprite: s, t: i / 60 });
    }
    this.chimneys = [];
  }

  makeGhost() {
    this.ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 0.35, 1), new THREE.MeshBasicMaterial({ color: '#52e06a', transparent: true, opacity: 0.45, depthWrite: false }));
    this.ghost.visible = false;
    const lines = [];
    for (let x = 0; x <= MAP_W; x++) lines.push(x, 0.05, 0, x, 0.05, MAP_H);
    for (let z = 0; z <= MAP_H; z++) lines.push(0, 0.05, z, MAP_W, 0.05, z);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    this.grid = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#fff2d0', transparent: true, opacity: 0.16, depthWrite: false }));
    this.grid.visible = false;
    this.select = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 0.02, 1)), new THREE.LineBasicMaterial({ color: '#ffd75a', depthTest: false }));
    this.select.visible = false;
    this.select.renderOrder = 5;
    this.coverRing = new THREE.Mesh(new THREE.RingGeometry(0.982, 1, 64),
      new THREE.MeshBasicMaterial({ color: '#4aa3e0', transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }));
    this.coverRing.rotation.x = -Math.PI / 2;
    this.coverRing.visible = false;
    this.ghostCover = false;
    this.pinGroup = new THREE.Group();
    this.pinKey = '';
    this.pinGeo = new THREE.ConeGeometry(0.42, 1.1, 6);
    this.pinMats = Object.fromEntries(Object.entries({
      repair: '#ff4a3a', build: '#52e06a', water: '#4aa3e0', food: '#f0c53a', farm: '#e0574a',
    }).map(([k, color]) => [k, new THREE.MeshBasicMaterial({ color })]));
    this.scene.add(this.ghost, this.grid, this.select, this.coverRing, this.pinGroup);
  }

  setCoverRing(type, cx, cz) {
    const group = Object.entries(SERVICE_GROUPS).find(([, list]) => list.includes(type))?.[0];
    const color = { water: '#4aa3e0', sanitation: '#b7d76a', health: '#e0574a',
      education: '#8fdc5a', security: '#f0c53a', commerce: '#e3a84a' }[group] || '#4aa3e0';
    this.coverRing.material.color.set(color);
    this.coverRing.position.set(cx, 0.09, cz);
    this.coverRing.scale.setScalar(COVERAGE[type]);
    this.coverRing.visible = true;
  }

  showGhost(type, x, z, ok) {
    this.grid.visible = Boolean(type);
    this.ghost.visible = Boolean(type) && x !== null;
    this.ghostCover = Boolean(type && x !== null && COVERAGE[type]);
    if (this.ghostCover) {
      const d = BUILDINGS[type] || MATERIAL_BUILDINGS[type];
      this.setCoverRing(type, x + d.w / 2, z + d.h / 2);
    } else this.coverRing.visible = false;
    if (!this.ghost.visible) return;
    const d = BUILDINGS[type] || MATERIAL_BUILDINGS[type] || ROAD_DEFS[type];
    this.ghost.scale.set(d.w, 1, d.h);
    this.ghost.position.set(x + d.w / 2, 0.2, z + d.h / 2);
    this.ghost.material.color.set(ok ? '#52e06a' : '#ff4a3a');
  }

  showSelection(b) {
    this.select.visible = Boolean(b);
    if (b && COVERAGE[b.type]) {
      const d = BUILDINGS[b.type] || MATERIAL_BUILDINGS[b.type];
      this.setCoverRing(b.type, b.x + d.w / 2, b.z + d.h / 2);
    } else if (!this.ghostCover) this.coverRing.visible = false;
    if (!b) return;
    const d = BUILDINGS[b.type] || MATERIAL_BUILDINGS[b.type];
    this.select.scale.set(d.w, 1, d.h);
    this.select.position.set(b.x + d.w / 2, 0.12, b.z + d.h / 2);
  }

  // Brings meshes in line with the simulation state.
  sync(state) {
    const rainy = isRainy(state.month);
    const roadKey = `${state.roads.length}|${state.bridges.length}`;
    if (rainy !== this.wet || roadKey !== this.roadKey) {
      this.wet = rainy;
      this.roadKey = roadKey;
      this.paintTerrain(rainy, state);
      this.syncBridges(state);
      const tuft = this.vegetation.find((v) => v.kind === 'tuft').mesh;
      tuft.material.color.set(rainy ? '#8fae45' : '#c9ab5c');
    }
    const pinKey = (state.pins || []).map((p) => `${p.x},${p.z},${p.kind}`).join(';');
    if (pinKey !== this.pinKey) {
      this.pinKey = pinKey;
      this.pinGroup.clear();
      for (const p of state.pins || []) {
        const cone = new THREE.Mesh(this.pinGeo, this.pinMats[p.kind] || this.pinMats.repair);
        cone.position.set(p.x, heightAt(p.x, p.z) + 1.0, p.z);
        this.pinGroup.add(cone);
      }
    }
    const seen = new Set();
    this.chimneys = [];
    for (const b of state.buildings) {
      seen.add(b.id);
      const def = BUILDINGS[b.type] || MATERIAL_BUILDINGS[b.type];
      const key = `${b.type}:${b.broken}:${b.progress >= 1 ? 1 : Math.floor(b.progress * 4) / 8}`;
      let entry = this.buildings.get(b.id);
      if (!entry || entry.key !== key) {
        if (entry) this.remove(entry);
        const group = createModel(b);
        group.position.set(b.x + def.w / 2, 0, b.z + def.h / 2);
        this.scene.add(group);
        entry = { group, key };
        this.buildings.set(b.id, entry);
      }
      if (b.type === 'field') this.syncCrop(entry, b);
      if (b.progress >= 1) {
        const at = (x, y, z) => this.chimneys.push([b.x + def.w / 2 + x, y, b.z + def.h / 2 + z]);
        if (b.type === 'kiln' && !rainy) { at(-1.0, 2.0, -0.5); at(0.1, 2.0, -0.5); }
        if (b.type === 'hut' && b.id % 2) at(0.75, 0.25, 1.08);
        if (b.type === 'factory') at(2.4, 3.5, -1.9);
      }
    }
    for (const [id, entry] of this.buildings) {
      if (!seen.has(id)) {
        this.remove(entry);
        this.buildings.delete(id);
      }
    }
    const layout = `${state.buildings.map((b) => b.id).join()}|${Math.round(state.forest / 4)}`;
    if (layout !== this.layoutKey) {
      this.layoutKey = layout;
      this.placeVegetation(state);
    }
  }

  syncBridges(state) {
    if (!this.bridgeGroup) {
      this.bridgeGroup = new THREE.Group();
      this.bridgeDeck = new THREE.BoxGeometry(1.06, 0.12, 1.06);
      this.bridgeMat = new THREE.MeshLambertMaterial({ color: '#8a6645' });
      this.scene.add(this.bridgeGroup);
    }
    this.bridgeGroup.clear();
    for (const [x, z] of state.bridges) {
      const m = new THREE.Mesh(this.bridgeDeck, this.bridgeMat);
      m.position.set(x + 0.5, -0.06, z + 0.5);
      m.receiveShadow = true;
      this.bridgeGroup.add(m);
    }
  }

  syncCrop(entry, b) {
    const stage = b.planted && b.progress >= 1 ? Math.round(b.growth * 10) / 10 : 0;
    const key = `${b.crop}:${stage}`;
    if (entry.cropKey === key) return;
    entry.cropKey = key;
    if (entry.crops) {
      entry.group.remove(entry.crops);
      entry.crops.dispose();
      entry.crops = null;
    }
    if (!stage) return;
    const mesh = cropMesh(b.crop, BUILDINGS.field, MATERIAL);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = 0.35 + stage * 0.75;
    mesh.userData.spots.forEach(([x, z], i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), hash(x, z) * 6);
      const v = s * (0.85 + hash(z, x) * 0.3);
      m.compose(new THREE.Vector3(x, 0.07, z), q, new THREE.Vector3(v, v, v));
      mesh.setMatrixAt(i, m);
    });
    entry.crops = mesh;
    entry.group.add(mesh);
  }

  remove(entry) {
    this.scene.remove(entry.group);
    disposeModel(entry.group);
  }

  clear() {
    for (const entry of this.buildings.values()) this.remove(entry);
    this.buildings.clear();
    this.layoutKey = '';
    this.wet = null;
    this.roadKey = '';
  }

  ray(clientX, clientY) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.raycaster.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), this.camera);
    return this.raycaster;
  }

  groundPoint(clientX, clientY) {
    const out = new THREE.Vector3();
    return this.ray(clientX, clientY).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), out);
  }

  pickBuilding(clientX, clientY, state) {
    const groups = [...this.buildings.values()].map((e) => e.group);
    const hit = this.ray(clientX, clientY).intersectObjects(groups, true)[0];
    let o = hit?.object;
    while (o && o.userData.id === undefined) o = o.parent;
    if (o) return state.buildings.find((b) => b.id === o.userData.id);
    const p = this.groundPoint(clientX, clientY);
    return p && state.buildings.find((b) => {
      const d = BUILDINGS[b.type];
      return p.x >= b.x && p.x < b.x + d.w && p.z >= b.z && p.z < b.z + d.h;
    });
  }

  animate(dt, time, state, hour = 12) {
    const rainy = isRainy(state.month);
    // Downpours come and go during the rainy season.
    const pouring = rainy && Math.sin(time * 0.11) + Math.sin(time * 0.047) > 0.55;
    this.rain.visible = pouring;
    if (pouring) {
      this.rain.position.y -= dt * 14;
      if (this.rain.position.y < -6) this.rain.position.y = 0;
    }
    const k = 1 - Math.exp(-dt * 1.5);
    const day = smooth(5, 7.5, hour) * (1 - smooth(17.5, 20, hour));
    const twilight = Math.max(0, 1 - Math.min(Math.abs(hour - 6.3), Math.abs(hour - 18.3)) / 2.2);
    const sunAngle = ((hour - 6) / 12) * Math.PI;
    this.sun.position.set(-4 + Math.cos(sunAngle) * 22, Math.max(6, 30 * Math.sin(sunAngle) + 4), 40);
    this.sun.intensity += ((pouring ? 1.3 : 2.5) * (0.1 + 0.9 * day) - this.sun.intensity) * k;
    this.sun.color.set(twilight > 0.4 ? '#ffba7a' : day < 0.2 ? '#8098c8' : '#ffe6bd');
    this.hemi.intensity += (0.38 + 1.52 * day - this.hemi.intensity) * k;
    const sky = new THREE.Color('#1b2638')
      .lerp(new THREE.Color(pouring ? '#8e9ea8' : rainy ? '#b6d2e4' : '#cddbdc'), day)
      .lerp(new THREE.Color('#e8a878'), twilight * 0.35);
    this.scene.background.lerp(sky, k);
    this.scene.fog.color.copy(this.scene.background);
    this.renderer.toneMappingExposure = 0.78 + day * 0.32;
    for (const light of this.nightLights) light.intensity += ((1 - day) * 60 - light.intensity) * k;
    const riverY = state.drought ? -0.14 : rainy ? 0.08 : -0.05;
    this.water.position.y += (riverY - this.water.position.y) * k;
    this.water.material.color.set(state.drought ? '#3c6b76' : rainy ? '#5f8c92' : '#4a8ea6');

    this.smoke.forEach((p, i) => {
      const src = this.chimneys[i % Math.max(1, this.chimneys.length)];
      p.sprite.visible = Boolean(src);
      if (!src) return;
      p.t = (p.t + dt * 0.22) % 1;
      const low = src[1] < 1;
      const rise = low ? 1.1 : 2.4;
      p.sprite.position.set(src[0] + p.t * p.t * 1.4 + Math.sin(i + time) * 0.08, src[1] + p.t * rise, src[2]);
      p.sprite.scale.setScalar((low ? 0.18 : 0.35) + p.t * (low ? 0.6 : 1.4));
      p.sprite.material.opacity = (1 - p.t) * 0.55;
    });

    // Keep the camera over the district.
    const t = this.controls.target;
    const cx = Math.max(2, Math.min(MAP_W - 2, t.x));
    const cz = Math.max(2, Math.min(MAP_H - 2, t.z));
    this.camera.position.x += cx - t.x;
    this.camera.position.z += cz - t.z;
    t.set(cx, 0, cz);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    return pouring;
  }
}
