import { BUILDINGS, MATERIAL_BUILDINGS, COVERAGE, SERVICE_GROUPS, isRainy } from '../sim/data.js';
import { HILL, MAP_H, MAP_W, RIVER, ROADS, distToPolyline } from '../sim/map.js';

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
    // spreads from the centre, woodlots regrow locally and kilns thin nearby woods.
    const woodlots = state.buildings.filter((b) => b.type === 'woodlot' && b.progress >= 1);
    const kilns = state.buildings.filter((b) => b.type === 'kiln' && b.progress >= 1);
    const near = (list, x, z, r) => list.some((b) => {
      const d = (BUILDINGS[b.type] || MATERIAL_BUILDINGS[b.type]);
      return Math.hypot(x - (b.x + d.w / 2), z - (b.z + d.h / 2)) < r;
    });
    for (let z = 0; z < MAP_H; z++) {
      for (let x = 0; x < MAP_W; x++) {
        const outer = Math.min(0.35, Math.hypot(x - 29, z - 27) / 65);
        const bank = Math.max(0, 0.22 - distToPolyline(x, z, RIVER) / 10);
        const cover = Math.max(0, Math.min(1,
          (state.forest / 100) * (0.72 + outer + bank)
          + (near(woodlots, x, z, 6) ? 0.3 : 0)
          - (near(kilns, x, z, 5) ? 0.18 : 0)));
        const h = hash(x, z);
        if (h < cover) {
          g.fillStyle = `hsl(${92 + h * 28}, ${34 + h * 20}%, ${22 + h * 16}%)`;
          g.fillRect(x + 0.1, z + 0.1, 0.95, 0.95);
        }
      }
    }
  } else {
    for (let i = 0; i < 240; i++) {
      const x = (i * 37.7) % MAP_W;
      const z = (i * 17.3) % MAP_H;
      g.fillStyle = 'rgba(30,60,20,0.35)';
      g.fillRect(x, z, 0.8, 0.8);
    }
  }

  g.fillStyle = 'rgba(150,100,70,0.8)';
  g.beginPath();
  g.arc(HILL.x, HILL.z, HILL.r * 0.8, 0, 7);
  g.fill();
  const line = (pts, color, width) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineJoin = 'round';
    g.beginPath();
    pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
    g.stroke();
  };
  line(RIVER, '#4f97bd', 3.6);
  ROADS.forEach((r) => line(r, state.paved ? '#4a4a4a' : '#d39a66', 1.5));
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
    for (const h of state.buildings) {
      if (!BUILDINGS[h.type].housing) continue;
      const d = BUILDINGS[h.type];
      const x = h.x + d.w / 2, z = h.z + d.h / 2;
      let water = 0;
      for (const b of state.buildings) {
        if (!SERVICE_GROUPS.water.includes(b.type) || b.progress < 1 || b.broken || !COVERAGE[b.type]) continue;
        const bd = (BUILDINGS[b.type] || MATERIAL_BUILDINGS[b.type]);
        if (Math.hypot(x - (b.x + bd.w / 2), z - (b.z + bd.h / 2)) <= COVERAGE[b.type]) water += bd.water || 0;
      }
      const homes = Math.max(1, state.buildings.filter((b) => b.progress >= 1 && (BUILDINGS[b.type] || MATERIAL_BUILDINGS[b.type]).housing).length);
      if (water < state.pop / homes) g.fillRect(x - 0.4, z - 0.4, 0.8, 0.8);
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
