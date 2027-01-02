import { BUILDINGS, MATERIAL_BUILDINGS, COVERAGE, SERVICE_GROUPS, isRainy } from '../sim/data.js';
import { HILL, MAP_H, MAP_W, RIVER, ROADS, distToPolyline, getMapLayout } from '../sim/map.js';

const SERVICE_COLOR = { water: '#4aa3e0', sanitation: '#b7d76a', health: '#e0574a',
  education: '#8fdc5a', security: '#f0c53a', commerce: '#e3a84a' };

const COLORS = { housing: '#e0b46a', farming: '#7fae36', water: '#66c4ff', commerce: '#e2563c', services: '#f4f1e8' };
const hash = (x, z) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// Kept between calls: getContext is cheap but not free, and this runs 5x a second.
let context = null;
let contextCanvas = null;

// The canopy view paints every one of the map's 12,544 tiles, and it used to
// answer "is this near a woodlot?" by scanning every woodlot, for every tile.
// The tiles are cached in an offscreen canvas and the woodlot/kiln influence in
// a bitmap, both rebuilt only when something they depend on changes.
const forestCache = { key: '', canvas: null };
const maskCache = { wood: { key: '', mask: null }, kiln: { key: '', mask: null } };

// A tile mask of everything within `r` of a building's centre, rebuilt only
// when that set of buildings moves.
function maskFor(kind, list, r) {
  const key = list.map((b) => `${b.x},${b.z}`).join(';');
  const slot = maskCache[kind];
  if (slot.key !== key || !slot.mask) {
    slot.key = key;
    slot.mask = new Uint8Array(MAP_W * MAP_H);
    for (const b of list) {
      const d = (BUILDINGS[b.type] || MATERIAL_BUILDINGS[b.type]);
      const cx = b.x + d.w / 2;
      const cz = b.z + d.h / 2;
      for (let z = Math.max(0, Math.floor(cz - r)); z < Math.min(MAP_H, cz + r); z++) {
        for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(MAP_W, cx + r); x++) {
          if (Math.hypot(x + 0.5 - cx, z + 0.5 - cz) < r) slot.mask[z * MAP_W + x] = 1;
        }
      }
    }
  }
  return slot.mask;
}

// Canopy cover for the whole map, painted once into an offscreen canvas.
function forestLayer(state, width, height) {
  const { river } = getMapLayout(state.biome, state.mapSeed);
  const lots = state.buildings.filter((b) => b.type === 'woodlot' && b.progress >= 1);
  const kilns = state.buildings.filter((b) => b.type === 'kiln' && b.progress >= 1);
  const key = `${state.biome || 'valley'}:${state.mapSeed || 0}|${Math.round(state.forest)}|${isRainy(state.month)}|${width}x${height}|`
    + `${lots.map((b) => `${b.x},${b.z}`).join(';')}|${kilns.map((b) => `${b.x},${b.z}`).join(';')}`;
  if (forestCache.key === key) return forestCache.canvas;
  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const g = off.getContext('2d');
  if (!g) return null;
  g.setTransform(width / MAP_W, 0, 0, height / MAP_H, 0, 0);
  g.fillStyle = '#6a5f3d';
  g.fillRect(0, 0, MAP_W, MAP_H);
  const wood = maskFor('wood', lots, 6);
  const kiln = maskFor('kiln', kilns, 5);
  for (let z = 0; z < MAP_H; z++) {
    for (let x = 0; x < MAP_W; x++) {
      const outer = Math.min(0.35, Math.hypot(x - 29, z - 27) / 65);
      const bank = Math.max(0, 0.22 - distToPolyline(x, z, river) / 10);
      const i = z * MAP_W + x;
      const cover = Math.max(0, Math.min(1,
        (state.forest / 100) * (0.72 + outer + bank)
        + (wood[i] ? 0.3 : 0)
        - (kiln[i] ? 0.18 : 0)));
      const h = hash(x, z);
      if (h < cover) {
        g.fillStyle = `hsl(${92 + h * 28}, ${34 + h * 20}%, ${22 + h * 16}%)`;
        g.fillRect(x + 0.1, z + 0.1, 0.95, 0.95);
      }
    }
  }
  forestCache.key = key;
  forestCache.canvas = off;
  return off;
}

