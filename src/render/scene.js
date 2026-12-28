// The 3D world: terrain, river, vegetation, buildings, weather and camera.
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { BUILDINGS, MATERIAL_BUILDINGS, COVERAGE, ROAD_DEFS, SERVICE_GROUPS, isRainy } from '../sim/data.js';
import {
  HILL, MAP_H, MAP_W, RIVER, RIVER_HALF_WIDTH, ROADS, ROAD_HALF_WIDTH, T, distToPolyline, terrainAt,
} from '../sim/map.js';
import { Kit, MATERIAL, SOLID, reseed, rnd } from './kit.js';
import { BuildingBatch } from './batch.js';
import { createModel, cropMesh } from './models.js';
import { QUALITY, zoomFactor } from './perf.js';
import { cameraTouches } from '../ui/touch.js';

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

// Buildings are batched per map chunk (see render/batch.js).
const CHUNK_W = MAP_W / 4;
const CHUNK_H = MAP_H / 4;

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

// `round` is the icosahedron detail of the leaf clusters: 1 is a smooth-ish
// blob (80 triangles), 0 a faceted one (20). Trees are ~1,000 instances of the
// heavy version, so this single number is worth hundreds of thousands of
// triangles per frame on a phone.
export function treeGeometry(kind, seed, round = 1) {
  reseed(seed);
  const k = new Kit();
  if (kind === 'baobab') {
    k.cyl(0, 0, 0, 0.34, 0.62, 2.3, '#9a7d68', 9);
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      const end = [Math.cos(a) * 1.15, 2.75 + rnd() * 0.6, Math.sin(a) * 1.15];
      k.rod([0, 2.1, 0], end, 0.15, '#8f735f');
      k.ball(end[0], end[1] + 0.1, end[2], 0.5, '#66803a', 0.55, round);
    }
    k.ball(0, 3.2, 0, 0.6, '#6f8a3f', 0.6, round);
  } else if (kind === 'acacia') {
    k.rod([0, 0, 0], [0.15, 1.2, 0], 0.13, '#6b4a30');
    for (const [x, y, z] of [[0.8, 1.9, 0.2], [-0.6, 1.8, -0.4], [0.05, 2.15, 0.35]]) {
      k.rod([0.15, 1.1, 0], [x, y, z], 0.06, '#6b4a30');
      k.ball(x, y + 0.1, z, 0.8, '#5d7b2e', 0.32, round);
      k.ball(x + 0.25, y + 0.2, z + 0.1, 0.55, '#728f36', 0.34, round);
    }
  } else if (kind === 'miombo') {
    k.cyl(0, 0, 0, 0.07, 0.12, 0.8, '#5e432d', 6);
    k.ball(0, 1.15, 0, 0.62, '#4f7330', 0.85, round);
    k.ball(0.35, 0.95, 0.15, 0.4, '#5d8236', 0.9, round);
    k.ball(-0.3, 1.35, -0.1, 0.4, '#648a3a', 0.85, round);
  } else if (kind === 'palm') {
    k.rod([0, 0, 0], [0.2, 2.3, 0], 0.11, '#8a7254');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      k.add(new THREE.BoxGeometry(1.15, 0.02, 0.24), '#4d7d2f', 0.2 + Math.cos(a) * 0.5, 2.25, Math.sin(a) * 0.5, 0, -a, -0.35);
    }
  } else if (kind === 'tuft') {
    for (let i = 0; i < 6; i++) {
      // Open-ended cones: these blades are 5,200 instances of ground clutter and
      // the base cap of each cone was never visible.
      k.add(new THREE.ConeGeometry(0.035, 0.26 + rnd() * 0.15, 3, 1, true), '#ffffff', (rnd() - 0.5) * 0.3, 0.13, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.7, 0, (rnd() - 0.5) * 0.7);
    }
  } else {
    k.ball(0, 0.1, 0, 0.3, '#8c7565', 0.7, round);
    k.ball(0.25, 0.05, 0.1, 0.18, '#9d8272', 0.8, round);
  }
  return k.geometry();
}

