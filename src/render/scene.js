// The 3D world: terrain, river, vegetation, buildings, weather and camera.
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BUILDINGS, MATERIAL_BUILDINGS, COVERAGE, ROAD_DEFS, SERVICE_GROUPS, isRainy } from '../sim/data.js';
import {
  HILL, MAP_H, MAP_W, RIVER, RIVER_HALF_WIDTH, ROADS, ROAD_HALF_WIDTH, T,
  distToPolyline, getMapLayout, terrainAtMap,
} from '../sim/map.js';
import { coverageAt, footprint, homeStatus } from '../sim/game.js';
import { FOLIAGE, FOLIAGE_TWO, Kit, MATERIAL, SOLID, reseed, rnd } from './kit.js';
import { createTerrainMaps, createWaterNormalMap } from './textures.js';
import { BuildingBatch } from './batch.js';
import { createModel, cropMesh } from './models.js';
import { QUALITY, zoomFactor } from './perf.js';
import { cameraTouches, classifyWheel } from '../ui/touch.js';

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

const DEFAULT_LAYOUT = getMapLayout('valley', 0);
const riverDist = (x, z, layout = DEFAULT_LAYOUT) => distToPolyline(x, z, layout.river || RIVER);
const roadDist = (x, z, layout = DEFAULT_LAYOUT) => Math.min(...(layout.roads || ROADS).map((r) => distToPolyline(x, z, r)));

// Buildings are batched per map chunk (see render/batch.js).
const CHUNK_W = MAP_W / 4;
const CHUNK_H = MAP_H / 4;

