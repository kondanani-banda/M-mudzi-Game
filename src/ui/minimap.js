import { BUILDINGS, isRainy } from '../sim/data.js';
import { HILL, MAP_H, MAP_W, RIVER, ROADS } from '../sim/map.js';

const COLORS = { housing: '#e0b46a', farming: '#7fae36', water: '#66c4ff', commerce: '#e2563c', services: '#f4f1e8' };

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
  if (mode === 'soil') g.fillStyle = `hsl(${state.soil * 1.1}, 45%, 32%)`;
  if (mode === 'forest') g.fillStyle = `hsl(${state.forest * 1.1}, 45%, 30%)`;
  g.fillRect(0, 0, MAP_W, MAP_H);
  for (let i = 0; i < 240; i++) {
    const x = (i * 37.7) % MAP_W;
    const z = (i * 17.3) % MAP_H;
    g.fillStyle = 'rgba(30,60,20,0.35)';
    if (mode !== 'forest' || (i % 100) < state.forest) g.fillRect(x, z, 0.8, 0.8);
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
  for (const b of state.buildings) {
    const d = BUILDINGS[b.type];
    let color = COLORS[d.cat];
    if (b.type === 'field' && mode === 'soil') color = b.fertilised ? '#e8e06a' : '#b5652c';
    g.fillStyle = color;
    g.fillRect(b.x + 0.2, b.z + 0.2, d.w - 0.4, d.h - 0.4);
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