export class World {
  // `quality` decides the things that can only be chosen once, when the GPU
  // context and the scenery are built: antialiasing (phones should not pay for
  // 4x MSAA), how finely the ground is tessellated and how much scenery exists.
  constructor(container, quality = QUALITY.high) {
    this.container = container;
    this.rainDrops = quality.rain;
    this.terrainScale = quality.terrain ?? 1;
    this.vegScale = quality.vegetation ?? 1;
    this.vegTier = quality.vegetation ?? 1;
    this.zoomDetail = 1;
    this.rainDrops = quality.rain ?? 900;
    this.treeRound = quality.treeRound ?? 1;
    this.cropDensity = quality.crops ?? 1;
    this.shadowHz = quality.shadowHz ?? 60;
    // The shadow camera only has to cover what is on screen. A phone tier uses
    // a tight box around the view: a village-wide box meant every tree and hut
    // on the map was re-rendered into the depth map for shadows nobody sees.
    this.shadowExtent = quality.shadowExtent ?? 40;
    this.treeShadows = quality.treeShadows ?? true;
    this.sunAt = [28, 22];
    this.smokeCap = quality.smoke ?? 60;
    this.shadowClock = 0;
    this.renderer = new THREE.WebGLRenderer({ antialias: quality.antialias === true, powerPreference: 'high-performance' });
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, quality.pixelRatio ?? 1.5);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.shadowMap.enabled = quality.shadows !== false;
    // Shadow maps are refreshed on a schedule (see animate) instead of every
    // frame; a static village needs none at all.
    this.renderer.shadowMap.autoUpdate = false;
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
    // On a phone, one finger pans the village and two fingers pinch-zoom or
    // twist-rotate. Desktop keeps its usual left-orbit / right-pan mapping.
    this.controls.touches = cameraTouches(THREE);
    this.resetCamera();