export function drawMinimap(canvas, state, view, mode) {
  if (contextCanvas !== canvas) {
    contextCanvas = canvas;
    context = canvas.getContext('2d');
  }
  const g = context;
  if (!g) return;
  const sx = canvas.width / MAP_W;
  const sz = canvas.height / MAP_H;
  g.setTransform(sx, 0, 0, sz, 0, 0);
  g.fillStyle = isRainy(state.month) ? '#5f7d38' : '#8d8246';
  if (mode === 'soil') g.fillStyle = `hsl(${state.soil * 1.1}, 40%, 30%)`;
  if (mode === 'forest') g.fillStyle = '#6a5f3d';
  g.fillRect(0, 0, MAP_W, MAP_H);

  if (mode === 'forest') {
    // Spatially varying canopy: outer lands and riverbanks keep trees, clearing
    // spreads from the centre, woodlots regrow locally and kilns thin nearby
    // woods. Painted once into a canvas and blitted after that.
    const layer = forestLayer(state, canvas.width, canvas.height);
    if (layer) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(layer, 0, 0);
      g.setTransform(sx, 0, 0, sz, 0, 0);
    }
  } else {
    for (let i = 0; i < 240; i++) {
      const x = (i * 37.7) % MAP_W;
      const z = (i * 17.3) % MAP_H;
      g.fillStyle = 'rgba(30,60,20,0.35)';
      g.fillRect(x, z, 0.8, 0.8);
    }
  }

  const layout = getMapLayout(state.biome, state.mapSeed);
  const river = layout.river || RIVER;
  const roads = layout.roads || ROADS;
  const hills = layout.hills || [HILL];

  g.fillStyle = 'rgba(150,100,70,0.8)';
  for (const h of hills) {
    g.beginPath();
    g.arc(h.x, h.z, h.r * 0.8, 0, 7);
    g.fill();
  }
  const line = (pts, color, width) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineJoin = 'round';
    g.beginPath();
    pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
    g.stroke();
  };
  line(river, '#4f97bd', 3.6);
  roads.forEach((r) => line(r, state.paved ? '#4a4a4a' : '#d39a66', 1.5));
  if (state.roads?.length) {
    g.fillStyle = state.paved ? '#4a4a4a' : '#e0ab73';
    for (const [x, z] of state.roads) g.fillRect(x + 0.1, z + 0.1, 0.8, 0.8);
  }
  if (state.bridges?.length) {
    g.fillStyle = '#9a6b42';
    for (const [x, z] of state.bridges) g.fillRect(x, z + 0.1, 1, 0.8);
  }
  for (const b of state.buildings) {
    const d = (BUILDINGS[b.type] || MATERIAL_BUILDINGS[b.type]);
    let color = COLORS[d.cat];
    if (b.type === 'field' && mode === 'soil') {
      const soil = b.soil ?? state.soil;
      color = b.fallow ? '#9a8b6a' : `hsl(${20 + soil * 1.15}, 55%, ${30 + soil * 0.22}%)`;
    }
    g.fillStyle = color;
    g.fillRect(b.x + 0.2, b.z + 0.2, d.w - 0.4, d.h - 0.4);
    if (mode === 'soil' && b.type === 'field' && b.fallow) {
      g.strokeStyle = '#f2e0a0';
      g.lineWidth = 0.2;
      g.strokeRect(b.x + 0.2, b.z + 0.2, d.w - 0.4, d.h - 0.4);
    }
  }
  if (mode === 'coverage') {
    // AoE-style service radii: see which compounds are actually reached.
    const groups = Object.entries(SERVICE_GROUPS);
    for (const b of state.buildings) {
      if (b.progress < 1 || b.broken || !COVERAGE[b.type]) continue;
      const group = groups.find(([, types]) => types.includes(b.type))?.[0];
      if (!group) continue;
      const d = (BUILDINGS[b.type] || MATERIAL_BUILDINGS[b.type]), r = COVERAGE[b.type];
      g.fillStyle = SERVICE_COLOR[group] + '22';
      g.strokeStyle = SERVICE_COLOR[group] + 'aa';
      g.lineWidth = 0.25;
      g.beginPath();
      g.arc(b.x + d.w / 2, b.z + d.h / 2, r, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    g.fillStyle = '#ff4a3a';
    // Gathered once instead of filtering the whole town for every house.
    const homes = state.buildings.filter((b) => (BUILDINGS[b.type] || MATERIAL_BUILDINGS[b.type]).housing);
    const taps = state.buildings.filter((b) => SERVICE_GROUPS.water.includes(b.type)
      && b.progress >= 1 && !b.broken && COVERAGE[b.type]);
    const share = Math.max(1, state.pop / Math.max(1, homes.filter((b) => b.progress >= 1).length));
    for (const h of homes) {
      if (h.progress < 1) continue;
      const d = BUILDINGS[h.type] || MATERIAL_BUILDINGS[h.type];
      const x = h.x + d.w / 2, z = h.z + d.h / 2;
      let water = 0;
      for (const b of taps) {
        const bd = (BUILDINGS[b.type] || MATERIAL_BUILDINGS[b.type]);
        if (Math.hypot(x - (b.x + bd.w / 2), z - (b.z + bd.h / 2)) <= COVERAGE[b.type]) water += bd.water || 0;
      }
      if (water < share) g.fillRect(x - 0.4, z - 0.4, 0.8, 0.8);
    }
  }

  // Alert pins: exact locations of repairs, hungry compounds, dry wells and outbreaks.
  const pinColor = { repair: '#ff4a3a', build: '#52e06a', water: '#4aa3e0',
    food: '#f0c53a', farm: '#e0574a' };
  for (const p of state.pins || []) {
    g.fillStyle = pinColor[p.kind] || '#fff';
    g.beginPath();
    g.arc(p.x, p.z, 0.9, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#111';
    g.lineWidth = 0.25;
    g.stroke();
  }

  if (view.length === 4) {
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 0.35;
    g.beginPath();
    view.forEach((p, i) => (i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z)));
    g.closePath();
    g.stroke();
  }
}
