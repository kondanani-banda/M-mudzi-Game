// Everything that crosses between two players. Data from another player is
// untrusted, so it is rebuilt field by field from known values only.
import { BUILDINGS, CROPS, GOODS } from '../sim/data.js';
import { MAP_H, MAP_W } from '../sim/map.js';

export const PROTOCOL = 1;
export const GREETINGS = ['Moni! (Hello)', 'Zikomo! (Thank you)', 'Muli bwanji? (How are you?)', 'Tiwonana (Goodbye)', 'Beautiful village!'];
const MAX_BUILDINGS = 250;

const num = (v, lo, hi, fallback = lo) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback);
const whole = (v, lo, hi, fallback) => Math.round(num(v, lo, hi, fallback));
export const cleanName = (v) => String(v ?? '').replace(/[^\p{L}\p{N} '’-]/gu, '').trim().slice(0, 24) || 'Unnamed village';

export function snapshot(state, name) {
  return {
    v: PROTOCOL, name: cleanName(name), tier: state.tier, year: state.year, month: state.month,
    pop: state.pop, happiness: state.happiness, soil: Math.round(state.soil), forest: Math.round(state.forest),
    transport: state.transport, solved: state.solved.length, lessons: state.lessons.length,
    buildings: state.buildings.map((b) => [b.type, b.x, b.z, Math.round(b.progress * 100) / 100, b.crop || 0]),
  };
}

// Turns a received snapshot into something the renderer can safely draw.
export function readSnapshot(data) {
  if (!data || data.v !== PROTOCOL || !Array.isArray(data.buildings)) return null;
  const buildings = [];
  for (const row of data.buildings.slice(0, MAX_BUILDINGS)) {
    if (!Array.isArray(row)) continue;
    const [type, x, z, progress, crop] = row;
    if (!Object.hasOwn(BUILDINGS, type) || !Number.isInteger(x) || !Number.isInteger(z)) continue;
    const d = BUILDINGS[type];
    if (x < 0 || z < 0 || x + d.w > MAP_W || z + d.h > MAP_H) continue;
    const b = { id: buildings.length + 1, type, x, z, progress: num(progress, 0, 1, 1), broken: false };
    if (type === 'field') Object.assign(b, { crop: Object.hasOwn(CROPS, crop) ? crop : 'maize', planted: true, growth: 0.7 });
    buildings.push(b);
  }
  return {
    name: cleanName(data.name), tier: whole(data.tier, 1, 3), year: whole(data.year, 1, 9999), month: whole(data.month, 0, 11),
    pop: whole(data.pop, 20, 1e6), happiness: whole(data.happiness, 0, 100), soil: num(data.soil, 0, 100),
    forest: num(data.forest, 0, 100), transport: whole(data.transport, 0, 4), plough: 0,
    solved: whole(data.solved, 0, 20), lessons: whole(data.lessons, 0, 50), buildings,
  };
}

// Offline visiting: a village as a block of text that can be sent by any app.
export function toCode(state, name) {
  const bytes = new TextEncoder().encode(JSON.stringify(snapshot(state, name)));
  return `MMUDZI1-${btoa(String.fromCharCode(...bytes))}`;
}

export function fromCode(code) {
  const text = String(code ?? '').replace(/\s+/g, '');
  if (!text.startsWith('MMUDZI1-') || text.length > 60000) return null;
  try {
    const bytes = Uint8Array.from(atob(text.slice(8)), (c) => c.charCodeAt(0));
    return readSnapshot(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}

// An offer is from the sender's point of view: 'sell' goods or 'buy' goods.
export function readOffer(data) {
  if (!data || !['sell', 'buy'].includes(data.side) || !Object.hasOwn(GOODS, data.good)) return null;
  const kg = whole(data.kg, 0, 100000, 0);
  const price = whole(data.price, 0, 100000000, 0);
  if (!kg || !price || typeof data.id !== 'string') return null;
  return { id: data.id.slice(0, 40), side: data.side, good: data.good, kg, price };
}