    this.hemi = new THREE.HemisphereLight('#e8f2ff', '#b98a62', 1.9);
    this.sun = new THREE.DirectionalLight('#ffe6bd', 2.5);
    this.sun.position.set(-4, 30, 40);
    this.sun.target.position.set(28, 0, 22);
    this.sun.castShadow = quality.shadows !== false;
    this.sun.shadow.mapSize.set(quality.shadowSize || 512, quality.shadowSize || 512);
    this.applyShadowBox();
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.hemi, this.sun, this.sun.target);

    // Buildings are merged into one mesh per map chunk, so a town of hundreds
    // of huts costs a handful of draw calls instead of one per hut.
    this.batch = new BuildingBatch(this.scene, CHUNK_W, CHUNK_H);
    this.crops = new Map(); // field id -> InstancedMesh
    this.raycaster = new THREE.Raycaster();
    this.smoke = [];
    this.wet = null;
    this.layoutKey = '';
    this.quality = null;
    this.makeTerrain();
    this.makeRiver();
    this.makeMountains();
    this.makeVegetation();
    this.makeBridge();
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
    this.scene.add(this.coverRing, this.pinGroup);
    this.makeRain();
    this.makeGhost();
    this.makeSmoke();
    this.resize();
  }

  // While placing or erasing, the drag belongs to the map editor, not the
  // camera — otherwise road-painting twists the view under your finger.
  setPaintMode(active) {
    this.controls.enabled = !active;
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

  // How much scenery the current zoom can afford: zoomed right out the whole
  // map is in frame, so the grass, the crops and most of the trees cost
  // vertices to draw a few pixels each. Cheap property changes only — nothing
  // is rebuilt, so this can run whenever the camera moves.
  applyZoomDetail(force = false) {
    if (!this.rain) return;
    const detail = zoomFactor(this.camera.position.distanceTo(this.controls.target));
    if (!force && detail === this.zoomDetail) return;
    this.zoomDetail = detail;
    for (const { list, mesh, kind } of this.vegetation) {
      if (kind === 'tuft') {
        mesh.visible = detail > 0.5;
        continue;
      }
      this.thinVegetation(list, mesh, this.vegTier * detail);
    }
    for (const crop of this.crops.values()) crop.visible = detail > 0.5;
    const drops = Math.max(80, Math.round(this.rainDrops * detail));
    this.rain.geometry.setDrawRange(0, drops * 2);
  }

  // Fits the sun's shadow camera to the current tier around the view centre.
  applyShadowBox() {
    if (!this.sun?.shadow) return;
    const e = Math.max(8, Math.min(60, this.shadowExtent));
    const cam = this.sun.shadow.camera;
    cam.left = -e;
    cam.right = e;
    cam.top = e * 0.9;
    cam.bottom = -e * 0.9;
    cam.near = 1;
    cam.far = 110;
    cam.updateProjectionMatrix();
    if (this.renderer) this.renderer.shadowMap.needsUpdate = true;
  }

  // Applies a quality tier: render resolution, shadow budget, how much scenery
  // and rain is drawn. Called by the frame-time governor as the device copes.
  setQuality(q) {
    if (!q) return;
    const previous = this.quality;
    this.quality = q;
    this.shadowHz = q.shadowHz ?? 60;
    this.smokeCap = Math.min(this.smoke.length, q.smoke ?? 0);
    const ratio = Math.min(window.devicePixelRatio || 1, q.pixelRatio);
    if (ratio !== this.pixelRatio) {
      this.pixelRatio = ratio;
      this.renderer.setPixelRatio(ratio);
      this.resize();
    }
    const shadowsOn = q.shadows !== false;
    if (shadowsOn !== this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.enabled = shadowsOn;
      this.sun.castShadow = shadowsOn;
      // Toggling shadows changes every program's defines.
      this.scene.traverse((o) => {
        if (!o.material) return;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.needsUpdate = true;
      });
    }
    if (q.shadowExtent && q.shadowExtent !== this.shadowExtent) {
      this.shadowExtent = q.shadowExtent;
      this.applyShadowBox();
    }
    if (q.treeShadows !== undefined && q.treeShadows !== this.treeShadows) {
      this.treeShadows = q.treeShadows;
      // Trees were the bulk of the shadow pass; cheap tiers drop them from it.
      for (const { kind, mesh } of this.vegetation) mesh.castShadow = kind !== 'tuft' && this.treeShadows;
      this.renderer.shadowMap.needsUpdate = true;
    }
    const size = shadowsOn ? q.shadowSize : 0;
    if (size && this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    if (q.vegetation !== previous?.vegetation) {
      this.vegTier = q.vegetation;
      for (const { list, mesh } of this.vegetation) this.thinVegetation(list, mesh, q.vegetation);
    }
    this.rainDrops = q.rain ?? this.rainDrops;
    this.applyZoomDetail(true);
    if (q.crops !== undefined && q.crops !== this.cropDensity) {
      // Fields are rebuilt at the new plant density on the next sync.
      this.cropDensity = q.crops;
      for (const mesh of this.crops.values()) {
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        mesh.dispose();
      }
      this.crops.clear();
    }
    const drops = Math.min(this.rainDrops, Math.max(120, Math.round(q.rain)));
    this.rain.geometry.setDrawRange(0, drops * 2);
  }

  thinVegetation(list, mesh, factor) {
    // The scene was built at this.vegScale, so a factor is relative to that.
    const relative = this.vegScale ? factor / this.vegScale : factor;
    if (relative >= 1) {
      mesh.count = list.length;
      return;
    }
    // Instances are in random order, so the first N are spread over the map.
    mesh.count = Math.max(1, Math.round(list.length * relative));
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.viewRect = { left: 0, top: 0, width: w, height: h };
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
    // 1.75 quads per unit keeps the road edges and the hill smooth while
    // halving the triangles the GPU has to push (2.5 was ~420k triangles just
    // for the ground).
    const seg = 1.75 * this.terrainScale;
    const geo = new THREE.PlaneGeometry(w, d, Math.round(w * seg), Math.round(d * seg));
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

  // Both season palettes are painted once, in a single pass over the vertices.
  // Switching seasons is then a buffer copy instead of ~100 ms of noise maths
  // in the middle of a frame.
  buildTerrainPalettes() {
    const pos = this.ground.geometry.attributes.position;
    const dry = new Float32Array(pos.count * 3);
    const wet = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const tone = (hex) => new THREE.Color(hex);
    const drySet = {
      grassA: tone('#b9aa5c'), grassB: tone('#d6bb74'), road: tone('#d08c5c'), rut: tone('#e0a875'),
    };
    const wetSet = {
      grassA: tone('#8ea84e'), grassB: tone('#b7b85e'), road: tone('#bc7248'), rut: tone('#a65f3a'),
    };
    const earth = tone('#cf9060');
    const bank = tone('#8d7450');
    const rock = tone('#a06a4c');

    const shade = (palette, grass, earthF, roadF, rutF, bankF, rockF, out, i3) => {
      c.copy(palette.grassA).lerp(palette.grassB, grass);
      c.lerp(earth, earthF);
      c.lerp(palette.road, roadF);
      c.lerp(palette.rut, rutF);
      c.lerp(bank, bankF);
      c.lerp(rock, rockF);
      out[i3] = c.r;
      out[i3 + 1] = c.g;
      out[i3 + 2] = c.b;
    };

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const grass = smooth(0.3, 0.7, noise(x * 0.22, z * 0.22));
      // Bare red earth is concentrated around the trading centre.
      const village = smooth(19, 7, Math.hypot((x - 29) * 0.85, z - 27));
      const patch = smooth(0.45, 0.75, noise(x * 0.31 + 9, z * 0.31) * 0.65 + noise(x * 1.1, z * 1.1) * 0.35 + village * 0.3);
      const earthF = patch * (0.55 + village * 0.4);
      const rd = roadDist(x, z) + (noise(x * 2.3, z * 2.3) - 0.5) * 0.5;
      const roadF = smooth(ROAD_HALF_WIDTH + 0.45, ROAD_HALF_WIDTH - 0.3, rd);
      const rutF = smooth(0.2, 0.05, Math.abs(rd - 0.42)) * 0.7;
      const bankF = smooth(RIVER_HALF_WIDTH + 1.3, RIVER_HALF_WIDTH, riverDist(x, z));
      const hill = smooth(HILL.r, 2, Math.hypot(x - HILL.x, z - HILL.z));
      const rockF = hill * smooth(0.52, 0.72, noise(x * 0.8, z * 0.8));
      const i3 = i * 3;
      shade(drySet, grass, earthF, roadF, rutF, bankF, rockF, dry, i3);
      shade(wetSet, grass, earthF, roadF, rutF, bankF, rockF, wet, i3);
    }
    return { dry, wet };
  }

  paintTerrain(rainy, state) {
    this.palettes ??= this.buildTerrainPalettes();
    const col = this.ground.geometry.attributes.color;
    const arr = col.array;
    arr.set(rainy ? this.palettes.wet : this.palettes.dry);
    const roads = state?.roads || [];
    const bridges = state?.bridges || [];
    if (roads.length || bridges.length) {
      const pos = this.ground.geometry.attributes.position;
      const roadC = new THREE.Color(state.paved ? '#4a4a4a' : rainy ? '#bc7248' : '#d08c5c');
      const bridgeC = new THREE.Color('#8a6645');
      const roadSet = new Set(roads.map(([x, z]) => z * MAP_W + x));
      const bridgeSet = new Set(bridges.map(([x, z]) => z * MAP_W + x));
      for (let i = 0; i < pos.count; i++) {
        const key = Math.floor(pos.getZ(i)) * MAP_W + Math.floor(pos.getX(i));
        const c = bridgeSet.has(key) ? bridgeC : roadSet.has(key) ? roadC : null;
        if (!c) continue;
        arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
      }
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
    // Height is sampled once: it never changes and heightAt() is the most
    // expensive part of re-placing the vegetation.
    const add = (kind, x, z, s) => spots[kind].push({ x, z, y: heightAt(x, z) - 0.04, s, r: rnd() * Math.PI * 2, keep: rnd() });
    for (const [x, z, s] of [[18.5, 8, 1.25], [1, 20, 1.0], [-6, 36, 0.9], [57, 40, 1.1], [62, 6, 1]]) add('baobab', x, z, s);
    for (const [x, z] of [[24, 13], [23.4, 14.4], [51, 42], [44, 3], [49, 6]]) add('palm', x, z, 1);
    for (let i = 0, n = Math.round(1800 * this.vegScale); i < n; i++) {
      const x = -45 + rnd() * 145;
      const z = -50 + rnd() * 122;
      if (!clear(x, z, 1.2)) continue;
      const inside = x > 0 && x < MAP_W && z > 0 && z < MAP_H;
      const hill = Math.hypot(x - HILL.x, z - HILL.z) < HILL.r + 2;
      if (inside && !hill && rnd() > 0.1) continue;
      if (!inside && noise(x * 0.12, z * 0.12) < 0.45) continue;
      add(rnd() < 0.22 ? 'acacia' : 'miombo', x, z, 0.55 + rnd() * 0.65);
    }
    for (let i = 0, n = Math.round(5200 * this.vegScale); i < n; i++) {
      const x = -12 + rnd() * 80;
      const z = -12 + rnd() * 66;
      if (clear(x, z, 0.4)) add('tuft', x, z, 0.7 + rnd() * 0.7);
    }
    for (let i = 0; i < 90; i++) {
      const a = rnd() * 7;
      const d = rnd() * HILL.r;
      add('rock', HILL.x + Math.cos(a) * d, HILL.z + Math.sin(a) * d, 0.6 + rnd() * 1.8);
    }
    this.vegTiles = new Map();
    this.vegetation = Object.entries(spots).map(([kind, list], i) => {
      // Grass blades are open cones and stay two-sided; trunks and canopies
      // are closed, so they cull their back faces.
      const material = kind === 'tuft' ? MATERIAL.clone() : SOLID;
      const mesh = new THREE.InstancedMesh(treeGeometry(kind, 50 + i, this.treeRound), material, list.length);
      mesh.castShadow = kind !== 'tuft' && this.treeShadows;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      const entry = { kind, list, mesh };
      // Index every plant by the tile it stands on, so hiding the plants under
      // one new building touches a handful of instances instead of all of them.
      list.forEach((t, index) => {
        const key = Math.floor(t.z) * MAP_W + Math.floor(t.x);
        const bucket = this.vegTiles.get(key);
        if (bucket) bucket.push({ entry, index });
        else this.vegTiles.set(key, [{ entry, index }]);
      });
      return entry;
    });
  }

  // Hide plants under buildings; thin the woodland as forest cover falls.
  placeVegetation(state) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const pos = new THREE.Vector3();
    const scale = new THREE.Vector3();
    // Buildings as a tile lookup: testing every plant against every building
    // made this a multi-millisecond hitch every time the forest changed.
    const covered = new Set();
    for (const b of state.buildings) {
      const d = BUILDINGS[b.type] || MATERIAL_BUILDINGS[b.type];
      for (let z = Math.floor(b.z - 0.7); z <= Math.floor(b.z + d.h + 0.7); z++) {
        for (let x = Math.floor(b.x - 0.7); x <= Math.floor(b.x + d.w + 0.7); x++) {
          if (x >= 0 && x < MAP_W && z >= 0 && z < MAP_H) covered.add(z * MAP_W + x);
        }
      }
    }
    const coveredAt = (x, z) => {
      const ix = Math.floor(x);
      const iz = Math.floor(z);
      return ix >= 0 && ix < MAP_W && iz >= 0 && iz < MAP_H && covered.has(iz * MAP_W + ix);
    };
    const cover = 0.25 + (state.forest / 100) * 0.85;
    for (const { kind, list, mesh } of this.vegetation) {
      list.forEach((t, i) => {
        const cut = (kind === 'miombo' && t.keep > cover) || coveredAt(t.x, t.z);
        t.cut = cut;
        const s = cut ? 0 : t.s;
        q.setFromAxisAngle(up, t.r);
        pos.set(t.x, t.y, t.z);
        scale.set(s, s, s);
        m.compose(pos, q, scale);
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // Hides the plants under one new building. Re-placing all 5,000 instances
  // (and re-uploading every instance buffer) on each placement was a visible
  // hitch on phones; this touches only the plants in that footprint.
  coverFootprint(b) {
    if (!this.vegTiles) return;
    const d = BUILDINGS[b.type] || MATERIAL_BUILDINGS[b.type];
    if (!d) return;
    const zero = this.zeroMatrix ?? (this.zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0));
    for (let z = Math.floor(b.z - 0.7); z <= Math.floor(b.z + d.h + 0.7); z++) {
      for (let x = Math.floor(b.x - 0.7); x <= Math.floor(b.x + d.w + 0.7); x++) {
        if (x < 0 || x >= MAP_W || z < 0 || z >= MAP_H) continue;
        const bucket = this.vegTiles.get(z * MAP_W + x);
        if (!bucket) continue;
        for (const { entry, index } of bucket) {
          const t = entry.list[index];
          if (t.cut) continue;
          t.cut = true;
          entry.mesh.setMatrixAt(index, zero);
          entry.mesh.instanceMatrix.needsUpdate = true;
        }
      }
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
    const n = this.rainDrops;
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
    // Each sprite is its own draw call and a transparent quad, so the number is
    // a quality setting rather than a constant sixty.
    for (let i = 0; i < this.smokeCap; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: '#cfcac4', transparent: true, depthWrite: false }));
      s.visible = false;
      this.scene.add(s);
      this.smoke.push({ sprite: s, t: i / Math.max(1, this.smokeCap) });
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
    this.scene.add(this.ghost, this.grid, this.select);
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
    if (this.ghostOk !== ok) {
      this.ghostOk = ok;
      this.ghost.material.color.set(ok ? '#52e06a' : '#ff4a3a');
    }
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
  // Reconciles the scene with the state. `budget` caps how many milliseconds
  // this call may spend building models and merging chunks: a saved village of
  // two hundred buildings used to be assembled in one frame, which is a second
  // and a half of frozen picture on a phone. Whatever is left over happens on
  // the following frames, so the village fills in instead of hanging.
  // Returns true while there is still work pending.
  sync(state, { budget = 12 } = {}) {
    const started = performance.now();
    const spent = () => performance.now() - started;
    const rainy = isRainy(state.month);
    const roadKey = `${(state.roads?.length || 0)}|${(state.bridges?.length || 0)}`;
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
    const added = [];
    let removed = 0;
    let pending = 0;
    this.chimneys = [];
    for (const b of state.buildings) {
      seen.add(b.id);
      const def = BUILDINGS[b.type] || MATERIAL_BUILDINGS[b.type];
      // Construction progress only matters at quarter steps: rebuilding on every
      // tick of the bar would re-merge the chunk over and over.
      const key = `${b.type}:${b.broken}:${b.progress >= 1 ? 1 : Math.floor(b.progress * 4) / 8}`;
      const known = this.batch.has(b.id, key, b);
      if (!known && spent() > budget) {
        // Out of time for this frame: the model follows on the next one.
        pending += 1;
        continue;
      }
      if (!known) {
        const group = createModel(b);
        this.batch.set(b.id, key, b, group, b.x + def.w / 2, b.z + def.h / 2);
        if (b.progress >= 1) added.push(b);
      }
      if (b.type === 'field' && spent() <= budget) this.syncCrop(b);
      if (b.progress >= 1) {
        const at = (x, y, z) => this.chimneys.push([b.x + def.w / 2 + x, y, b.z + def.h / 2 + z]);
        if (b.type === 'kiln' && !rainy) { at(-1.0, 2.0, -0.5); at(0.1, 2.0, -0.5); }
        if (b.type === 'hut' && b.id % 2) at(0.75, 0.25, 1.08);
        if (b.type === 'factory') at(2.4, 3.5, -1.9);
      }
    }
    let changed = false;
    for (const id of [...this.batch.ids()]) {
      if (seen.has(id)) continue;
      this.batch.remove(id);
      const crop = this.crops.get(id);
      if (crop) {
        this.scene.remove(crop);
        crop.geometry.dispose();
        crop.dispose();
        this.crops.delete(id);
      }
      changed = true;
      removed += 1;
    }
    // A couple of chunk merges are a comfortable frame; a fresh load has one
    // per chunk, so a big village spreads over a handful of frames.
    const merging = this.batch.flush(changed ? 4 : 2);
    const busy = pending > 0 || merging;
    if (!busy) {
      // Layout bookkeeping and the full vegetation pass only make sense once
      // every building is actually in the scene.
      const forest = Math.round(state.forest / 4);
      const layout = `${state.buildings.map((b) => b.id).join()}|${forest}`;
      if (layout !== this.layoutKey) {
        this.layoutKey = layout;
        // A woodland that regrows, or plants freed by a demolition, needs the
        // whole pass; a single new building only covers its own footprint.
        const full = this.needFullVegetation || removed || forest !== this.forestKey;
        this.forestKey = forest;
        this.needFullVegetation = false;
        if (full) this.placeVegetation(state);
        else for (const b of added) this.coverFootprint(b);
      }
    }
    return busy;
  }

  syncBridges(state) {
    if (!this.bridgeGroup) {
      this.bridgeGroup = new THREE.Group();
      this.bridgeDeck = new THREE.BoxGeometry(1.06, 0.12, 1.06);
      this.bridgeMat = new THREE.MeshLambertMaterial({ color: '#8a6645' });
      this.scene.add(this.bridgeGroup);
    }
    this.bridgeGroup.clear();
    for (const [x, z] of state.bridges || []) {
      const m = new THREE.Mesh(this.bridgeDeck, this.bridgeMat);
      m.position.set(x + 0.5, -0.06, z + 0.5);
      m.receiveShadow = true;
      this.bridgeGroup.add(m);
    }
  }

  syncCrop(b) {
    const def = BUILDINGS.field;
    const stage = b.planted && b.progress >= 1 ? Math.round(b.growth * 10) / 10 : 0;
    const key = `${b.crop}:${stage}`;
    let mesh = this.crops.get(b.id);
    if (mesh && mesh.userData.key === key) return;
    if (mesh) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.dispose();
      this.crops.delete(b.id);
      mesh = null;
    }
    if (!stage) return;
    mesh = cropMesh(b.crop, def, SOLID, this.cropDensity);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const axis = new THREE.Vector3(0, 1, 0);
    const pos = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const s = 0.35 + stage * 0.75;
    mesh.userData.spots.forEach(([x, z], i) => {
      q.setFromAxisAngle(axis, hash(x, z) * 6);
      const v = s * (0.85 + hash(z, x) * 0.3);
      m.compose(pos.set(x, 0.07, z), q, scale.set(v, v, v));
      mesh.setMatrixAt(i, m);
    });
    mesh.userData.key = key;
    mesh.position.set(b.x + def.w / 2, 0, b.z + def.h / 2);
    this.scene.add(mesh);
    this.crops.set(b.id, mesh);
  }

  clear() {
    this.batch.clear();
    for (const mesh of this.crops.values()) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.crops.clear();
    this.layoutKey = '';
    this.needFullVegetation = true;
    this.wet = null;
  }

  ray(clientX, clientY) {
    // The canvas fills the viewport, so its rect only changes on resize. Reading
    // it every frame forced a layout on each pointer-move and ghost update.
    const r = this.viewRect ?? this.renderer.domElement.getBoundingClientRect();
    this.ndc ??= new THREE.Vector2();
    this.ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    return this.raycaster;
  }

  // Ground hit for a screen point. The vector is reused: copy it if it must
  // outlive the call (see viewCorners in main.js).
  groundPoint(clientX, clientY) {
    this.groundPlane ??= new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.groundOut ??= new THREE.Vector3();
    return this.ray(clientX, clientY).ray.intersectPlane(this.groundPlane, this.groundOut);
  }

  pickBuilding(clientX, clientY, state) {
    const hit = this.ray(clientX, clientY).intersectObjects(this.batch.targets(), true)[0];
    const id = hit ? this.batch.resolve(hit) : null;
    if (id != null) {
      const b = state.buildings.find((x) => x.id === id);
      if (b) return b;
    }
    const p = this.groundPoint(clientX, clientY);
    return p && state.buildings.find((b) => {
      const d = BUILDINGS[b.type] || MATERIAL_BUILDINGS[b.type];
      return p.x >= b.x && p.x < b.x + d.w && p.z >= b.z && p.z < b.z + d.h;
    });
  }

  animate(dt, time, state) {
    const rainy = isRainy(state.month);
    // Downpours come and go during the rainy season.
    const pouring = rainy && Math.sin(time * 0.11) + Math.sin(time * 0.047) > 0.55;
    this.rain.visible = pouring;
    if (pouring) {
      this.rain.position.y -= dt * 14;
      if (this.rain.position.y < -6) this.rain.position.y = 0;
    }
    const k = 1 - Math.exp(-dt * 1.5);
    this.sun.intensity += ((pouring ? 1.3 : 2.5) - this.sun.intensity) * k;
    // Cached colours: allocating one per frame was pure GC churn.
    this.skyColor ??= new THREE.Color();
    this.skyColor.set(pouring ? '#8e9ea8' : rainy ? '#b6d2e4' : '#cddbdc');
    this.scene.background.lerp(this.skyColor, k);
    this.scene.fog.color.copy(this.scene.background);
    if (this.waterRainy !== rainy) {
      this.waterRainy = rainy;
      this.water.position.y = rainy ? 0.07 : -0.05;
      this.water.material.color.set(rainy ? '#5f8c92' : '#4a8ea6');
    }

    this.smoke.forEach((p, i) => {
      const src = this.chimneys[i % Math.max(1, this.chimneys.length)];
      p.sprite.visible = i < this.smokeCap && Boolean(src);
      if (!p.sprite.visible) return;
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
    this.applyZoomDetail();
    // The sun's shadow box follows the view, so only what the player is looking
    // at is rendered into the depth map.
    if (Math.abs(cx - this.sunAt[0]) > 4 || Math.abs(cz - this.sunAt[1]) > 4) {
      this.sunAt = [cx, cz];
      this.sun.target.position.set(cx, 0, cz);
      // Same direction as the light was set up with; only its target moves.
      this.sun.position.set(cx - 32, 30, cz + 18);
      this.sun.target.updateMatrixWorld();
      this.renderer.shadowMap.needsUpdate = true;
    }
    // Shadow maps are re-rendered on a schedule: at 60 Hz that is every frame,
    // on a phone a handful of times a second, which nobody notices and the GPU
    // certainly does.
    if (this.shadowHz > 0) {
      this.shadowClock += dt;
      const period = 1 / this.shadowHz;
      if (this.shadowClock >= period) {
        this.shadowClock = 0;
        this.renderer.shadowMap.needsUpdate = true;
      }
    }
    this.renderer.render(this.scene, this.camera);
  }
}