export function heightAt(x, z, layout = DEFAULT_LAYOUT) {
  let h = 0;
  for (const hl of layout.hills || [HILL]) {
    const hill = Math.hypot(x - hl.x, z - hl.z);
    h += 5.5 * smooth(hl.r + 1, 0, hill) * (0.75 + 0.5 * noise(x * 0.35, z * 0.35));
  }
  const outside = Math.max(0, -x, x - MAP_W, -z, z - MAP_H);
  h += smooth(1, 22, outside) * noise(x * 0.09, z * 0.09) * 3.2;
  const rd = riverDist(x, z, layout);
  h = h * smooth(2, 7, rd) - 0.75 * smooth(RIVER_HALF_WIDTH + 0.7, RIVER_HALF_WIDTH - 0.6, rd);
  return h;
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
    this.lowDetail = !this.treeShadows && (quality.pixelRatio ?? 1.5) <= 1;
    this.sunAt = [28, 22];
    this.smokeCap = quality.smoke ?? 60;
    this.smokeHidden = false;
    this.shadowClock = 0;
    this.shadowDirty = true;
    this.fireflyClock = 0;
    this.renderer = new THREE.WebGLRenderer({ antialias: quality.antialias === true, powerPreference: 'high-performance' });
    const gl = this.renderer.getContext?.();
    const dbg = gl?.getExtension?.('WEBGL_debug_renderer_info');
    const gpuName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    this.isSoftware = /swiftshader|llvmpipe|software|mesa offscreen/i.test(gpuName);
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, quality.pixelRatio ?? 1.5);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.shadowMap.enabled = quality.shadows !== false;
    // Shadow maps are refreshed on a schedule (see animate) instead of every
    // frame; a static village needs none at all.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = (this.isSoftware || !this.treeShadows) ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#bcd6e6');
    this.scene.fog = new THREE.Fog('#c3d6dc', 68, 210);
    this.ensureEnvironment(!this.isSoftware && !this.lowDetail);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.5, 500);
    this.controls = new MapControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, {
      enableDamping: true, dampingFactor: 0.085,
      minDistance: 8, maxDistance: 85, minPolarAngle: 0.25, maxPolarAngle: 1.17,
      screenSpacePanning: false, zoomToCursor: true,
    });
    this.focusGoal = null;
    this.rotateGoal = 0;
    this.showcaseOrbit = false;
    this.followActive = false;
    this.controls.addEventListener('start', () => {
      this.focusGoal = null;
      this.rotateGoal = 0;
      this.showcaseOrbit = false;
      this.followActive = false;
    });
    // On a phone, one finger pans the village and two fingers pinch-zoom or
    // twist-rotate. Desktop keeps its usual left-pan / middle-zoom / right-orbit mapping.
    this.controls.touches = cameraTouches(THREE);
    const canvasEl = this.renderer.domElement;
    // Prevent Windows Chrome/Edge middle-click autoscroll icon and browser back/forward side clicks.
    canvasEl.addEventListener('mousedown', (e) => {
      if (e.button === 1) e.preventDefault();
    });
    canvasEl.addEventListener('auxclick', (e) => {
      if (e.button === 1 || e.button === 3 || e.button === 4) e.preventDefault();
    });
    // Support horizontal smart mouse wheels, precision touchpad 2D pan, and Shift+wheel rotation.
    canvasEl.addEventListener('wheel', (e) => {
      if (!this.controls.enabled) return;
      const gesture = classifyWheel(e);
      if (gesture.mode === 'pan') {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.focusGoal = null;
        this.showcaseOrbit = false;
        this.followActive = false;
        this.controls.pan(-gesture.dx, -gesture.dy);
      } else if (gesture.mode === 'rotate') {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.focusGoal = null;
        this.showcaseOrbit = false;
        this.followActive = false;
        this.controls.rotateLeft(gesture.delta * 0.0035);
      }
    }, { capture: true, passive: false });
    this.resetCamera();

    this.hemi = new THREE.HemisphereLight('#e8f2ff', '#b98a62', 1.55);
    this.sun = new THREE.DirectionalLight('#ffe8c4', 2.45);
    this.sun.position.set(-4, 30, 40);
    this.sun.target.position.set(28, 0, 22);
    this.sun.castShadow = quality.shadows !== false;
    this.sun.shadow.mapSize.set(quality.shadowSize || 512, quality.shadowSize || 512);
    this.applyShadowBox();
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.035;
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
    this.mapSeed = 0;
    this.geoKey = 'valley:0';
    this.layout = getMapLayout('valley', 0);
    this.makeTerrain();
    this.makeRiver();
    this.makeMountains();
    this.makeVegetation();
    this.makeBridge();
    this.coverRing = new THREE.Mesh(new THREE.RingGeometry(0.965, 1, 64),
      new THREE.MeshBasicMaterial({ color: '#4aa3e0', transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }));
    this.coverRing.rotation.x = -Math.PI / 2;
    this.coverRing.visible = false;
    this.coverFill = new THREE.Mesh(new THREE.CircleGeometry(0.965, 48),
      new THREE.MeshBasicMaterial({ color: '#4aa3e0', transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false }));
    this.coverFill.rotation.x = -Math.PI / 2;
    this.coverFill.visible = false;
    this.ghostCover = false;
    this.pinGroup = new THREE.Group();
    this.pinKey = '';
    this.pinGeo = new THREE.ConeGeometry(0.42, 1.1, 6);
    this.pinMats = Object.fromEntries(Object.entries({
      repair: '#ff4a3a', build: '#52e06a', water: '#4aa3e0', food: '#f0c53a', farm: '#e0574a',
    }).map(([k, color]) => [k, new THREE.MeshBasicMaterial({ color })]));
    this.scene.add(this.coverFill, this.coverRing, this.pinGroup);
    this.pouring = false;
    this.lanternSpots = [];
    this.lanterns = [];
    this.bursts = [];
    this.popRings = [];
    this.lens = null;
    this.lensKey = '';
    this.lensGroup = new THREE.Group();
    this.lensGroup.visible = false;
    this.lensRingGeo = new THREE.RingGeometry(0.955, 1, 48);
    this.lensDiscGeo = new THREE.CircleGeometry(0.955, 40);
    this.lensPadGeo = new THREE.PlaneGeometry(1, 1);
    this.lensRingGeo.rotateX(-Math.PI / 2);
    this.lensDiscGeo.rotateX(-Math.PI / 2);
    this.lensPadGeo.rotateX(-Math.PI / 2);
    this.lensMats = {
      good: new THREE.MeshBasicMaterial({ color: '#30d158', transparent: true, opacity: 0.56, depthWrite: false }),
      mid: new THREE.MeshBasicMaterial({ color: '#ffd60a', transparent: true, opacity: 0.54, depthWrite: false }),
      bad: new THREE.MeshBasicMaterial({ color: '#ff453a', transparent: true, opacity: 0.6, depthWrite: false }),
      water: new THREE.MeshBasicMaterial({ color: '#4aa3e0', transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }),
      waterEdge: new THREE.MeshBasicMaterial({ color: '#4aa3e0', transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide }),
      sanitation: new THREE.MeshBasicMaterial({ color: '#a8d14a', transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }),
      sanitationEdge: new THREE.MeshBasicMaterial({ color: '#a8d14a', transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide }),
      health: new THREE.MeshBasicMaterial({ color: '#ff5e57', transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }),
      healthEdge: new THREE.MeshBasicMaterial({ color: '#ff5e57', transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide }),
      security: new THREE.MeshBasicMaterial({ color: '#ffd60a', transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }),
      securityEdge: new THREE.MeshBasicMaterial({ color: '#ffd60a', transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide }),
      happiness: new THREE.MeshBasicMaterial({ color: '#32d74b', transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }),
      happinessEdge: new THREE.MeshBasicMaterial({ color: '#32d74b', transparent: true, opacity: 0.52, depthWrite: false, side: THREE.DoubleSide }),
    };
    this.scene.add(this.lensGroup);
    this.makeRain();
    this.makeGhost();
    this.makeSmoke();
    this.makeLanterns();
    this.makeBursts();
    this.makePopRings();
    this.makeClouds();
    this.makeDust();
    this.makeStreetlamps();
    this.makeWelcomeSign();
    this.makeBunting();
    this.makeMatchProps();
    this.makeCanoes();
    this.makeBirds();
    this.makeFireflies();
    this.makeNightSky();
    this.makeBraziers();
    this.skyMode = 'auto';
    this.brazierSpots = [];
    this.lightningFlash = 0;
    this.lightningNow = false;
    this.nextLightning = 12;
    this.resize();
  }

  setGeography(biome = 'valley', mapSeed = 0) {
    const seed = Number(mapSeed) || 0;
    const nextLayout = getMapLayout(biome || 'valley', seed);
    const key = `${nextLayout.biome}:${seed}`;
    if (key === this.geoKey) return;
    this.geoKey = key;
    this.mapSeed = seed;
    this.layout = nextLayout;

    if (this.ground) {
      this.scene.remove(this.ground);
      this.ground.geometry.dispose();
      this.ground.material.dispose();
      this.ground = null;
    }
    this.palettes = null;
    if (this.water) {
      this.scene.remove(this.water);
      this.water.geometry.dispose();
      this.water.material.dispose();
      this.water = null;
    }
    if (this.mountainGroup) {
      this.scene.remove(this.mountainGroup);
      this.mountainGroup.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      this.mountainGroup = null;
    }
    if (this.vegetation) {
      for (const { mesh } of this.vegetation) {
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        mesh.dispose();
      }
      this.vegetation = null;
    }
    if (this.bridgeRoadMesh) {
      this.scene.remove(this.bridgeRoadMesh);
      this.bridgeRoadMesh.geometry.dispose();
      this.bridgeRoadMesh.material.dispose();
      this.bridgeRoadMesh = null;
    }
    if (this.lampGroup) {
      this.scene.remove(this.lampGroup);
      this.lampGroup = null;
      this.lampHalos = [];
    }

    this.makeTerrain();
    this.makeRiver();
    this.makeMountains();
    this.makeVegetation();
    this.makeBridge();
    this.makeStreetlamps();
    this.rebuildCanoePts();
    this.rebuildFireflySpots();
    if (this.signGroup) this.signGroup.position.y = heightAt(23.2, 28.4, this.layout);
    if (this.birds?.length) {
      const h0 = (this.layout.hills && this.layout.hills[0]) || HILL;
      this.birds.forEach((b, i) => {
        if (i < 4) { b.cx = h0.x + 8; b.cz = h0.z + 9; }
      });
    }
    this.wet = null;
    this.roadKey = '';
    this.layoutKey = '';
    this.pinKey = '';
    this.buntingKey = '';
    this.needFullVegetation = true;
    this.applyZoomDetail(true);
  }

  // While placing, moving, or erasing, primary left-drag / one-finger drag belongs
  // to the map editor, while right-drag orbit, middle-drag zoom, wheel, and pinch remain active.
  setPaintMode(active) {
    this.paintMode = Boolean(active);
    this.controls.mouseButtons = active
      ? { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }
      : { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    this.controls.touches = active
      ? { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE }
      : cameraTouches(THREE);
  }

  resetCamera() {
    this.focusGoal = null;
    this.rotateGoal = 0;
    const narrow = this.container.clientWidth < this.container.clientHeight;
    const dist = narrow ? 52 : 37;
    const pitch = 0.5;
    this.controls.target.set(29, 0, 27);
    this.camera.position.set(29 - dist * 0.08, dist * Math.sin(pitch), 27 + dist * Math.cos(pitch));
    this.controls.update();
  }

  focus(x, z) {
    this.focusGoal = {
      x: Math.max(2, Math.min(MAP_W - 2, x)),
      z: Math.max(2, Math.min(MAP_H - 2, z)),
    };
  }

  rotate(angle) {
    this.rotateGoal += angle;
  }

  setOrbit(on) {
    this.showcaseOrbit = Boolean(on);
    if (this.showcaseOrbit) this.followActive = false;
  }

  setFollow(on) {
    this.followActive = Boolean(on);
    if (this.followActive) {
      this.showcaseOrbit = false;
      this.focusGoal = null;
      this.rotateGoal = 0;
    }
  }

  setSkyMode(mode) {
    const valid = ['auto', 'dawn', 'noon', 'sunset', 'night'];
    this.skyMode = valid.includes(mode) ? mode : 'auto';
    return this.skyMode;
  }

  // Captures the live 3D canvas as a stamped PNG postcard download.
  capturePostcard({ name = 'M’mudzi', year = 1, monthLabel = '', pop = 0 } = {}) {
    try {
      this.renderer.render(this.scene, this.camera);
      const src = this.renderer.domElement;
      const w = src.width || 1280;
      const h = src.height || 720;
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const ctx = out.getContext('2d');
      ctx.drawImage(src, 0, 0, w, h);
      const barH = Math.max(54, Math.round(h * 0.088));
      const grad = ctx.createLinearGradient(0, h - barH * 1.9, 0, h);
      grad.addColorStop(0, 'rgba(12, 18, 24, 0)');
      grad.addColorStop(1, 'rgba(12, 18, 24, 0.72)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, h - barH * 1.9, w, barH * 1.9);
      const pad = Math.round(barH * 0.42);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.font = `700 ${Math.round(barH * 0.38)}px -apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, sans-serif`;
      ctx.textBaseline = 'bottom';
      ctx.fillText(name || 'M’mudzi', pad, h - Math.round(barH * 0.42));
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.font = `500 ${Math.round(barH * 0.22)}px -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif`;
      ctx.fillText(`Year ${year}${monthLabel ? ` · ${monthLabel}` : ''} · ${Math.round(pop).toLocaleString('en-US')} residents`, pad, h - Math.round(barH * 0.14));
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.fillText('M’mudzi · Malawi', w - pad, h - Math.round(barH * 0.18));
      const url = out.toDataURL('image/png');
      const a = document.createElement('a');
      const slug = String(name || 'mmudzi').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mmudzi';
      a.href = url;
      a.download = `${slug}-postcard.png`;
      document.body.append(a);
      a.click();
      a.remove();
      return true;
    } catch {
      return false;
    }
  }

  zoom(dir) {
    const offset = (this.zoomVec ??= new THREE.Vector3()).copy(this.camera.position).sub(this.controls.target);
    const len = offset.length();
    const next = Math.max(this.controls.minDistance, Math.min(this.controls.maxDistance, len * (dir > 0 ? 0.8 : 1.25)));
    offset.multiplyScalar(next / Math.max(0.01, len));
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

  ensureEnvironment(enable) {
    if (!this.scene) return;
    if (!enable || this.isSoftware) {
      if (this.scene.environment) {
        this.scene.environment = null;
      }
      return;
    }
    if (!this.envRT) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      pmrem.compileEquirectangularShader();
      this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      pmrem.dispose();
    }
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.48;
  }

  makeWaterMaterial(simple) {
    const rainy = Boolean(this.waterRainy);
    const common = {
      color: rainy ? '#3b6d75' : '#2e6f82',
      roughness: rainy ? 0.22 : 0.14,
      metalness: simple ? 0.14 : 0.08,
      normalMap: this.waterNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      envMapIntensity: 1.35,
      side: THREE.FrontSide,
      transparent: true,
      opacity: 0.92,
    };
    if (simple) return new THREE.MeshStandardMaterial(common);
    return new THREE.MeshPhysicalMaterial({
      ...common,
      clearcoat: 0.92,
      clearcoatRoughness: 0.08,
    });
  }

  // Applies a quality tier: render resolution, shadow budget, how much scenery
  // and rain is drawn. Called by the frame-time governor as the device copes.
  setQuality(q) {
    if (!q) return;
    const previous = this.quality;
    this.quality = q;
    this.shadowHz = q.shadowHz ?? 60;
    this.smokeCap = Math.min(this.smoke.length, q.smoke ?? 0);
    this.smokeHidden = false;
    const ratio = Math.min(window.devicePixelRatio || 1, q.pixelRatio);
    if (ratio !== this.pixelRatio) {
      this.pixelRatio = ratio;
      this.renderer.setPixelRatio(ratio);
      this.resize();
    }
    const nextLow = !(q.treeShadows ?? this.treeShadows) && ratio <= 1;
    const lowChanged = nextLow !== this.lowDetail;
    this.lowDetail = nextLow;
    this.ensureEnvironment(!this.isSoftware && !this.lowDetail);
    if (lowChanged && this.water) {
      this.water.material.dispose();
      this.water.material = this.makeWaterMaterial(this.lowDetail);
    }
    const nextShadowType = (this.isSoftware || !(q.treeShadows ?? this.treeShadows))
      ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    if (this.renderer.shadowMap.type !== nextShadowType) {
      this.renderer.shadowMap.type = nextShadowType;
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
    this.shadowDirty = true;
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
    for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i), this.layout));
    geo.computeVertexNormals();
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));
    this.terrainMaps ??= createTerrainMaps(256);
    this.ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.terrainMaps.map,
      normalMap: this.terrainMaps.normalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughnessMap: this.terrainScale > 0.5 ? this.terrainMaps.roughnessMap : null,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.6,
    }));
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

    const hills = this.layout?.hills || [HILL];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const grass = smooth(0.3, 0.7, noise(x * 0.22, z * 0.22));
      // Bare red earth is concentrated around the trading centre.
      const village = smooth(19, 7, Math.hypot((x - 29) * 0.85, z - 27));
      const patch = smooth(0.45, 0.75, noise(x * 0.31 + 9, z * 0.31) * 0.65 + noise(x * 1.1, z * 1.1) * 0.35 + village * 0.3);
      const earthF = patch * (0.55 + village * 0.4);
      const rd = roadDist(x, z, this.layout) + (noise(x * 2.3, z * 2.3) - 0.5) * 0.5;
      const roadF = smooth(ROAD_HALF_WIDTH + 0.45, ROAD_HALF_WIDTH - 0.3, rd);
      const rutF = smooth(0.2, 0.05, Math.abs(rd - 0.42)) * 0.7;
      const bankF = smooth(RIVER_HALF_WIDTH + 1.3, RIVER_HALF_WIDTH, riverDist(x, z, this.layout));
      let hill = 0;
      for (const hl of hills) hill = Math.max(hill, smooth(hl.r, 2, Math.hypot(x - hl.x, z - hl.z)));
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
    const river = this.layout?.river || RIVER;
    const r0 = river[0];
    const r1 = river[river.length - 1];
    const curve = new THREE.CatmullRomCurve3(river.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal', 0);
    const far = [[r0[0] - 11, -55], [r0[0] - 3, -24]].map(([x, z]) => new THREE.Vector3(x, 0, z));
    const pts = [...far, ...curve.getPoints(80), new THREE.Vector3(r1[0] + 20, 0, r1[1] + 8), new THREE.Vector3(r1[0] + 60, 0, r1[1] + 12)];
    const verts = [];
    const uvs = [];
    const index = [];
    let arc = 0;
    pts.forEach((p, i) => {
      const next = pts[Math.min(i + 1, pts.length - 1)];
      const prev = pts[Math.max(i - 1, 0)];
      if (i > 0) arc += p.distanceTo(prev);
      const n = new THREE.Vector3(-(next.z - prev.z), 0, next.x - prev.x).normalize().multiplyScalar(RIVER_HALF_WIDTH + 0.15);
      verts.push(p.x + n.x, -0.22, p.z + n.z, p.x - n.x, -0.22, p.z - n.z);
      uvs.push(arc * 0.08, 0, arc * 0.08, 1);
      if (i) index.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(index);
    geo.computeVertexNormals();
    this.waterNormal ??= createWaterNormalMap(256);
    this.water = new THREE.Mesh(geo, this.makeWaterMaterial(this.lowDetail));
    this.scene.add(this.water);
  }

  makeMountains() {
    this.mountainGroup = new THREE.Group();
    const peaks = [[-45, -75, 26, 17], [-8, -88, 22, 13], [20, -95, 30, 15], [52, -80, 20, 18], [80, -72, 28, 16], [112, -50, 30, 14], [-75, -35, 30, 18]];
    reseed(99);
    const lowCol = new THREE.Color('#6f8f7c');
    const midCol = new THREE.Color('#7f948e');
    const peakCol = new THREE.Color('#9ab0b8');
    const tmpCol = new THREE.Color();
    for (const [x, z, r, h] of peaks) {
      const geo = new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
      const p = geo.attributes.position;
      const cols = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const py = p.getY(i);
        const n = 0.75 + noise(p.getX(i) * 3 + x, p.getZ(i) * 3 + z) * 0.5;
        p.setXYZ(i, p.getX(i) * r * n, py * h * 0.72 * n, p.getZ(i) * r * 0.6 * n);
        tmpCol.copy(lowCol).lerp(midCol, smooth(0.1, 0.55, py)).lerp(peakCol, smooth(0.55, 0.95, py));
        tmpCol.toArray(cols, i * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        vertexColors: true,
        normalMap: this.terrainMaps?.normalMap,
        normalScale: new THREE.Vector2(0.35, 0.35),
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.4,
        fog: true,
      }));
      m.position.set(x, -0.5, z);
      this.mountainGroup.add(m);
    }
    this.scene.add(this.mountainGroup);
  }

  makeVegetation() {
    const spots = { baobab: [], acacia: [], miombo: [], palm: [], tuft: [], rock: [] };
    const biome = this.layout?.biome || 'valley';
    const hills = this.layout?.hills || [HILL];
    reseed(2024 + (this.mapSeed || 0));
    const clear = (x, z, pad) => roadDist(x, z, this.layout) > ROAD_HALF_WIDTH + pad
      && riverDist(x, z, this.layout) > RIVER_HALF_WIDTH + pad * 0.7;
    // Height is sampled once: it never changes and heightAt() is the most
    // expensive part of re-placing the vegetation.
    const add = (kind, x, z, s) => spots[kind].push({ x, z, y: heightAt(x, z, this.layout) - 0.04, s, r: rnd() * Math.PI * 2, keep: rnd() });
    for (const [x, z, s] of [[18.5, 8, 1.25], [1, 20, 1.0], [-6, 36, 0.9], [57, 40, 1.1], [62, 6, 1]]) {
      if (clear(x, z, 1.0)) add('baobab', x, z, s);
    }
    for (const [x, z] of [[24, 13], [23.4, 14.4], [51, 42], [44, 3], [49, 6]]) {
      if (clear(x, z, 0.8)) add('palm', x, z, 1);
    }
    if (biome === 'delta') {
      for (const [rx, rz] of this.layout.river) {
        if (clear(rx - 3.5, rz + 2, 0.6)) add('palm', rx - 3.5, rz + 2, 0.95 + rnd() * 0.2);
      }
    }
    const acaciaRate = biome === 'plains' ? 0.36 : 0.22;
    for (let i = 0, n = Math.round(1800 * this.vegScale); i < n; i++) {
      const x = -45 + rnd() * 145;
      const z = -50 + rnd() * 122;
      if (!clear(x, z, 1.2)) continue;
      const inside = x > 0 && x < MAP_W && z > 0 && z < MAP_H;
      const hill = hills.some((hl) => Math.hypot(x - hl.x, z - hl.z) < hl.r + 2);
      if (inside && !hill && rnd() > (biome === 'highlands' ? 0.14 : 0.1)) continue;
      if (!inside && noise(x * 0.12, z * 0.12) < 0.45) continue;
      add(rnd() < acaciaRate ? 'acacia' : 'miombo', x, z, 0.55 + rnd() * 0.65);
    }
    for (let i = 0, n = Math.round(5200 * this.vegScale); i < n; i++) {
      const x = -12 + rnd() * 80;
      const z = -12 + rnd() * 66;
      if (clear(x, z, 0.4)) add('tuft', x, z, 0.7 + rnd() * 0.7);
    }
    for (const hl of hills) {
      for (let i = 0; i < Math.round(90 / hills.length); i++) {
        const a = rnd() * 7;
        const d = rnd() * hl.r;
        add('rock', hl.x + Math.cos(a) * d, hl.z + Math.sin(a) * d, 0.6 + rnd() * 1.8);
      }
    }
    this.vegTiles = new Map();
    this.vegetation = Object.entries(spots).map(([kind, list], i) => {
      // Grass blades are open cones and stay two-sided; trunks and canopies
      // are closed, so they cull their back faces.
      const material = kind === 'tuft' ? FOLIAGE_TWO : FOLIAGE;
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
    const biome = this.layout?.biome || 'valley';
    for (let z = 0; z < MAP_H; z++) {
      for (let x = 0; x < MAP_W; x++) {
        if (terrainAtMap(biome, x, z, this.mapSeed) === T.BRIDGE) tiles.push([x + 0.5, z + 0.5]);
      }
    }
    const k = new Kit();
    for (const [x, z] of tiles) k.box(x, -0.06, z, 1.08, 0.12, 1.08, '#8a6645');
    const line = (this.layout?.roads || ROADS)[1];
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, az] = line[i];
      const [bx, bz] = line[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const nx = (-(bz - az) / len) * 1.05;
      const nz = ((bx - ax) / len) * 1.05;
      for (let t = 0; t < len; t += 0.6) {
        const x = ax + ((bx - ax) * t) / len;
        const z = az + ((bz - az) * t) / len;
        if (riverDist(x, z, this.layout) > RIVER_HALF_WIDTH + 0.5) continue;
        for (const s of [-1, 1]) {
          k.cyl(x + nx * s, -0.7, z + nz * s, 0.05, 0.06, 1.2, '#6e4a2c', 6);
          k.rod([x + nx * s, 0.42, z + nz * s], [x + nx * s + (bx - ax) / len * 0.6, 0.42, z + nz * s + (bz - az) / len * 0.6], 0.035, '#6e4a2c');
        }
      }
    }
    this.bridgeRoadMesh = k.mesh();
    this.scene.add(this.bridgeRoadMesh);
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
    this.smokeMap = map;
    for (let i = 0; i < this.smokeCap; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: '#cfcac4', transparent: true, depthWrite: false }));
      s.visible = false;
      this.scene.add(s);
      this.smoke.push({ sprite: s, t: i / Math.max(1, this.smokeCap) });
    }
    this.chimneys = [];
  }

  // Soft additive warm pools around key village spots that brighten at dusk and night.
  makeLanterns() {
    const map = this.smokeMap;
    for (let i = 0; i < 18; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map, color: '#ffb85c', transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending,
      }));
      s.visible = false;
      this.scene.add(s);
      this.lanterns.push(s);
    }
  }

  // Pooled dust/sparkle puff sprites triggered when buildings are placed or completed.
  makeBursts() {
    const map = this.smokeMap;
    for (let i = 0; i < 20; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map, color: '#f0dfc0', transparent: true, opacity: 0, depthWrite: false,
      }));
      s.visible = false;
      this.scene.add(s);
      this.bursts.push({ sprite: s, age: 1, life: 0.75, vx: 0, vy: 0, vz: 0 });
    }
  }

  // Soft low-poly drifting cloud puffs across the horizon sky.
  makeClouds() {
    this.clouds = [];
    this.cloudMat = new THREE.MeshBasicMaterial({
      color: '#ffffff', transparent: true, opacity: 0.42, depthWrite: false, fog: false,
    });
    const puffGeo = new THREE.SphereGeometry(1, 10, 7);
    reseed(707);
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group();
      const puffs = 3 + Math.floor(rnd() * 3);
      for (let p = 0; p < puffs; p++) {
        const m = new THREE.Mesh(puffGeo, this.cloudMat);
        const s = 2.6 + rnd() * 2.4;
        m.scale.set(s * 1.45, s * 0.42, s);
        m.position.set((p - puffs / 2) * 3.1, (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 1.8);
        g.add(m);
      }
      const speed = 0.65 + rnd() * 0.55;
      g.position.set(-40 + rnd() * 140, 23 + rnd() * 8, -32 + rnd() * 68);
      this.scene.add(g);
      this.clouds.push({ group: g, speed });
    }
  }

  // Subtle warm terracotta dust wisps drifting along dirt roads in the dry season.
  makeDust() {
    this.dust = [];
    const map = this.smokeMap;
    reseed(808);
    for (let i = 0; i < 16; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map, color: '#dcb88a', transparent: true, opacity: 0, depthWrite: false,
      }));
      const road = ROADS[i % ROADS.length];
      const idx = Math.floor(rnd() * (road.length - 1));
      const [ax, az] = road[idx];
      const [bx, bz] = road[idx + 1];
      const t = rnd();
      const x = ax + (bx - ax) * t + (rnd() - 0.5) * 1.8;
      const z = az + (bz - az) * t + (rnd() - 0.5) * 1.8;
      s.position.set(x, 0.35, z);
      s.visible = false;
      this.scene.add(s);
      this.dust.push({ sprite: s, baseX: x, baseZ: z, phase: rnd() * 6.28, speed: 0.25 + rnd() * 0.25 });
    }
  }

  // Automatic solar streetlamps lining the main roads once the road is paved.
  makeStreetlamps() {
    this.lampGroup = new THREE.Group();
    this.lampGroup.visible = false;
    this.lampHalos = [];
    const poleGeo = new THREE.CylinderGeometry(0.035, 0.055, 2.2, 6);
    const armGeo = new THREE.BoxGeometry(0.45, 0.05, 0.06);
    const capGeo = new THREE.BoxGeometry(0.32, 0.04, 0.24);
    const bulbGeo = new THREE.SphereGeometry(0.09, 6, 5);
    const poleMat = new THREE.MeshStandardMaterial({ color: '#454a50', roughness: 0.36, metalness: 0.74 });
    const panelMat = new THREE.MeshStandardMaterial({ color: '#1c3566', roughness: 0.14, metalness: 0.28 });
    this.lampBulbMat = new THREE.MeshStandardMaterial({ color: '#ffe4a8', emissive: '#ffcf70', emissiveIntensity: 0, roughness: 0.25 });
    const map = this.smokeMap;
    for (const line of this.layout?.roads || ROADS) {
      let side = 1;
      for (let i = 0; i < line.length - 1; i++) {
        const [ax, az] = line[i];
        const [bx, bz] = line[i + 1];
        const len = Math.hypot(bx - ax, bz - az);
        const nx = -(bz - az) / len;
        const nz = (bx - ax) / len;
        for (let t = 3; t < len - 1; t += 6.5) {
          const x = ax + ((bx - ax) * t) / len;
          const z = az + ((bz - az) * t) / len;
          if (x < 1 || x > MAP_W - 1 || z < 1 || z > MAP_H - 1) continue;
          if (riverDist(x, z, this.layout) < RIVER_HALF_WIDTH + 1.4) continue;
          const lx = x + nx * 1.45 * side;
          const lz = z + nz * 1.45 * side;
          const y = heightAt(lx, lz, this.layout);
          const g = new THREE.Group();
          g.position.set(lx, y, lz);
          g.rotation.y = Math.atan2(-(bx - ax), bz - az) + (side > 0 ? Math.PI : 0);
          const pole = new THREE.Mesh(poleGeo, poleMat);
          pole.position.y = 1.1;
          const arm = new THREE.Mesh(armGeo, poleMat);
          arm.position.set(0, 2.15, 0.18);
          const cap = new THREE.Mesh(capGeo, panelMat);
          cap.position.set(0, 2.26, 0.04);
          cap.rotation.x = 0.25;
          const bulb = new THREE.Mesh(bulbGeo, this.lampBulbMat);
          bulb.position.set(0, 2.08, 0.36);
          g.add(pole, arm, cap, bulb);
          this.lampGroup.add(g);
          const halo = new THREE.Sprite(new THREE.SpriteMaterial({
            map, color: '#ffcf7a', transparent: true, opacity: 0, depthWrite: false,
            blending: THREE.AdditiveBlending,
          }));
          halo.position.set(lx, y + 2.05, lz);
          halo.scale.setScalar(2.9);
          halo.visible = false;
          this.lampGroup.add(halo);
          this.lampHalos.push(halo);
          side = -side;
        }
      }
    }
    this.scene.add(this.lampGroup);
  }

  // Roadside wooden welcome signpost showing the player's custom village name.
  makeWelcomeSign() {
    this.signGroup = new THREE.Group();
    const x = 23.2;
    const z = 28.4;
    const y = heightAt(x, z, this.layout);
    this.signGroup.position.set(x, y, z);
    this.signGroup.rotation.y = 0.4;
    const postMat = new THREE.MeshStandardMaterial({ color: '#6b4a30', roughness: 0.85, metalness: 0.04 });
    const postGeo = new THREE.CylinderGeometry(0.06, 0.075, 1.35, 6);
    for (const px of [-0.95, 0.95]) {
      const p = new THREE.Mesh(postGeo, postMat);
      p.position.set(px, 0.65, 0);
      this.signGroup.add(p);
    }
    const boardGeo = new THREE.BoxGeometry(2.35, 0.85, 0.08);
    const board = new THREE.Mesh(boardGeo, new THREE.MeshStandardMaterial({ color: '#4f3522', roughness: 0.82, metalness: 0.04 }));
    board.position.set(0, 1.25, 0);
    this.signGroup.add(board);

    this.signCanvas = document.createElement('canvas');
    this.signCanvas.width = 512;
    this.signCanvas.height = 192;
    this.signTex = new THREE.CanvasTexture(this.signCanvas);
    this.signTex.colorSpace = THREE.SRGBColorSpace;
    const faceMat = new THREE.MeshStandardMaterial({ map: this.signTex, roughness: 0.65, metalness: 0.04 });
    const faceGeo = new THREE.PlaneGeometry(2.22, 0.74);
    const front = new THREE.Mesh(faceGeo, faceMat);
    front.position.set(0, 1.25, 0.045);
    const back = new THREE.Mesh(faceGeo, faceMat);
    back.position.set(0, 1.25, -0.045);
    back.rotation.y = Math.PI;
    this.signGroup.add(front, back);
    this.signName = '';
    this.scene.add(this.signGroup);
    this.setVillageName('M’mudzi');
  }

  setVillageName(name) {
    const clean = String(name || 'M’mudzi').trim().slice(0, 22) || 'M’mudzi';
    if (clean === this.signName || !this.signCanvas) return;
    this.signName = clean;
    const g = this.signCanvas.getContext('2d');
    g.fillStyle = '#efe5cf';
    g.fillRect(0, 0, 512, 192);
    // Subtle Malawi flag accent bands along top edge.
    g.fillStyle = '#1d1d1f'; g.fillRect(0, 0, 512, 14);
    g.fillStyle = '#c8102e'; g.fillRect(0, 14, 512, 14);
    g.fillStyle = '#2e7d32'; g.fillRect(0, 28, 512, 14);
    g.fillStyle = '#5c3c24';
    g.font = '600 28px -apple-system, BlinkMacSystemFont, sans-serif';
    g.textAlign = 'center';
    g.fillText('WELCOME TO', 256, 86);
    g.fillStyle = '#221810';
    g.font = '700 52px -apple-system, BlinkMacSystemFont, sans-serif';
    g.fillText(clean, 256, 146);
    g.strokeStyle = '#6b4a30';
    g.lineWidth = 8;
    g.strokeRect(4, 4, 504, 184);
    this.signTex.needsUpdate = true;
  }

  // Festive colorful bunting draped over market/plaza/hall during April & July celebrations.
  makeBunting() {
    this.buntingGroup = new THREE.Group();
    this.buntingKey = '';
    this.buntingColors = ['#ff453a', '#ffd60a', '#30d158', '#0a84ff', '#ff9f0a'];
    this.buntingFlagGeo = new THREE.ConeGeometry(0.18, 0.36, 3);
    this.buntingFlagGeo.rotateX(Math.PI);
    this.buntingMats = this.buntingColors.map((c) => new THREE.MeshBasicMaterial({ color: c }));
    this.buntingGroup.visible = false;
    this.scene.add(this.buntingGroup);
  }

  syncBunting(state) {
    const activeFest = state.festivalYear === state.year && state.festivalMonth === state.month;
    const festival = state.month === 3 || state.month === 6 || activeFest || (state.matchActive || 0) > 0;
    if (!festival) {
      this.buntingGroup.visible = false;
      this.buntingKey = '';
      return;
    }
    const spots = state.buildings.filter((b) => b.progress >= 1
      && (b.type === 'market' || b.type === 'stalls' || b.type === 'plaza' || b.type === 'hall' || b.type === 'pitch' || b.type === 'arch' || b.type === 'gazebo'));
    const key = `${state.month}|${activeFest ? 1 : 0}|${state.matchActive || 0}|${spots.map((b) => `${b.id}:${b.x}:${b.z}:${b.rot || 0}`).join(',')}`;
    if (key === this.buntingKey) return;
    this.buntingKey = key;
    this.buntingGroup.clear();
    this.buntingGroup.visible = spots.length > 0;
    for (const b of spots) {
      const fp = footprint(b.type, b.rot);
      if (!fp) continue;
      const cx = b.x + fp.w / 2;
      const cz = b.z + fp.h / 2;
      const baseY = heightAt(cx, cz, this.layout) + 2.55;
      const span = Math.max(2.6, fp.w * 0.85);
      const flags = 7;
      for (let i = 0; i < flags; i++) {
        const f = i / (flags - 1);
        const fx = cx - span / 2 + span * f;
        const sag = Math.sin(f * Math.PI) * 0.45;
        const mesh = new THREE.Mesh(this.buntingFlagGeo, this.buntingMats[i % this.buntingMats.length]);
        mesh.position.set(fx, baseY - sag, cz);
        this.buntingGroup.add(mesh);
      }
    }
  }

  // 3D Football for live matches & evening festival bonfire props.
  makeMatchProps() {
    const ballGeo = new THREE.SphereGeometry(0.17, 10, 8);
    const ballMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.42, metalness: 0.05 });
    this.ball = new THREE.Mesh(ballGeo, ballMat);
    this.ball.castShadow = true;
    this.ball.visible = false;
    this.scene.add(this.ball);

    this.bonfireGroup = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#7a7066', roughness: 0.9 });
    const stoneGeo = new THREE.DodecahedronGeometry(0.14, 0);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const s = new THREE.Mesh(stoneGeo, stoneMat);
      s.position.set(Math.cos(a) * 0.48, 0.08, Math.sin(a) * 0.48);
      this.bonfireGroup.add(s);
    }
    const logGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.72, 6);
    const logMat = new THREE.MeshStandardMaterial({ color: '#4d321d', roughness: 0.9 });
    for (let i = 0; i < 4; i++) {
      const l = new THREE.Mesh(logGeo, logMat);
      l.rotation.z = Math.PI / 2 - 0.35;
      l.rotation.y = (i / 4) * Math.PI * 2;
      l.position.y = 0.16;
      this.bonfireGroup.add(l);
    }
    const flameGeo = new THREE.ConeGeometry(0.24, 0.65, 6);
    const flameMatA = new THREE.MeshBasicMaterial({ color: '#ff7b1c', transparent: true, opacity: 0.92 });
    const flameMatB = new THREE.MeshBasicMaterial({ color: '#ffd94a', transparent: true, opacity: 0.95 });
    const flameA = new THREE.Mesh(flameGeo, flameMatA);
    flameA.position.y = 0.42;
    const flameB = new THREE.Mesh(flameGeo, flameMatB);
    flameB.position.set(0.05, 0.46, -0.04);
    flameB.scale.set(0.65, 0.85, 0.65);
    this.bonfireFlames = [flameA, flameB];
    this.bonfireGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.smokeMap, color: '#ffa94d', transparent: true, opacity: 0.45, depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    this.bonfireGlow.position.y = 0.6;
    this.bonfireGlow.scale.setScalar(3.6);
    this.bonfireGroup.add(flameA, flameB, this.bonfireGlow);
    this.bonfireGroup.visible = false;
    this.scene.add(this.bonfireGroup);
  }

  rebuildCanoePts() {
    const river = this.layout?.river || RIVER;
    this.canoePts = [];
    let total = 0;
    for (let i = 0; i < river.length - 1; i++) {
      const [ax, az] = river[i];
      const [bx, bz] = river[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      this.canoePts.push({ ax, az, bx, bz, len, start: total });
      total += len;
    }
    this.canoeLen = Math.max(1, total);
  }

  // Handcrafted wooden dugout canoes drifting gently along the river polyline.
  makeCanoes() {
    this.canoes = [];
    this.rebuildCanoePts();
    const hullMat = new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.82, metalness: 0.05 });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#8a623c', roughness: 0.78, metalness: 0.05 });
    const personMat = new THREE.MeshStandardMaterial({ color: '#2b4a68', roughness: 0.75, metalness: 0.04 });
    const wakeMat = new THREE.MeshBasicMaterial({ color: '#e6f5ff', transparent: true, opacity: 0.34, depthWrite: false });
    const hullGeo = new THREE.CylinderGeometry(0.16, 0.14, 1.45, 7);
    hullGeo.rotateZ(Math.PI / 2);
    hullGeo.scale(1, 0.65, 1.25);
    const bodyGeo = new THREE.CylinderGeometry(0.08, 0.11, 0.36, 6);
    const headGeo = new THREE.SphereGeometry(0.075, 6, 5);
    const wakeGeo = new THREE.PlaneGeometry(1.1, 0.42);
    wakeGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const hull = new THREE.Mesh(hullGeo, hullMat);
      hull.position.y = 0.06;
      const bow = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 6), rimMat);
      bow.rotation.z = -Math.PI / 2;
      bow.position.set(0.84, 0.09, 0);
      const stern = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.32, 6), rimMat);
      stern.rotation.z = Math.PI / 2;
      stern.position.set(-0.82, 0.09, 0);
      const torso = new THREE.Mesh(bodyGeo, personMat);
      torso.position.set(-0.1, 0.28, 0);
      const head = new THREE.Mesh(headGeo, hullMat);
      head.position.set(-0.1, 0.52, 0);
      const wake = new THREE.Mesh(wakeGeo, wakeMat);
      wake.position.set(-0.92, 0.02, 0);
      g.add(hull, bow, stern, torso, head, wake);
      this.scene.add(g);
      this.canoes.push({
        group: g,
        t: 0.22 + i * 0.24,
        dir: i % 2 ? -1 : 1,
        speed: 0.022 + i * 0.005,
        lane: (i - 1) * 0.58,
        phase: i * 2.1,
      });
    }
  }

  sampleRiver(t) {
    const d = Math.max(0.05, Math.min(0.95, t)) * this.canoeLen;
    let seg = this.canoePts[0];
    for (const s of this.canoePts) {
      if (d >= s.start && d <= s.start + s.len) { seg = s; break; }
    }
    const f = Math.max(0, Math.min(1, (d - seg.start) / Math.max(0.01, seg.len)));
    const dx = seg.bx - seg.ax;
    const dz = seg.bz - seg.az;
    const len = Math.max(0.01, seg.len);
    return {
      x: seg.ax + dx * f,
      z: seg.az + dz * f,
      tx: dx / len,
      tz: dz / len,
    };
  }

  // Soaring daytime birds gently circling the hills and sky.
  makeBirds() {
    this.birds = [];
    const mat = new THREE.MeshBasicMaterial({ color: '#2b2d30', side: THREE.DoubleSide });
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, -0.06,  0.42, 0.04, 0.14,  0.14, 0, 0.12,
    ], 3));
    wingGeo.computeVertexNormals();
    for (let i = 0; i < 7; i++) {
      const g = new THREE.Group();
      const left = new THREE.Mesh(wingGeo, mat);
      const right = new THREE.Mesh(wingGeo, mat);
      right.scale.x = -1;
      g.add(left, right);
      this.scene.add(g);
      const aroundHill = i < 4;
      this.birds.push({
        group: g, left, right,
        cx: aroundHill ? HILL.x + 8 : 28 + (i % 3) * 5,
        cz: aroundHill ? HILL.z + 9 : 22 + (i % 2) * 8,
        r: 7 + (i % 4) * 3.5,
        y: (aroundHill ? 14.5 : 13) + (i % 3) * 1.8,
        speed: 0.14 + (i % 3) * 0.045,
        phase: (i / 7) * Math.PI * 2,
        flapSpeed: 3.2 + (i % 3) * 0.9,
      });
    }
  }

  rebuildFireflySpots() {
    if (!this.fireflies) return;
    const count = 42;
    const attr = this.fireflies.geometry.attributes.position;
    const arr = attr.array;
    this.fireflyMeta = [];
    for (let i = 0; i < count; i++) {
      let x, z;
      if (i < 24) {
        const s = this.sampleRiver(0.14 + (i / 24) * 0.72);
        const side = i % 2 ? 1 : -1;
        x = s.x - s.tz * side * (2.2 + (i % 3) * 1.1);
        z = s.z + s.tx * side * (2.2 + (i % 3) * 1.1);
      } else {
        x = 6 + ((i * 7.3) % 34);
        z = 16 + ((i * 5.9) % 24);
      }
      const y = heightAt(x, z, this.layout) + 0.55 + (i % 4) * 0.28;
      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = z;
      this.fireflyMeta.push({ baseX: x, baseY: y, baseZ: z, phase: i * 1.37, speed: 0.7 + (i % 5) * 0.18 });
    }
    attr.needsUpdate = true;
  }

  // Glowing golden-green fireflies drifting near riverbanks and fields at dusk/night.
  makeFireflies() {
    const count = 42;
    const positions = new Float32Array(count * 3);
    this.fireflyMeta = [];
    for (let i = 0; i < count; i++) {
      let x, z;
      if (i < 24) {
        const s = this.sampleRiver(0.14 + (i / 24) * 0.72);
        const side = i % 2 ? 1 : -1;
        x = s.x - s.tz * side * (2.2 + (i % 3) * 1.1);
        z = s.z + s.tx * side * (2.2 + (i % 3) * 1.1);
      } else {
        x = 6 + ((i * 7.3) % 34);
        z = 16 + ((i * 5.9) % 24);
      }
      const y = heightAt(x, z, this.layout) + 0.55 + (i % 4) * 0.28;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      this.fireflyMeta.push({ baseX: x, baseY: y, baseZ: z, phase: i * 1.37, speed: 0.7 + (i % 5) * 0.18 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const c = document.createElement('canvas');
    c.width = 32; c.height = 32;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 16);
    g.addColorStop(0, 'rgba(255, 248, 160, 1)');
    g.addColorStop(0.4, 'rgba(190, 255, 110, 0.75)');
    g.addColorStop(1, 'rgba(150, 255, 90, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    this.fireflyMat = new THREE.PointsMaterial({
      map: new THREE.CanvasTexture(c),
      size: 0.62,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.fireflies = new THREE.Points(geo, this.fireflyMat);
    this.fireflies.visible = false;
    this.scene.add(this.fireflies);
  }

  // Twinkling night sky stars and a serene rising moon arc.
  makeNightSky() {
    const count = 170;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = hash(i, 1.3) * Math.PI * 2;
      const elev = 0.22 + hash(i, 5.7) * 0.72;
      const r = 138 + hash(i, 9.1) * 18;
      positions[i * 3] = Math.cos(a) * Math.cos(elev) * r;
      positions[i * 3 + 1] = 18 + Math.sin(elev) * r * 0.62;
      positions[i * 3 + 2] = Math.sin(a) * Math.cos(elev) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.starMat = new THREE.PointsMaterial({
      color: '#f2f7ff',
      size: 1.5,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.stars.visible = false;
    this.scene.add(this.stars);

    const mc = document.createElement('canvas');
    mc.width = 128; mc.height = 128;
    const mctx = mc.getContext('2d');
    const mg = mctx.createRadialGradient(64, 64, 14, 64, 64, 62);
    mg.addColorStop(0, 'rgba(255, 250, 224, 1)');
    mg.addColorStop(0.28, 'rgba(255, 245, 200, 0.92)');
    mg.addColorStop(0.36, 'rgba(220, 232, 255, 0.26)');
    mg.addColorStop(1, 'rgba(200, 220, 255, 0)');
    mctx.fillStyle = mg;
    mctx.fillRect(0, 0, 128, 128);
    this.moonMat = new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(mc),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.moon = new THREE.Sprite(this.moonMat);
    this.moon.scale.setScalar(18);
    this.moon.visible = false;
    this.scene.add(this.moon);
  }

  // Glowing charcoal roasting-maize mbaula braziers lit near markets & plazas at dusk/night.
  makeBraziers() {
    this.braziers = [];
    const potGeo = new THREE.CylinderGeometry(0.14, 0.1, 0.2, 8);
    const coalGeo = new THREE.CylinderGeometry(0.125, 0.125, 0.04, 8);
    const cobGeo = new THREE.CylinderGeometry(0.025, 0.03, 0.11, 6);
    cobGeo.rotateZ(Math.PI / 2);
    const potMat = new THREE.MeshStandardMaterial({ color: '#3b3f44', roughness: 0.78, metalness: 0.45 });
    const cobMat = new THREE.MeshStandardMaterial({ color: '#f2c13a', roughness: 0.55, metalness: 0.05 });
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const pot = new THREE.Mesh(potGeo, potMat);
      pot.position.y = 0.1;
      const coalMat = new THREE.MeshBasicMaterial({ color: '#ff6d1f' });
      const coal = new THREE.Mesh(coalGeo, coalMat);
      coal.position.y = 0.2;
      const cob1 = new THREE.Mesh(cobGeo, cobMat);
      cob1.position.set(-0.03, 0.24, 0.03);
      cob1.rotation.y = 0.35;
      const cob2 = new THREE.Mesh(cobGeo, cobMat);
      cob2.position.set(0.04, 0.24, -0.04);
      cob2.rotation.y = -0.4;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.lanterns[0]?.material.map || null,
        color: '#ff8a2a',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }));
      glow.position.y = 0.35;
      glow.scale.setScalar(1.9);
      g.add(pot, coal, cob1, cob2, glow);
      g.visible = false;
      this.scene.add(g);
      this.braziers.push({ group: g, coal, glow });
    }
  }

  burst(x, z, color = '#f0dfc0') {
    let spawned = 0;
    const baseY = heightAt(x, z, this.layout) + 0.35;
    for (const p of this.bursts) {
      if (p.age < p.life) continue;
      const a = (spawned / 6) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 1.2 + Math.random() * 1.1;
      p.age = 0;
      p.life = 0.55 + Math.random() * 0.25;
      p.vx = Math.cos(a) * spd;
      p.vz = Math.sin(a) * spd;
      p.vy = 0.9 + Math.random() * 0.8;
      p.sprite.position.set(x, baseY, z);
      p.sprite.scale.setScalar(0.35);
      p.sprite.material.color.set(color);
      p.sprite.material.opacity = 0.7;
      p.sprite.visible = true;
      spawned += 1;
      if (spawned >= 6) break;
    }
  }

  // Spring-easing shockwave ring & glowing shell pulse on placement, upgrade, or completion.
  makePopRings() {
    const ringGeo = new THREE.RingGeometry(0.76, 1, 40);
    ringGeo.rotateX(-Math.PI / 2);
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 6; i++) {
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
        color: '#52e06a', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
      }));
      const shell = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({
        color: '#ffffff', transparent: true, opacity: 0, depthWrite: false,
      }));
      ring.visible = false;
      shell.visible = false;
      this.scene.add(ring, shell);
      this.popRings.push({ ring, shell, age: 1, life: 0.55, w: 3, h: 3 });
    }
  }

  pulse(x, z, w = 3, h = 3, color = '#52e06a') {
    if (!this.popRings?.length) return;
    const slot = this.popRings.find((p) => p.age >= p.life) || this.popRings[0];
    slot.age = 0;
    slot.life = 0.55;
    slot.w = w;
    slot.h = h;
    const cx = x + w / 2;
    const cz = z + h / 2;
    const y = heightAt(cx, cz, this.layout);
    slot.ring.position.set(cx, y + 0.14, cz);
    slot.ring.scale.setScalar(Math.max(w, h) * 0.45);
    slot.ring.material.color.set(color);
    slot.ring.material.opacity = 0.85;
    slot.ring.visible = true;
    slot.shell.position.set(cx, y + 0.6, cz);
    slot.shell.scale.set(w * 0.92, 0.4, h * 0.92);
    slot.shell.material.color.set(color);
    slot.shell.material.opacity = 0.28;
    slot.shell.visible = true;
  }

  // SimCity BuildIt–style Data View lenses highlighting service coverage & home status.
  setLens(lens, state) {
    this.lens = lens || null;
    this.lensKey = '';
    this.lensGroup.visible = Boolean(this.lens);
    if (this.lens && state) this.syncLens(state);
    else this.lensGroup.clear();
  }

  syncLens(state) {
    if (!this.lens || !state) {
      if (this.lensGroup) this.lensGroup.visible = false;
      return;
    }
    const key = `${this.lens}|${state.month}|${state.power ? 1 : 0}|${state.buildings.map((b) => `${b.id}:${b.type}:${b.rot || 0}:${b.progress >= 1 ? 1 : 0}:${b.broken ? 1 : 0}`).join(',')}`;
    if (key === this.lensKey) return;
    this.lensKey = key;
    this.lensGroup.clear();
    this.lensGroup.visible = true;
    const lens = this.lens;
    const groups = lens === 'happiness'
      ? ['water', 'sanitation', 'health', 'education', 'security']
      : [lens];
    const discMat = this.lensMats[lens] || this.lensMats.water;
    const edgeMat = this.lensMats[`${lens}Edge`] || this.lensMats.waterEdge;
    for (const b of state.buildings) {
      if (b.progress < 1) continue;
      const d = BUILDINGS[b.type] || MATERIAL_BUILDINGS[b.type];
      if (!d) continue;
      const fp = footprint(b.type, b.rot);
      const cx = b.x + fp.w / 2;
      const cz = b.z + fp.h / 2;
      // Service coverage discs for matching active service buildings.
      const r = COVERAGE[b.type];
      if (r && !b.broken && !(d.needsPower && !state.power)) {
        const matches = groups.some((g) => SERVICE_GROUPS[g]?.includes(b.type));
        if (matches) {
          const disc = new THREE.Mesh(this.lensDiscGeo, discMat);
          disc.position.set(cx, 0.06, cz);
          disc.scale.setScalar(r);
          const edge = new THREE.Mesh(this.lensRingGeo, edgeMat);
          edge.position.set(cx, 0.08, cz);
          edge.scale.setScalar(r);
          this.lensGroup.add(disc, edge);
        }
      }
      // Color-coded footprint pads under finished residential buildings.
      if (d.housing) {
        let level = 'bad';
        if (lens === 'happiness') {
          const st = homeStatus(state, b);
          level = !st ? 'bad' : st.happiness >= 70 ? 'good' : st.happiness >= 45 ? 'mid' : 'bad';
        } else {
          const val = coverageAt(state, cx, cz, lens);
          level = val >= 0.65 ? 'good' : val >= 0.3 ? 'mid' : 'bad';
        }
        const pad = new THREE.Mesh(this.lensPadGeo, this.lensMats[level]);
        pad.position.set(cx, 0.11, cz);
        pad.scale.set(fp.w + 0.55, 1, fp.h + 0.55);
        this.lensGroup.add(pad);
      }
    }
  }

  makeGhost() {
    this.ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 0.35, 1), new THREE.MeshBasicMaterial({ color: '#52e06a', transparent: true, opacity: 0.45, depthWrite: false }));
    this.ghost.visible = false;
    this.ghostArrow = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.72, 3), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false }));
    this.ghostArrow.rotation.x = Math.PI / 2;
    this.ghostArrow.visible = false;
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
    this.scene.add(this.ghost, this.ghostArrow, this.grid, this.select);
  }

  setCoverRing(type, cx, cz) {
    const group = Object.entries(SERVICE_GROUPS).find(([, list]) => list.includes(type))?.[0];
    const color = { water: '#4aa3e0', sanitation: '#b7d76a', health: '#e0574a',
      education: '#8fdc5a', security: '#f0c53a', commerce: '#e3a84a' }[group] || '#4aa3e0';
    this.coverRing.material.color.set(color);
    this.coverRing.position.set(cx, 0.09, cz);
    this.coverRing.scale.setScalar(COVERAGE[type]);
    this.coverRing.visible = true;
    this.coverFill.material.color.set(color);
    this.coverFill.position.set(cx, 0.07, cz);
    this.coverFill.scale.setScalar(COVERAGE[type]);
    this.coverFill.visible = true;
  }

  hideCoverRing() {
    this.coverRing.visible = false;
    this.coverFill.visible = false;
  }

  showGhost(type, x, z, ok, rot = 0) {
    this.grid.visible = Boolean(type);
    this.ghost.visible = Boolean(type) && x !== null;
    const isRoad = Boolean(type && ROAD_DEFS[type]);
    const r = isRoad ? 0 : ((rot || 0) & 3);
    const fp = type ? (ROAD_DEFS[type] || footprint(type, r)) : null;
    this.ghostCover = Boolean(type && x !== null && COVERAGE[type]);
    if (this.ghostCover && fp) {
      this.setCoverRing(type, x + fp.w / 2, z + fp.h / 2);
    } else this.hideCoverRing();
    if (!this.ghost.visible || !fp) {
      this.ghostArrow.visible = false;
      return;
    }
    const cx = x + fp.w / 2;
    const cz = z + fp.h / 2;
    this.ghost.scale.set(fp.w, 1, fp.h);
    this.ghost.position.set(cx, 0.2, cz);
    this.ghostArrow.visible = !isRoad;
    if (!isRoad) {
      const ry = r * (Math.PI / 2);
      const fwd = Math.max(fp.w, fp.h) * 0.5 + 0.42;
      this.ghostArrow.position.set(cx + Math.sin(ry) * fwd, 0.28, cz + Math.cos(ry) * fwd);
      this.ghostArrow.rotation.set(Math.PI / 2, 0, -ry);
    }
    if (this.ghostOk !== ok) {
      this.ghostOk = ok;
      this.ghost.material.color.set(ok ? '#52e06a' : '#ff4a3a');
    }
  }

  showSelection(b) {
    this.select.visible = Boolean(b);
    if (b && COVERAGE[b.type]) {
      const fp = footprint(b.type, b.rot);
      this.setCoverRing(b.type, b.x + fp.w / 2, b.z + fp.h / 2);
    } else if (!this.ghostCover) this.hideCoverRing();
    if (!b) return;
    const fp = footprint(b.type, b.rot);
    this.select.scale.set(fp.w, 1, fp.h);
    this.select.position.set(b.x + fp.w / 2, 0.12, b.z + fp.h / 2);
  }

  // Brings meshes in line with the simulation state.
  // Reconciles the scene with the state. `budget` caps how many milliseconds
  // this call may spend building models and merging chunks: a saved village of
  // two hundred buildings used to be assembled in one frame, which is a second
  // and a half of frozen picture on a phone. Whatever is left over happens on
  // the following frames, so the village fills in instead of hanging.
  // Returns true while there is still work pending.
  sync(state, { budget = 12 } = {}) {
    if (state.biome || state.mapSeed) this.setGeography(state.biome || 'valley', state.mapSeed || 0);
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
        cone.position.set(p.x, heightAt(p.x, p.z, this.layout) + 1.0, p.z);
        this.pinGroup.add(cone);
      }
    }
    const seen = new Set();
    const added = [];
    let removed = 0;
    let pending = 0;
    this.chimneys = [];
    this.lanternSpots = [];
    this.brazierSpots = [];
    const homesteadKey = `${(state.orchard || []).map((t) => t.kind).join(',')}|${(state.pets || []).join(',')}`;
    for (const b of state.buildings) {
      seen.add(b.id);
      const fp = footprint(b.type, b.rot);
      // Construction progress only matters at quarter steps: rebuilding on every
      // tick of the bar would re-merge the chunk over and over.
      const extra = b.type === 'homestead' ? `:${homesteadKey}` : '';
      const key = `${b.type}:${b.x},${b.z}:${b.rot || 0}:${b.broken}:${b.progress >= 1 ? 1 : Math.floor(b.progress * 4) / 8}${extra}`;
      const prevEntry = this.batch.buildings.get(b.id);
      const known = this.batch.has(b.id, key, b);
      if (!known && spent() > budget) {
        // Out of time for this frame: the model follows on the next one.
        pending += 1;
        continue;
      }
      if (!known) {
        const group = createModel(b, state);
        this.batch.set(b.id, key, b, group, b.x + fp.w / 2, b.z + fp.h / 2);
        if (b.progress >= 1 || prevEntry) added.push(b);
        if (prevEntry && (prevEntry.x !== b.x || prevEntry.z !== b.z)) removed += 1;
      }
      if (b.type === 'field' && spent() <= budget) this.syncCrop(b);
      if (b.progress >= 1) {
        const cx = b.x + fp.w / 2;
        const cz = b.z + fp.h / 2;
        const at = (x, y, z) => this.chimneys.push([cx + x, y, cz + z]);
        if (b.type === 'kiln' && !rainy) { at(-1.0, 2.0, -0.5); at(0.1, 2.0, -0.5); }
        if (b.type === 'hut' && b.id % 2) at(0.75, 0.25, 1.08);
        if (b.type === 'homestead') at(-0.88, 0.25, 0.72);
        if (b.type === 'factory') at(2.4, 3.5, -1.9);
        if (this.brazierSpots.length < 6
          && (b.type === 'stalls' || b.type === 'market' || b.type === 'plaza' || b.type === 'gazebo' || b.type === 'homestead' || b.type === 'pier')) {
          const bx = cx + fp.w * 0.42;
          const bz = cz + fp.h * 0.42;
          this.brazierSpots.push([bx, heightAt(bx, bz, this.layout), bz]);
        }
        if (this.lanternSpots.length < this.lanterns.length
          && (b.type === 'stalls' || b.type === 'market' || b.type === 'hall' || b.type === 'chigayo'
            || b.type === 'clinic' || b.type === 'plaza' || b.type === 'garden' || b.type === 'homestead'
            || b.type === 'arch' || b.type === 'flowerwalk' || b.type === 'gazebo' || b.type === 'baobabseat'
            || b.type === 'pier' || (b.type === 'brickhouse' && b.id % 2))) {
          this.lanternSpots.push([cx, heightAt(cx, cz, this.layout) + 1.1, cz,
            b.type === 'market' || b.type === 'hall' || b.type === 'plaza' || b.type === 'gazebo' || b.type === 'homestead' ? 4.6 : 3.2]);
        }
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
    const hadDirtyChunks = this.batch.dirty.size > 0;
    const merging = this.batch.flush(changed ? 4 : 2);
    if (hadDirtyChunks || changed || added.length || merging) this.shadowDirty = true;
    const busy = pending > 0 || merging;
    if (!busy) {
      // Layout bookkeeping and the full vegetation pass only make sense once
      // every building is actually in the scene.
      const forest = Math.round(state.forest / 4);
      const layout = `${state.buildings.map((b) => `${b.id}@${b.x},${b.z},${b.rot || 0}`).join()}|${forest}`;
      if (layout !== this.layoutKey) {
        this.layoutKey = layout;
        // A woodland that regrows, or plants freed by a demolition/move, needs the
        // whole pass; a single new building only covers its own footprint.
        const full = this.needFullVegetation || removed || forest !== this.forestKey;
        this.forestKey = forest;
        this.needFullVegetation = false;
        if (full) this.placeVegetation(state);
        else for (const b of added) this.coverFootprint(b);
        this.shadowDirty = true;
      }
    }
    if (this.lens) this.syncLens(state);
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
    if (mesh && mesh.userData.key === key) {
      const fp = footprint(b.type, b.rot);
      mesh.position.set(b.x + fp.w / 2, 0, b.z + fp.h / 2);
      mesh.rotation.y = ((b.rot || 0) & 3) * (Math.PI / 2);
      return;
    }
    if (mesh) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.dispose();
      this.crops.delete(b.id);
      mesh = null;
    }
    if (!stage) return;
    mesh = cropMesh(b.crop, def, FOLIAGE_TWO, this.cropDensity);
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
    const fp = footprint(b.type, b.rot);
    mesh.position.set(b.x + fp.w / 2, 0, b.z + fp.h / 2);
    mesh.rotation.y = ((b.rot || 0) & 3) * (Math.PI / 2);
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
    this.lensKey = '';
    this.lensGroup?.clear();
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

  // Projects a 3D world point to viewport pixel coordinates for floating feedback labels.
  project(x, y, z) {
    this.projVec ??= new THREE.Vector3();
    const v = this.projVec.set(x, y, z).project(this.camera);
    const r = this.viewRect ?? this.renderer.domElement.getBoundingClientRect();
    return {
      x: r.left + (v.x * 0.5 + 0.5) * r.width,
      y: r.top + (-v.y * 0.5 + 0.5) * r.height,
      visible: v.z > -1 && v.z < 1 && v.x > -1.05 && v.x < 1.05 && v.y > -1.05 && v.y < 1.05,
    };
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

  animate(dt, time, state, hour = 11, followTarget = null, matchState = null, speed = 1) {
    const rainy = isRainy(state.month);
    // Downpours come and go during the rainy season.
    const pouring = rainy && Math.sin(time * 0.11) + Math.sin(time * 0.047) > 0.55;
    this.pouring = pouring;
    this.rain.visible = pouring;
    if (pouring) {
      this.rain.position.y -= dt * 14;
      if (this.rain.position.y < -6) this.rain.position.y = 0;
    }

    // Living dawn → midday → golden-hour → serene twilight lighting cycle (with manual sky override).
    const SKY_HOURS = { dawn: 6.1, noon: 12.2, sunset: 17.85, night: 22.0 };
    const effectiveHour = this.skyMode && SKY_HOURS[this.skyMode] !== undefined ? SKY_HOURS[this.skyMode] : hour;
    const h = ((effectiveHour % 24) + 24) % 24;
    const isNight = h >= 19.5 || h < 4.8;
    const isDawn = h >= 4.8 && h < 7.8;
    const isDusk = h >= 16.5 && h < 19.5;
    const nightWeight = isNight ? 1
      : isDawn ? 1 - Math.min(1, (h - 4.8) / 3)
        : isDusk ? Math.min(1, (h - 16.5) / 3)
          : 0;
    const warmWeight = isDawn ? Math.sin(((h - 4.8) / 3) * Math.PI)
      : isDusk ? Math.sin(((h - 16.5) / 3) * Math.PI)
        : 0;

    const k = 1 - Math.exp(-dt * 1.5);
    // Occasional gentle distant lightning flash during heavy rainy-season downpours.
    this.lightningNow = false;
    if (pouring) {
      this.nextLightning -= dt;
      if (this.nextLightning <= 0) {
        this.lightningFlash = 1;
        this.lightningNow = true;
        this.nextLightning = 11 + Math.random() * 18;
      }
    } else {
      this.nextLightning = Math.min(this.nextLightning, 12);
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
    const flash = this.lightningFlash * 1.65;
    const targetSun = (pouring ? 1.25 : 2.45) * (1 - nightWeight * 0.55) + flash;
    this.sun.intensity += (targetSun - this.sun.intensity) * (flash > 0.05 ? 0.55 : k);
    const hemiBase = this.scene.environment ? 1.55 : 1.78;
    this.hemi.intensity += ((hemiBase - nightWeight * 0.65) - this.hemi.intensity) * k;
    if (this.scene.environment) this.scene.environmentIntensity = 0.48 * (1 - nightWeight * 0.65);

    // Cached colours: allocating one per frame was pure GC churn.
    this.skyColor ??= new THREE.Color();
    this.skyNight ??= new THREE.Color('#4a5f78');
    this.skyWarm ??= new THREE.Color('#e8be96');
    this.sunDay ??= new THREE.Color('#ffe8c4');
    this.sunWarm ??= new THREE.Color('#ffaa66');
    this.sunNight ??= new THREE.Color('#9ab8de');

    this.skyColor.set(pouring ? '#8e9ea8' : rainy ? '#b6d2e4' : '#cddbdc');
    if (warmWeight > 0.01 && !pouring) this.skyColor.lerp(this.skyWarm, warmWeight * 0.52);
    if (nightWeight > 0.01) this.skyColor.lerp(this.skyNight, nightWeight * 0.72);
    this.scene.background.lerp(this.skyColor, k);
    this.scene.fog.color.copy(this.scene.background);

    this.sunTargetColor ??= new THREE.Color();
    this.sunTargetColor.copy(this.sunDay);
    if (warmWeight > 0.01) this.sunTargetColor.lerp(this.sunWarm, warmWeight * 0.75);
    if (nightWeight > 0.01) this.sunTargetColor.lerp(this.sunNight, nightWeight * 0.8);
    this.sun.color.lerp(this.sunTargetColor, k);

    // Subtle river shimmer, flowing normal ripples and gentle tide breathing.
    if (this.waterRainy !== rainy) {
      this.waterRainy = rainy;
      this.water.material.color.set(rainy ? '#3b6d75' : '#2e6f82');
      this.water.material.roughness = rainy ? 0.22 : 0.14;
    }
    this.water.position.y = (rainy ? 0.07 : -0.05) + Math.sin(time * 0.9) * 0.014;
    if (this.waterNormal) {
      this.waterNormal.offset.x = (this.waterNormal.offset.x + dt * (rainy ? 0.09 : 0.055)) % 1;
      this.waterNormal.offset.y = (this.waterNormal.offset.y + dt * 0.018) % 1;
    }

    // Gentle wind sway across planted crop meshes.
    const swayAmp = pouring ? 0.036 : 0.018;
    for (const [id, mesh] of this.crops) {
      mesh.rotation.z = Math.sin(time * 1.4 + id * 0.7) * swayAmp;
    }

    // Warm village lantern glows fade in softly at dusk and out at dawn.
    const glow = Math.max(nightWeight, warmWeight * 0.45);
    for (let i = 0; i < this.lanterns.length; i++) {
      const s = this.lanterns[i];
      const spot = this.lanternSpots[i];
      if (!spot || glow < 0.04) { s.visible = false; continue; }
      s.visible = true;
      s.position.set(spot[0], spot[1], spot[2]);
      const pulse = 1 + Math.sin(time * 2.4 + i * 1.7) * 0.06;
      s.scale.setScalar(spot[3] * pulse);
      s.material.opacity = glow * 0.24;
    }

    // Night Market charcoal braziers glow warm orange around markets, plazas & homestead at dusk/night.
    if (this.braziers) {
      const fireOn = glow > 0.14 && !pouring;
      for (let i = 0; i < this.braziers.length; i++) {
        const b = this.braziers[i];
        const spot = this.brazierSpots?.[i];
        if (!fireOn || !spot) { b.group.visible = false; continue; }
        b.group.visible = true;
        b.group.position.set(spot[0], spot[1], spot[2]);
        const flicker = 0.85 + Math.sin(time * 10 + i * 2.3) * 0.15;
        b.glow.scale.setScalar(1.8 * flicker);
        b.glow.material.opacity = glow * 0.36 * flicker;
      }
    }

    // Paved-road solar streetlamps illuminate automatically at dusk and night.
    if (this.lampGroup) {
      this.lampGroup.visible = Boolean(state.paved);
      if (state.paved) {
        const on = glow > 0.05;
        this.lampBulbMat.color.set(on ? '#ffe29e' : '#9aa4ad');
        this.lampBulbMat.emissiveIntensity = on ? glow * 2.2 : 0;
        for (let i = 0; i < this.lampHalos.length; i++) {
          const halo = this.lampHalos[i];
          halo.visible = on;
          if (on) halo.material.opacity = glow * 0.34;
        }
      }
    }

    // Festive bunting gently sways in the breeze during celebrations & matches.
    if (this.buntingGroup) {
      this.syncBunting(state);
      if (this.buntingGroup.visible) {
        this.buntingGroup.children.forEach((flag, idx) => {
          flag.rotation.z = Math.sin(time * 2.2 + idx * 0.6) * 0.14;
        });
      }
    }
    // Live 3D football match ball bounce & harvest/festival bonfire glow.
    if (this.ball) {
      const mActive = Boolean(matchState?.active);
      this.ball.visible = mActive && !pouring;
      if (this.ball.visible) {
        const by = heightAt(matchState.bx, matchState.bz, this.layout) + 0.17 + Math.abs(Math.sin(time * 7.5)) * 0.24;
        this.ball.position.set(matchState.bx, by, matchState.bz);
        this.ball.rotation.x += dt * 7;
        this.ball.rotation.z += dt * 5;
      }
    }
    if (this.bonfireGroup) {
      const activeFest = state.festivalYear === state.year && state.festivalMonth === state.month;
      const festival = state.month === 3 || state.month === 6 || activeFest || (state.matchActive || 0) > 0;
      const fireSpot = festival && !pouring
        ? state.buildings.find((b) => b.progress >= 1 && (b.type === 'plaza' || b.type === 'market' || b.type === 'hall' || b.type === 'gazebo'))
        : null;
      this.bonfireGroup.visible = Boolean(fireSpot) && (nightWeight > 0.08 || warmWeight > 0.15 || activeFest || (state.matchActive || 0) > 0);
      if (this.bonfireGroup.visible && fireSpot) {
        const fp = footprint(fireSpot.type, fireSpot.rot);
        const fx = fireSpot.x + fp.w + 0.6;
        const fz = fireSpot.z + fp.h * 0.5;
        this.bonfireGroup.position.set(fx, heightAt(fx, fz, this.layout), fz);
        this.bonfireFlames.forEach((f, idx) => {
          f.scale.y = (idx ? 0.85 : 1) * (0.9 + Math.sin(time * 11 + idx * 2.1) * 0.22);
          f.rotation.z = Math.sin(time * 8 + idx) * 0.1;
        });
        this.bonfireGlow.material.opacity = 0.28 + Math.sin(time * 9) * 0.1 + nightWeight * 0.22;
      }
    }
    if (state.name && state.name !== this.signName) this.setVillageName(state.name);

    // Drifting sky clouds shift tint with weather and time of day (thinned on low/mobile tiers).
    if (this.clouds) {
      this.cloudMat.opacity = pouring ? 0.55 : rainy ? 0.46 : 0.34;
      this.cloudMat.color.set(pouring ? '#7d8a96' : nightWeight > 0.5 ? '#6d829c' : warmWeight > 0.35 ? '#f5d5ba' : '#ffffff');
      const cloudLimit = this.lowDetail ? 5 : this.clouds.length;
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        const show = i < cloudLimit;
        c.group.visible = show;
        if (!show) continue;
        c.group.position.x += c.speed * (pouring ? 2.1 : 1) * dt;
        if (c.group.position.x > 105) c.group.position.x = -45;
      }
    }

    // Dugout fishing canoes cruising gently along the river.
    if (this.canoes?.length) {
      const hasFishery = state.buildings.some((b) => b.type === 'fishery' && b.progress >= 1);
      const riverY = (rainy ? 0.07 : -0.05) + Math.sin(time * 0.9) * 0.014;
      this.canoes.forEach((c, idx) => {
        const show = idx < 2 || hasFishery;
        c.group.visible = show;
        if (!show) return;
        c.t += c.dir * c.speed * (pouring ? 0.55 : 1) * dt;
        if (c.t > 0.88) { c.t = 0.88; c.dir = -1; }
        if (c.t < 0.14) { c.t = 0.14; c.dir = 1; }
        const s = this.sampleRiver(c.t);
        const nx = -s.tz;
        const nz = s.tx;
        c.group.position.set(
          s.x + nx * c.lane,
          riverY + Math.sin(time * 2.1 + c.phase) * 0.025,
          s.z + nz * c.lane,
        );
        c.group.rotation.y = Math.atan2(-(s.tz * c.dir), s.tx * c.dir);
        c.group.rotation.z = Math.sin(time * 1.7 + c.phase) * 0.035;
      });
    }

    // Soaring daytime birds circling the hills and sky.
    if (this.birds?.length) {
      const showBirds = nightWeight < 0.55 && !pouring;
      for (const b of this.birds) {
        b.group.visible = showBirds;
        if (!showBirds) continue;
        const a = time * b.speed + b.phase;
        const x = b.cx + Math.cos(a) * b.r;
        const z = b.cz + Math.sin(a) * b.r * 0.78;
        b.group.position.set(x, b.y + Math.sin(a * 2.1) * 0.8, z);
        b.group.rotation.y = Math.atan2(-Math.cos(a) * b.r * 0.78, -Math.sin(a) * b.r);
        const flap = Math.sin(time * b.flapSpeed + b.phase) * 0.45;
        b.left.rotation.z = flap;
        b.right.rotation.z = -flap;
      }
    }

    // Glowing fireflies drifting above riverbanks and fields at dusk and night (buffer updated at ~15Hz).
    if (this.fireflies) {
      const ffGlow = Math.max(0, Math.min(1, (nightWeight - 0.15) * 1.4, 1 - (pouring ? 0.85 : 0)));
      const duskBoost = warmWeight > 0.3 ? (warmWeight - 0.3) * 0.8 : 0;
      const level = Math.max(ffGlow, duskBoost) * (pouring ? 0.2 : 1);
      this.fireflies.visible = level > 0.04;
      if (this.fireflies.visible) {
        this.fireflyMat.opacity = level * (0.68 + Math.sin(time * 2.6) * 0.18);
        this.fireflyClock += dt;
        if (this.fireflyClock >= (this.lowDetail ? 0.08 : 0.033)) {
          this.fireflyClock = 0;
          const attr = this.fireflies.geometry.attributes.position;
          const arr = attr.array;
          for (let i = 0; i < this.fireflyMeta.length; i++) {
            const m = this.fireflyMeta[i];
            const p = time * m.speed + m.phase;
            arr[i * 3] = m.baseX + Math.sin(p * 0.9) * 0.65;
            arr[i * 3 + 1] = m.baseY + Math.sin(p * 1.4) * 0.32;
            arr[i * 3 + 2] = m.baseZ + Math.cos(p * 0.75) * 0.65;
          }
          attr.needsUpdate = true;
        }
      }
    }

    // Twinkling stars and rising moon at dusk/night.
    if (this.stars && this.moon) {
      const starLevel = pouring ? 0 : Math.max(0, (nightWeight - 0.18) / 0.82);
      this.stars.visible = starLevel > 0.03;
      this.moon.visible = starLevel > 0.05;
      if (this.stars.visible) {
        this.stars.position.copy(this.controls.target);
        this.starMat.opacity = starLevel * (0.72 + Math.sin(time * 1.9) * 0.12);
      }
      if (this.moon.visible) {
        const arc = h >= 18 ? (h - 18) / 11 : (h + 6) / 11;
        const angle = -0.75 + Math.max(0, Math.min(1, arc)) * 1.5;
        this.moon.position.set(
          this.controls.target.x + Math.sin(angle) * 95,
          36 + Math.cos(angle) * 28,
          this.controls.target.z - 98,
        );
        this.moonMat.opacity = starLevel * 0.92;
      }
    }

    // Subtle dry-season dust drifting across dirt roads.
    if (this.dust) {
      const dusty = !rainy && !pouring && nightWeight < 0.7 && this.vegTier >= 0.35;
      const dustLimit = this.lowDetail ? 6 : this.dust.length;
      for (let i = 0; i < this.dust.length; i++) {
        const d = this.dust[i];
        const show = dusty && i < dustLimit;
        d.sprite.visible = show;
        if (!show) continue;
        const p = (time * d.speed + d.phase) % 6.283;
        d.sprite.position.x = d.baseX + Math.sin(p) * 1.4;
        d.sprite.position.z = d.baseZ + Math.cos(p * 0.7) * 0.8;
        d.sprite.position.y = 0.25 + (Math.sin(p * 2) * 0.5 + 0.5) * 0.55;
        d.sprite.scale.setScalar(1.1 + Math.sin(p) * 0.35);
        d.sprite.material.opacity = (0.5 - Math.abs(Math.sin(p) - 0.5)) * 0.26;
      }
    }

    // Dust bursts from placement & completed construction.
    for (const p of this.bursts) {
      if (p.age >= p.life) continue;
      p.age += dt;
      if (p.age >= p.life) { p.sprite.visible = false; continue; }
      const f = p.age / p.life;
      p.sprite.position.x += p.vx * dt * (1 - f * 0.6);
      p.sprite.position.z += p.vz * dt * (1 - f * 0.6);
      p.sprite.position.y += p.vy * dt * (1 - f * 0.7);
      p.sprite.scale.setScalar(0.35 + f * 1.15);
      p.sprite.material.opacity = (1 - f) * 0.62;
    }

    // Spring-bounce placement & completion pulse rings.
    for (const p of this.popRings) {
      if (p.age >= p.life) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.ring.visible = false;
        p.shell.visible = false;
        continue;
      }
      const f = p.age / p.life;
      const easeOut = 1 - Math.pow(1 - f, 3);
      const base = Math.max(p.w, p.h);
      p.ring.scale.setScalar(base * (0.42 + easeOut * 0.72));
      p.ring.material.opacity = (1 - f) * 0.85;
      const spring = 1 + Math.sin(f * Math.PI * 2) * (1 - f) * 0.18;
      p.shell.scale.set(p.w * spring, 0.4 + easeOut * 1.45, p.h * spring);
      p.shell.position.y = heightAt(p.shell.position.x, p.shell.position.z, this.layout) + p.shell.scale.y * 0.5;
      p.shell.material.opacity = (1 - f) * 0.24;
    }

    if (this.smokeCap <= 0) {
      if (!this.smokeHidden) {
        this.smokeHidden = true;
        for (const p of this.smoke) p.sprite.visible = false;
      }
    } else {
      this.smokeHidden = false;
      for (let i = 0; i < this.smoke.length; i++) {
        const p = this.smoke[i];
        const src = this.chimneys[i % Math.max(1, this.chimneys.length)];
        p.sprite.visible = i < this.smokeCap && Boolean(src);
        if (!p.sprite.visible) continue;
        p.t = (p.t + dt * 0.22) % 1;
        const low = src[1] < 1;
        const rise = low ? 1.1 : 2.4;
        p.sprite.position.set(src[0] + p.t * p.t * 1.4 + Math.sin(i + time) * 0.08, src[1] + p.t * rise, src[2]);
        p.sprite.scale.setScalar((low ? 0.18 : 0.35) + p.t * (low ? 0.6 : 1.4));
        p.sprite.material.opacity = (1 - p.t) * 0.55;
      }
    }

    // Smooth camera focus & rotation damping.
    const camK = 1 - Math.exp(-dt * 7.5);
    if (this.focusGoal) {
      const dx = (this.focusGoal.x - this.controls.target.x) * camK;
      const dz = (this.focusGoal.z - this.controls.target.z) * camK;
      this.controls.target.x += dx;
      this.controls.target.z += dz;
      this.camera.position.x += dx;
      this.camera.position.z += dz;
      if (Math.hypot(this.focusGoal.x - this.controls.target.x, this.focusGoal.z - this.controls.target.z) < 0.08) {
        this.focusGoal = null;
      }
    }
    if (this.followActive && followTarget) {
      const fk = 1 - Math.exp(-dt * 4.2);
      const dist = followTarget.dist || 9;
      const desiredTx = Math.max(2, Math.min(MAP_W - 2, followTarget.x + followTarget.fx * 1.4));
      const desiredTz = Math.max(2, Math.min(MAP_H - 2, followTarget.z + followTarget.fz * 1.4));
      const desiredCx = desiredTx - followTarget.fx * dist;
      const desiredCz = desiredTz - followTarget.fz * dist;
      const desiredCy = Math.max(3.6, heightAt(desiredCx, desiredCz, this.layout) + 4.4);
      this.controls.target.x += (desiredTx - this.controls.target.x) * fk;
      this.controls.target.z += (desiredTz - this.controls.target.z) * fk;
      this.camera.position.x += (desiredCx - this.camera.position.x) * fk;
      this.camera.position.y += (desiredCy - this.camera.position.y) * fk;
      this.camera.position.z += (desiredCz - this.camera.position.z) * fk;
    } else if (this.showcaseOrbit) {
      this.rotVec ??= new THREE.Vector3();
      this.rotAxis ??= new THREE.Vector3(0, 1, 0);
      this.rotVec.copy(this.camera.position).sub(this.controls.target).applyAxisAngle(this.rotAxis, dt * 0.14);
      this.camera.position.copy(this.controls.target).add(this.rotVec);
    }
    if (Math.abs(this.rotateGoal) > 0.002) {
      const stepAngle = this.rotateGoal * camK;
      this.rotateGoal -= stepAngle;
      this.rotVec ??= new THREE.Vector3();
      this.rotAxis ??= new THREE.Vector3(0, 1, 0);
      this.rotVec.copy(this.camera.position).sub(this.controls.target).applyAxisAngle(this.rotAxis, stepAngle);
      this.camera.position.copy(this.controls.target).add(this.rotVec);
    }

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
      this.shadowDirty = true;
    }
    // Shadow maps are re-rendered on a schedule when active or dirty: idle paused scenes
    // skip redundant shadow passes completely.
    if (this.renderer.shadowMap.enabled && (this.shadowDirty || (this.shadowHz > 0 && speed > 0))) {
      this.shadowClock += dt;
      const period = this.shadowHz > 0 ? 1 / this.shadowHz : 0;
      if (this.shadowDirty || this.shadowClock >= period) {
        this.shadowClock = 0;
        this.shadowDirty = false;
        this.renderer.shadowMap.needsUpdate = true;
      }
    }
    this.renderer.render(this.scene, this.camera);
  }
}
