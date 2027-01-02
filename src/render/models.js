// Procedural models for every building. Origin is the footprint centre; fronts face +z.
import * as THREE from 'three';
import { Kit, rnd, reseed } from './kit.js';
import { BUILDINGS, MATERIAL_BUILDINGS } from '../sim/data.js';

const BRICK = '#a4513a';
const BRICK_DARK = '#8a3f2e';
const MUD = '#a8663f';
const THATCH = '#b9975b';
const THATCH_DARK = '#8f7343';
const WOOD = '#6e4a2c';
const IRON = '#9aa1a3';
const PLASTER = '#d9cdb4';
const DARK = '#2e2119';
const CONCRETE = '#a7a094';

function thatchHut(k, x, z, r) {
  k.cyl(x, 0, z, r, r * 1.02, r * 0.95, MUD, 14);
  k.cyl(x, 0, z, r * 1.04, r * 1.06, 0.12, '#8b5233', 14);
  k.box(x, 0, z + r * 0.93, r * 0.42, r * 0.65, 0.14, DARK);
  k.box(x + r * 0.62, r * 0.4, z + r * 0.74, 0.18, 0.18, 0.1, DARK, 0.7);
  const y = r * 0.92;
  k.cone(x, y - 0.06, z, r * 1.42, r * 0.95, THATCH, 16);
  k.cone(x, y + r * 0.3, z, r * 1.05, r * 0.78, '#c4a466', 16);
  k.cone(x, y + r * 0.62, z, r * 0.62, r * 0.55, THATCH_DARK, 12);
  k.ball(x, y + r * 1.17, z, r * 0.12, THATCH_DARK);
}

function thatchHouse(k, x, z, w, d) {
  k.box(x, 0, z, w, 0.7, d, MUD);
  k.box(x - w * 0.18, 0, z + d / 2, 0.26, 0.48, 0.04, DARK);
  k.box(x + w * 0.24, 0.3, z + d / 2, 0.22, 0.18, 0.04, DARK);
  k.gable(x, 0.68, z, w + 0.35, 0.55, d + 0.4, THATCH, MUD, false);
  k.box(x, 1.2, z, w + 0.38, 0.09, 0.14, THATCH_DARK);
}

function ironHouse(k, x, z, w, d, { wall = BRICK, h = 0.85, rise = 0.38, roof = IRON, door = '#3f6e73' } = {}) {
  k.box(x, 0, z, w + 0.12, 0.08, d + 0.12, CONCRETE);
  k.box(x, 0.06, z, w, h, d, wall);
  if (wall === BRICK) {
    for (let y = 0.16; y < h; y += 0.14) k.box(x, y, z, w + 0.008, 0.012, d + 0.008, '#c48a6c');
  }
  k.box(x - w * 0.22, 0.06, z + d / 2, 0.28, 0.55, 0.05, door);
  for (const wx of [0.14, 0.34]) {
    k.box(x + w * wx, 0.38, z + d / 2, 0.24, 0.27, 0.05, '#e6ddc8');
    k.box(x + w * wx, 0.41, z + d / 2 + 0.012, 0.18, 0.21, 0.04, '#33454d', 0, 'glass');
  }
  k.box(x + w / 2, 0.38, z, 0.05, 0.27, 0.3, '#33454d', 0, 'glass');
  k.gable(x, h + 0.05, z, w + 0.35, rise, d + 0.45, roof, wall);
}

function fence(k, w, d, { gap = 0.9, color = WOOD, h = 0.3 } = {}) {
  const sides = [[-w / 2, -d / 2, w / 2, -d / 2], [-w / 2, -d / 2, -w / 2, d / 2], [w / 2, -d / 2, w / 2, d / 2], [-w / 2, d / 2, w / 2, d / 2]];
  sides.forEach(([ax, az, bx, bz], side) => {
    const len = Math.hypot(bx - ax, bz - az);
    for (let t = 0; t <= len; t += 0.36) {
      const x = ax + ((bx - ax) * t) / len;
      const z = az + ((bz - az) * t) / len;
      if (side === 3 && Math.abs(x) < gap / 2) continue;
      k.cyl(x, 0, z, 0.022, 0.03, h + rnd() * 0.08, color, 4);
    }
    if (side < 3) k.rod([ax, h * 0.7, az], [bx, h * 0.7, bz], 0.018, color, 4);
  });
}

function clutter(k, w, d, n) {
  const colors = ['#e2b21c', '#2e6fb5', '#e2b21c', '#b23a2e', '#3c7a4a'];
  for (let i = 0; i < n; i++) {
    const x = (rnd() - 0.5) * w;
    const z = d * (0.25 + rnd() * 0.22);
    if (rnd() < 0.6) k.cyl(x, 0, z, 0.075, 0.09, 0.2, colors[Math.floor(rnd() * colors.length)], 8);
    else k.ball(x, 0.09, z, 0.11, '#7b4a32', 0.85, 1);
  }
}

function crib(k, x, z, s = 1) {
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1]]) {
    k.cyl(x + dx * 0.5 * s, 0, z + dz * 0.42 * s, 0.05, 0.06, 0.5 * s, WOOD, 5);
  }
  k.box(x, 0.45 * s, z, 1.25 * s, 0.1, 1.05 * s, WOOD);
  k.box(x, 0.52 * s, z, 1.08 * s, 0.6 * s, 0.9 * s, '#c29a58');
  for (let i = -0.5; i <= 0.51; i += 0.14) k.box(x + i * s, 0.52 * s, z, 0.035, 0.62 * s, 0.94 * s, WOOD);
  for (const y of [0.7, 0.95]) k.box(x, y * s, z, 1.14 * s, 0.035, 0.96 * s, WOOD);
  k.gable(x, 1.12 * s, z, 1.4 * s, 0.42 * s, 1.3 * s, THATCH, THATCH_DARK, false);
}

function stall(k, x, z, awning) {
  for (const [dx, dz] of [[-0.6, -0.4], [0.6, -0.4], [-0.6, 0.45], [0.6, 0.45]]) k.cyl(x + dx, 0, z + dz, 0.025, 0.03, dz > 0 ? 0.85 : 1.05, WOOD, 5);
  const stripeA = awning || '#c0392b';
  for (let i = 0; i < 6; i++) {
    k.add(new THREE.BoxGeometry(0.235, 0.038, 1.16), i % 2 ? '#f7f1e3' : stripeA, x - 0.59 + i * 0.236, 0.98, z + 0.02, 0.23);
  }
  // Wooden front awning valance & hanging corner market lantern.
  k.box(x, 0.84, z + 0.58, 1.24, 0.06, 0.03, stripeA);
  k.cyl(x + 0.62, 0.85, z + 0.54, 0.014, 0.014, 0.14, DARK, 4);
  k.box(x + 0.62, 0.72, z + 0.54, 0.09, 0.11, 0.09, '#ffd666');
  k.box(x, 0.3, z + 0.1, 1.15, 0.07, 0.65, '#8b643d');
  k.box(x, 0, z + 0.1, 1.0, 0.3, 0.5, '#5d4128');
  const goods = ['#c4342a', '#e0862a', '#5a8f2f', '#e8c23c', '#7a3d7a', '#d8cdb0'];
  for (let i = 0; i < 20; i++) {
    k.ball(x - 0.48 + (i % 5) * 0.24, 0.42, z - 0.1 + Math.floor(i / 5) * 0.14, 0.07, goods[(Math.floor(i / 5) + Math.round(x * 3)) % 6 < 0 ? 0 : Math.floor(rnd() * 6)]);
  }
  for (let i = 0; i < 3; i++) k.ball(x - 0.5 + rnd(), 0.11, z + 0.62, 0.14, '#cdb88c', 0.9, 1);
}

function shop(k, color, awning) {
  ironHouse(k, 0, -0.25, 2.3, 1.6, { h: 1.05, rise: 0.22 });
  k.box(0, 1.0, 0.59, 2.4, 0.5, 0.1, PLASTER);
  k.box(0, 0.93, 0.95, 2.45, 0.05, 0.75, color);
  for (const x of [-1.15, 1.15]) k.cyl(x, 0, 1.27, 0.03, 0.04, 0.93, WOOD, 6);
  k.box(0.05, 0.06, 0.57, 0.75, 0.72, 0.04, DARK);
  for (let y = 0.2; y < 0.7; y += 0.22) {
    k.box(0.05, y, 0.6, 0.72, 0.025, 0.06, WOOD);
    for (let x = -0.25; x < 0.4; x += 0.13) k.box(x, y + 0.02, 0.6, 0.08, 0.1 + rnd() * 0.06, 0.07, awning);
  }
  clutter(k, 2.2, 2.4, 4);
}

// Sign materials are cached by their text and colours: a market street full of
// the same shop front then shares one canvas texture (and one GPU upload)
// instead of allocating a fresh 512px canvas for every building placed.
const signMaterials = new Map();

function sign(text, w, h, bg, fg) {
  const key = `${text}|${w}x${h}|${bg}|${fg}`;
  const cached = signMaterials.get(key);
  if (cached) return new THREE.Mesh(new THREE.PlaneGeometry(w, h), cached);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = fg;
  g.lineWidth = 7;
  g.strokeRect(8, 8, c.width - 16, c.height - 16);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = c.height * 0.62;
  do { g.font = `bold ${size}px sans-serif`; size -= 2; } while (g.measureText(text).width > c.width - 36);
  g.fillText(text, c.width / 2, c.height / 2 + 2);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.65, metalness: 0.04 });
  signMaterials.set(key, material);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
}

const addSign = (group, args, x, y, z) => {
  const s = sign(...args);
  s.position.set(x, y, z);
  s.userData.ownMaterial = true;
  group.add(s);
};

function solarPanel(k, x, y, z, w = 0.9, d = 0.6) {
  k.add(new THREE.BoxGeometry(w, 0.05, d), '#1c3566', x, y, z, 0.55, 0, 0, 0.04, 'glass');
  for (let i = -w / 2; i <= w / 2 + 0.01; i += w / 4) k.add(new THREE.BoxGeometry(0.015, 0.06, d), '#c8d2de', x + i, y, z, 0.55, 0, 0, 0.03, 'metal');
  k.add(new THREE.BoxGeometry(w, 0.06, 0.015), '#c8d2de', x, y, z, 0.55, 0, 0, 0.03, 'metal');
}

function classroomBlock(k, x, z, w, { wall = BRICK, band = PLASTER } = {}) {
  k.box(x, 0, z + 0.15, w + 0.2, 0.1, 1.8, CONCRETE);
  k.box(x, 0.1, z - 0.1, w, 0.4, 1.2, wall);
  k.box(x, 0.5, z - 0.1, w, 0.5, 1.2, band);
  for (let i = -w / 2 + 0.45; i < w / 2 - 0.2; i += 0.75) {
    k.box(x + i, 0.48, z + 0.5, 0.4, 0.34, 0.05, '#33454d', 0, 'glass');
    k.box(x + i, 0.48, z + 0.53, 0.025, 0.34, 0.03, PLASTER);
  }
  k.box(x - w / 2 + 0.16, 0.1, z + 0.5, 0.25, 0.65, 0.05, '#3f6e73');
  k.gable(x, 1.0, z - 0.1, w + 0.35, 0.4, 1.75, IRON, band);
  for (let i = -w / 2; i <= w / 2; i += w / 4) k.cyl(x + i, 0.08, z + 0.82, 0.035, 0.04, 0.9, PLASTER, 6);
  k.box(x, 0.95, z + 0.72, w + 0.2, 0.05, 0.3, IRON, 0, 'metal');
}

function flagpole(k, x, z) {
  k.cyl(x, 0, z, 0.025, 0.035, 1.9, '#ddd', 6, false, 'metal');
  k.box(x + 0.27, 1.68, z, 0.52, 0.11, 0.02, '#111111');
  k.box(x + 0.27, 1.57, z, 0.52, 0.11, 0.02, '#c8102e');
  k.box(x + 0.27, 1.46, z, 0.52, 0.11, 0.02, '#2e7d32');
}

const builders = {
  hut(k, g, b) {
    fence(k, 2.85, 2.85, { gap: 1.2 });
    if (b.id % 3 === 0) {
      thatchHouse(k, -0.2, -0.5, 1.7, 1.0);
      thatchHut(k, 0.75, 0.65, 0.42);
    } else if (b.id % 3 === 1) {
      thatchHut(k, -0.35, -0.3, 0.72);
      thatchHut(k, 0.85, -0.7, 0.4);
    } else {
      thatchHut(k, 0.35, -0.45, 0.6);
      thatchHouse(k, -0.65, 0.45, 1.0, 0.75);
    }
    clutter(k, 2.2, 2.6, 4);
    for (let i = 0; i < 3; i++) k.rod([0.55, 0.04, 0.95], [0.95 - i * 0.2, 0.06, 1.2 - i * 0.15], 0.035, WOOD);
    k.ball(0.75, 0.1, 1.08, 0.09, '#e87d1e', 1.3);
  },
  brickhouse(k, g, b) {
    ironHouse(k, -0.25, -0.55, 1.9, 1.1, { roof: b.id % 2 ? IRON : '#8d7d72' });
    ironHouse(k, 0.65, 0.75, 1.1, 0.85, { h: 0.7, rise: 0.28, door: '#2f5d8c' });
    clutter(k, 2.4, 2.6, 4);
  },
  townblock(k) {
    for (const [x, wall] of [[-1.25, '#d8c39a'], [0, '#c98f6b'], [1.25, '#a9bfb4']]) {
      k.box(x, 0, -0.3, 1.2, 1.6, 1.8, wall);
      k.box(x, 1.6, -0.3, 1.28, 0.14, 1.88, PLASTER);
      for (const dx of [-0.3, 0.3]) k.box(x + dx, 0.95, 0.61, 0.3, 0.4, 0.04, '#2d4453', 0, 'glass');
      k.box(x, 0, 0.61, 0.6, 0.65, 0.04, DARK);
      k.box(x, 0.72, 0.85, 1.15, 0.05, 0.55, '#7a3b30', 0, 'metal');
      solarPanel(k, x, 1.95, -0.4);
    }
  },
  crib(k) {
    crib(k, 0, -0.05);
    clutter(k, 1.6, 1.8, 2);
  },
  silo(k) {
    for (const x of [-0.72, 0.72]) {
      k.cyl(x, 0, 0, 0.68, 0.7, 1.7, '#b9bfc0', 16, false, 'metal');
      for (let y = 0.3; y < 1.7; y += 0.35) k.cyl(x, y, 0, 0.7, 0.7, 0.04, '#8d9496', 16, false, 'metal');
      k.cone(x, 1.7, 0, 0.74, 0.5, '#8d9496', 16, 'metal');
      k.box(x, 0, 0.66, 0.3, 0.45, 0.08, '#55605f', 0, 'metal');
    }
    clutter(k, 2.4, 2.6, 5);
  },
  kraal(k) {
    fence(k, 3.8, 2.8, { h: 0.45 });
    k.box(-1.15, 0, -0.75, 1.2, 0.55, 0.9, WOOD);
    k.gable(-1.15, 0.55, -0.75, 1.5, 0.35, 1.2, THATCH, THATCH_DARK, false);
    for (let i = 0; i < 4; i++) {
      const x = -0.2 + rnd() * 1.7;
      const z = -0.9 + i * 0.55;
      const coat = ['#6b4128', '#d8cbb4', '#33261d', '#8d6a48'][i];
      k.box(x, 0.2, z, 0.55, 0.28, 0.24, coat);
      k.box(x + 0.34, 0.4, z, 0.18, 0.2, 0.16, coat);
      for (const [dx, dz] of [[-0.2, -0.08], [0.2, -0.08], [-0.2, 0.08], [0.2, 0.08]]) k.box(x + dx, 0, z + dz, 0.06, 0.2, 0.06, coat);
    }
  },
  fishery(k) {
    k.box(0, 0.05, 0, 2.6, 0.08, 1.2, '#8b643d');
    for (const x of [-0.9, 0.9]) k.rod([x, 0, -0.4], [x, 0.9, -0.4], 0.03, WOOD);
    k.rod([-0.9, 0.85, -0.4], [0.9, 0.85, -0.4], 0.02, WOOD);
    for (let x = -0.75; x < 0.8; x += 0.18) k.box(x, 0.62, -0.4, 0.06, 0.2, 0.02, '#c2c8c9');
    for (const z of [0.2, 0.55]) {
      k.add(new THREE.CylinderGeometry(0.17, 0.17, 1.5, 6, 1, true, Math.PI / 2, Math.PI), '#4c3724', 0.2, 0.26, z, 0, 0, Math.PI / 2);
      k.cone(0.2, 0.13, z, 0.02, 0.1, WOOD);
    }
  },
  pier(k, g) {
    // Lakeside Pier & Boats: timber pilings, planked jetty, harbour shed, colourful beach parasols & two boats.
    k.box(-0.75, 0, 0, 1.2, 0.06, 1.7, '#d6c298'); // sandy shore apron
    k.box(-0.75, 0.06, -0.35, 0.95, 0.62, 0.82, PLASTER); // harbour shed
    k.gable(-0.75, 0.68, -0.35, 1.15, 0.34, 1.0, THATCH, THATCH_DARK, false);
    k.box(-0.75, 0.06, 0.07, 0.26, 0.45, 0.03, DARK);
    // Wooden jetty deck extending forward (+x).
    k.box(0.45, 0.14, 0, 1.95, 0.07, 0.72, '#8b643d');
    for (let px = -0.4; px <= 1.35; px += 0.44) {
      for (const pz of [-0.3, 0.3]) k.cyl(px, -0.1, pz, 0.04, 0.045, 0.32, '#5c3d22', 6);
    }
    // Harbour lantern post.
    k.cyl(1.32, 0.17, -0.28, 0.03, 0.035, 0.78, '#3f4549', 6);
    k.box(1.32, 0.98, -0.28, 0.12, 0.13, 0.12, '#ffd666');
    // Colourful shore parasols.
    for (const [ux, uz, col] of [[-0.85, 0.5, '#d94f3d'], [-0.38, 0.56, '#2b78c5']]) {
      k.cyl(ux, 0.04, uz, 0.02, 0.02, 0.55, WOOD, 5);
      k.cone(ux, 0.58, uz, 0.28, 0.12, col, 8);
    }
    // Two moored Lake Malawi white/timber boats.
    for (const [bx, bz] of [[0.65, 0.62], [1.22, -0.64]]) {
      k.box(bx, 0.05, bz, 0.66, 0.12, 0.26, '#f4f1ea');
      k.box(bx, 0.13, bz, 0.38, 0.07, 0.2, '#7a5230');
      k.box(bx + 0.14, 0.2, bz, 0.16, 0.12, 0.18, '#e8e4dc');
    }
    addSign(g, ['PIER', 0.65, 0.18, '#1f5f8b', '#ffffff'], -0.75, 0.62, 0.08);
  },
  woodlot(k) {
    for (let x = -1.5; x <= 1.5; x += 0.75) {
      for (let z = -1.5; z <= 1.5; z += 0.75) {
        const h = 0.45 + rnd() * 0.4;
        k.cyl(x, 0, z, 0.025, 0.04, h, WOOD, 5);
        k.ball(x, h + 0.1, z, 0.2 + rnd() * 0.09, '#4f7a2f', 1.25);
      }
    }
  },
  well(k) {
    k.cyl(0, 0, 0, 0.5, 0.55, 0.4, BRICK, 12, true);
    k.cyl(0, 0.02, 0, 0.45, 0.45, 0.02, '#243a44', 12);
    for (const x of [-0.55, 0.55]) k.cyl(x, 0, 0, 0.04, 0.05, 1.1, WOOD, 6);
    k.rod([-0.62, 1.0, 0], [0.62, 1.0, 0], 0.05, WOOD);
    k.rod([0, 1.0, 0.05], [0, 0.5, 0.05], 0.01, '#d9c9a0');
    k.cyl(0, 0.38, 0.05, 0.11, 0.09, 0.16, '#777', 8);
    clutter(k, 1.6, 2, 4);
  },
  borehole(k, g, b) {
    k.cyl(0, 0, 0, 0.8, 0.85, 0.1, CONCRETE, 16);
    k.cyl(0, 0.1, 0, 0.66, 0.66, 0.02, '#8d877b', 16);
    k.cyl(0, 0.1, -0.1, 0.09, 0.11, 0.55, '#6f8791', 8, false, 'metal');
    k.box(0, 0.6, -0.1, 0.2, 0.2, 0.26, '#6f8791', 0, 'metal');
    k.rod([0, 0.75, -0.1], [-0.55, b.broken ? 0.3 : 0.98, -0.1], 0.028, '#5b6d75', 5, 'metal');
    k.rod([0, 0.68, -0.05], [0.12, 0.56, 0.3], 0.03, '#6f8791', 5, 'metal');
    k.cyl(0.14, 0.12, 0.34, 0.12, 0.1, 0.2, '#2e6fb5', 10);
    clutter(k, 1.7, 1.9, 5);
  },
  solarpump(k) {
    k.box(0, 0, 0, 1.9, 0.08, 1.9, CONCRETE);
    k.box(0.45, 0.08, -0.4, 0.75, 0.75, 0.75, '#b7b2a3');
    k.gable(0.45, 0.83, -0.4, 0.95, 0.22, 0.95, IRON, '#b7b2a3');
    k.cyl(-0.45, 0.08, -0.1, 0.04, 0.05, 1.1, '#666', 6, false, 'metal');
    solarPanel(k, -0.45, 1.25, -0.1, 0.95, 0.75);
    k.rod([0.45, 0.35, 0], [0.45, 0.35, 0.6], 0.04, '#2e6fb5', 5, 'metal');
    clutter(k, 1.7, 1.9, 3);
  },
  kiosk(k, g) {
    k.box(0, 0, -0.2, 1.3, 0.95, 0.9, '#8fbcd4');
    k.gable(0, 0.95, -0.2, 1.55, 0.25, 1.2, IRON, '#8fbcd4');
    k.box(0, 0.45, 0.26, 0.7, 0.35, 0.04, DARK, 0, 'glass');
    for (const x of [-0.35, 0.35]) k.rod([x, 0.3, 0.25], [x, 0.3, 0.48], 0.03, '#555', 5, 'metal');
    clutter(k, 1.5, 1.8, 5);
    addSign(g, ['MADZI · WATER', 1.1, 0.22, '#1f5f8b', '#ffffff'], 0, 0.88, 0.27);
  },
  latrine(k) {
    for (const x of [-0.42, 0.42]) {
      k.box(x, 0, 0, 0.7, 0.85, 0.8, BRICK_DARK);
      k.box(x, 0, 0.41, 0.32, 0.65, 0.03, WOOD);
      k.add(new THREE.BoxGeometry(0.82, 0.04, 0.98), IRON, x, 0.9, 0, 0.14, 0, 0, 0.05, 'metal');
      k.cyl(x + 0.2, 0.7, -0.3, 0.05, 0.05, 0.65, '#444', 6, false, 'metal');
    }
  },
  chigayo(k, g) {
    ironHouse(k, -0.1, -0.2, 2.1, 1.7, { h: 1.1, rise: 0.45, door: DARK });
    for (const x of [0.75, 1.15]) k.cyl(x, 0, 0.95, 0.17, 0.17, 0.42, '#3c5d7a', 10);
    for (let i = 0; i < 4; i++) k.ball(-1.0 + i * 0.26, 0.13, 1.0, 0.16, '#e3dbc4', 0.9, 1);
    k.cyl(-1.0, 0.9, -0.6, 0.07, 0.07, 1.0, '#444', 8);
    addSign(g, ['CHIGAYO', 0.85, 0.22, '#efe6d0', '#8c2f20'], 0.4, 0.95, 0.68);
  },
  stalls(k) {
    const colors = ['#2f8a4c', '#c0392b', '#e3b21f', '#3c6ea8'];
    stall(k, -1.3, -0.9, colors[0]);
    stall(k, 0.7, -1.0, colors[1]);
    stall(k, -0.6, 0.75, colors[2]);
    stall(k, 1.45, 0.55, colors[1]);
    clutter(k, 4.4, 3.8, 6);
  },
  golosale(k, g) {
    shop(k, '#7a3b30', '#c0392b');
    addSign(g, ['GROCERY · Golosale', 2.0, 0.34, '#efe6d0', '#a3271c'], 0, 1.27, 0.65);
  },
  tailor(k, g) {
    shop(k, '#3d6076', '#3c6ea8');
    addSign(g, ['Tailoring Shop', 2.0, 0.34, '#2c4f6b', '#f4e9c8'], 0, 1.27, 0.65);
  },
  bikeshop(k, g) {
    shop(k, '#4d6b3c', '#777777');
    addSign(g, ['KABAZA REPAIRS', 2.0, 0.34, '#e3b21f', '#2b1d10'], 0, 1.27, 0.65);
    for (const x of [-0.85, -0.6]) {
      k.add(new THREE.TorusGeometry(0.2, 0.025, 5, 12), '#222', x, 0.22, 1.2);
    }
  },
  depot(k, g) {
    shop(k, '#6a5533', '#d8cdb0');
    addSign(g, ['FERTILIZER DEPOT', 2.0, 0.34, '#2e6b35', '#ffffff'], 0, 1.27, 0.65);
    for (let i = 0; i < 6; i++) k.box(0.75 + (i % 2) * 0.3, Math.floor(i / 2) * 0.14, 1.1, 0.27, 0.13, 0.4, '#e9e4d2');
  },
  market(k, g) {
    k.box(0, 0, 0, 5.6, 0.12, 4.6, CONCRETE);
    for (let x = -2.6; x <= 2.6; x += 1.3) {
      for (const z of [-2.0, 0, 2.0]) k.cyl(x, 0.1, z, 0.06, 0.06, z === 0 ? 2.0 : 1.5, '#d8d2c4', 8);
    }
    k.gable(0, 1.6, 0, 5.9, 0.75, 4.7, IRON, null);
    const colors = ['#2f8a4c', '#c0392b', '#e3b21f', '#3c6ea8'];
    for (let i = 0; i < 4; i++) stall(k, -1.95 + i * 1.3, 1.1, colors[i]);
    for (let i = 0; i < 4; i++) stall(k, -1.95 + i * 1.3, -1.0, colors[3 - i]);
    addSign(g, ['MSIKA · MARKET', 2.4, 0.4, '#efe6d0', '#5a2d18'], 0, 1.45, 2.36);
  },
  kiln(k) {
    for (const x of [-1.0, 0.1]) {
      k.box(x, 0, -0.5, 0.95, 0.9, 0.9, '#b2603f');
      k.box(x, 0.9, -0.5, 0.72, 0.35, 0.68, '#a4553a');
      k.cyl(x, 1.25, -0.5, 0.17, 0.27, 0.75, '#96482f', 8);
      k.box(x, 0, -0.04, 0.32, 0.36, 0.04, '#e06a1c');
    }
    for (let s = 0; s < 7; s++) {
      const x = -1.5 + (s % 4) * 0.8 + (s > 3 ? 0.35 : 0);
      const z = s > 3 ? 1.1 : 0.55;
      const n = 2 + Math.floor(rnd() * 3);
      for (let y = 0; y < n; y++) k.box(x, y * 0.11, z, 0.5, 0.095, 0.32, BRICK, (y % 2) * 0.1);
    }
    k.box(1.35, 0, -0.7, 0.7, 0.3, 0.6, '#9a5232');
    for (let i = 0; i < 5; i++) k.rod([1.05, 0.08 + i * 0.05, -0.05 - i * 0.02], [1.8, 0.08 + i * 0.05, 0.1], 0.045, WOOD);
  },
  cementworks(k) {
    fence(k, 3.8, 2.8, { color: '#777', h: 0.35 });
    k.box(-0.6, 0, -0.2, 1.6, 1.5, 1.5, '#9a968e');
    k.cyl(-0.6, 1.5, -0.2, 0.4, 0.35, 1.6, '#85817a', 10);
    k.cyl(-0.6, 3.1, -0.2, 0.45, 0.45, 0.12, '#6e6a64', 10);
    k.box(1.15, 0, -0.3, 1.0, 0.8, 1.1, '#b2603f');
    for (let i = 0; i < 5; i++) k.box(1.0 + i * 0.12, 0.9, 0.85, 0.3, 0.24, 0.3, '#d0cdc4');
  },
  workshop(k) {
    fence(k, 3.8, 2.8, { color: '#777', h: 0.35 });
    k.box(0, 0, -0.3, 3.4, 1.3, 2.0, '#8a8f92');
    k.box(0, 1.3, -0.3, 3.6, 0.14, 2.2, IRON, 0, 'metal');
    for (let i = 0; i < 6; i++) {
      k.box(-1.3 + i * 0.52, 1.44, -0.3, 0.44, 0.06, 2.0, '#aeb5b8', 0.18, 'metal');
    }
    k.box(1.5, 0, 0.95, 0.5, 0.6, 0.3, '#5c6164', 0, 'metal');
  },
  garden(k) {
    // Raised stone-edged bed filled with dark loam, blooms, shrubs, and a bench.
    k.box(0, 0, 0, 1.75, 0.14, 1.75, '#b8b0a0');
    k.box(0, 0.14, -0.1, 1.45, 0.08, 1.2, '#5e432c');
    const blooms = ['#f5a623', '#ff6b4a', '#ffd60a', '#d94f70'];
    for (let i = 0; i < 14; i++) {
      const x = (rnd() - 0.5) * 1.15;
      const z = -0.1 + (rnd() - 0.5) * 0.9;
      k.ball(x, 0.27, z, 0.11, '#3d7a36', 0.85, 1);
      k.ball(x, 0.34, z, 0.075, blooms[i % blooms.length], 0.9, 1);
    }
    for (const sx of [-0.62, 0.62]) k.ball(sx, 0.3, -0.58, 0.22, '#4d7d2f', 0.85, 1);
    // Timber bench along the front edge.
    k.box(0, 0.24, 0.72, 1.1, 0.05, 0.24, WOOD);
    for (const lx of [-0.42, 0.42]) k.box(lx, 0, 0.72, 0.09, 0.24, 0.2, '#5c4028');
  },
  plaza(k) {
    // Circular cobblestone plaza shaded by a stone-ringed baobab tree & corner lanterns.
    k.cyl(0, 0, 0, 1.45, 1.5, 0.1, '#c9c1b0', 16);
    k.cyl(0, 0.1, 0, 1.12, 1.12, 0.02, '#dfd7c5', 16);
    // Low stone tree-planter kerb around the baobab.
    k.cyl(0, 0.12, 0, 0.52, 0.55, 0.18, '#a49b89', 10);
    // Low stone seating segments around the edge.
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      k.add(new THREE.BoxGeometry(0.75, 0.22, 0.24), '#a89f8d', Math.cos(a) * 1.15, 0.21, Math.sin(a) * 1.15, 0, -a + Math.PI / 2, 0);
    }
    // Centerpiece stout baobab tree.
    k.cyl(0, 0.1, 0, 0.22, 0.36, 1.45, '#9a7d68', 9);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05;
      const end = [Math.cos(a) * 0.78, 1.85 + rnd() * 0.3, Math.sin(a) * 0.78];
      k.rod([0, 1.35, 0], end, 0.09, '#8f735f');
      k.ball(end[0], end[1] + 0.08, end[2], 0.36, '#5c7c32', 0.58, 1);
    }
    k.ball(0, 2.05, 0, 0.44, '#6d8d3b', 0.62, 1);
    // Corner low garden bollards with glowing lanterns.
    for (const [bx, bz] of [[-1.18, -1.18], [1.18, -1.18], [-1.18, 1.18], [1.18, 1.18]]) {
      k.cyl(bx, 0, bz, 0.06, 0.07, 0.5, '#4c5154', 6);
      k.box(bx, 0.5, bz, 0.13, 0.13, 0.13, '#ffd666');
    }
  },
  pitch(k) {
    // Grass surround + packed-earth village football pitch with chalk markings.
    k.box(0, 0, 0, 4.9, 0.06, 3.9, '#6e9442');
    k.box(0, 0.06, 0, 4.4, 0.02, 3.3, '#be8c5a');
    const line = '#f4f0e4';
    k.box(0, 0.085, -1.52, 4.2, 0.01, 0.06, line);
    k.box(0, 0.085, 1.52, 4.2, 0.01, 0.06, line);
    k.box(-2.08, 0.085, 0, 0.06, 0.01, 3.1, line);
    k.box(2.08, 0.085, 0, 0.06, 0.01, 3.1, line);
    k.box(0, 0.085, 0, 0.05, 0.01, 3.1, line);
    k.add(new THREE.RingGeometry(0.45, 0.51, 24), line, 0, 0.095, 0, -Math.PI / 2);
    // Goalposts on both ends.
    for (const gx of [-2.08, 2.08]) {
      const back = gx < 0 ? gx - 0.25 : gx + 0.25;
      for (const gz of [-0.52, 0.52]) {
        k.cyl(gx, 0.08, gz, 0.03, 0.03, 0.62, '#f4f0e4', 6);
        k.rod([gx, 0.7, gz], [back, 0.08, gz], 0.02, '#e2ddd0');
      }
      k.rod([gx, 0.7, -0.52], [gx, 0.7, 0.52], 0.03, '#f4f0e4');
    }
    // Football at center spot.
    k.ball(0, 0.14, 0, 0.075, '#f6f6f6', 1, 1);
  },
  arch(k, g) {
    // Carved timber entrance archway with stone plinths, thatch cap and hanging lanterns.
    for (const x of [-0.74, 0.74]) {
      k.box(x, 0, 0, 0.34, 0.24, 0.36, '#9e9585');
      k.cyl(x, 0.24, 0, 0.1, 0.12, 1.38, '#5c3c24', 8);
      k.box(x, 1.56, 0, 0.28, 0.12, 0.32, '#4a2e19');
    }
    k.box(0, 1.66, 0, 1.85, 0.16, 0.34, '#6b472b');
    k.gable(0, 1.82, 0, 2.02, 0.34, 0.62, THATCH, THATCH_DARK, false);
    k.box(0, 2.13, 0, 2.04, 0.06, 0.1, THATCH_DARK);
    for (const x of [-0.52, 0.52]) {
      k.cyl(x, 1.32, 0, 0.015, 0.015, 0.24, DARK, 4);
      k.box(x, 1.18, 0, 0.13, 0.16, 0.13, '#ffd666');
    }
    addSign(g, ['WARM HEART OF THE VALLEY', 1.24, 0.22, '#3d2817', '#f5e2ba'], 0, 1.48, 0.18);
  },
  baobabseat(k) {
    // Shaded stone-and-timber reading ring beneath a young baobab tree.
    k.cyl(0, 0, 0, 0.88, 0.92, 0.08, '#c6bead', 12);
    k.cyl(0, 0.08, 0, 0.72, 0.72, 0.02, '#dfd7c5', 12);
    k.cyl(0, 0.08, 0, 0.15, 0.24, 1.15, '#987b64', 9);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      const end = [Math.cos(a) * 0.55, 1.38 + (i % 2) * 0.16, Math.sin(a) * 0.55];
      k.rod([0, 1.02, 0], end, 0.065, '#8a6f5b');
      k.ball(end[0], end[1] + 0.06, end[2], 0.28, '#5f8234', 0.62, 1);
    }
    k.ball(0, 1.56, 0, 0.34, '#6d913c', 0.65, 1);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      k.add(new THREE.BoxGeometry(0.56, 0.14, 0.2), WOOD, Math.cos(a) * 0.64, 0.22, Math.sin(a) * 0.64, 0, -a + Math.PI / 2, 0);
      k.add(new THREE.BoxGeometry(0.56, 0.18, 0.05), '#523620', Math.cos(a) * 0.72, 0.34, Math.sin(a) * 0.72, 0, -a + Math.PI / 2, 0);
    }
    k.box(0.32, 0.3, 0.55, 0.16, 0.04, 0.12, '#f5ebd6');
  },
  flowerwalk(k) {
    // Stepping-stone garden path lined with purple jacaranda blooms and twin lanterns.
    k.box(0, 0, 0, 1.85, 0.06, 1.85, '#b6ae9d');
    for (let z = -0.7; z <= 0.71; z += 0.35) {
      k.box(0, 0.07, z, 0.68, 0.04, 0.26, '#e2dac7');
    }
    const petals = ['#8b5cf6', '#a855f7', '#f5a623', '#ff6b4a'];
    for (const sx of [-0.62, 0.62]) {
      k.box(sx, 0.07, 0, 0.44, 0.1, 1.65, '#5a3f28');
      for (let i = 0; i < 6; i++) {
        const z = -0.68 + i * 0.27;
        k.ball(sx, 0.18, z, 0.1, '#3e7a37', 0.85, 1);
        k.ball(sx, 0.26, z, 0.07, petals[(i + (sx > 0 ? 1 : 0)) % petals.length], 0.9, 1);
      }
      k.cyl(sx, 0.06, -0.72, 0.035, 0.045, 0.64, '#3f4549', 6);
      k.box(sx, 0.72, -0.72, 0.12, 0.12, 0.12, '#ffd666');
    }
    for (const [tx, tz] of [[-0.64, 0.64], [0.64, -0.58]]) {
      k.cyl(tx, 0.1, tz, 0.045, 0.06, 0.85, WOOD, 6);
      k.ball(tx, 1.05, tz, 0.34, '#8b5cf6', 0.7, 1);
      k.ball(tx + 0.08, 0.98, tz - 0.05, 0.24, '#a855f7', 0.75, 1);
    }
  },
  gazebo(k) {
    // Octagonal thatched pavilion with perimeter benches and a carved talking drum.
    k.cyl(0, 0, 0, 0.92, 0.96, 0.14, '#c7bfb0', 8);
    k.cyl(0, 0.14, 0, 0.8, 0.8, 0.04, '#a4513a', 8);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      k.cyl(Math.cos(a) * 0.74, 0.16, Math.sin(a) * 0.74, 0.035, 0.045, 1.05, WOOD, 6);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      k.add(new THREE.BoxGeometry(0.46, 0.12, 0.18), WOOD, Math.cos(a) * 0.52, 0.3, Math.sin(a) * 0.52, 0, -a + Math.PI / 2, 0);
    }
    k.cone(0, 1.16, 0, 1.12, 0.62, THATCH, 8);
    k.cone(0, 1.54, 0, 0.58, 0.36, THATCH_DARK, 8);
    k.ball(0, 1.9, 0, 0.09, THATCH_DARK);
    // Ceremonial ngoma drum inside the gazebo.
    k.cyl(0, 0.18, 0, 0.11, 0.08, 0.32, '#5c3c24', 8);
    k.cyl(0, 0.49, 0, 0.11, 0.11, 0.03, '#efe4cc', 8);
  },
  homestead(k, g, b, state) {
    // Personal Chief's Compound: veranda cottage, woven reed courtyard, hearth, fruit orchard & pets.
    k.box(0, 0, 0, 2.75, 0.06, 2.75, '#bfa882');
    fence(k, 2.65, 2.65, { gap: 0.9, color: '#8a663b', h: 0.34 });
    // Chief's cottage with plaster trim & cool verandah.
    k.box(-0.35, 0.06, -0.42, 1.45, 0.08, 1.35, '#9d8c75');
    k.box(-0.35, 0.14, -0.52, 1.24, 0.72, 1.02, PLASTER);
    k.box(-0.35, 0.14, -0.01, 0.28, 0.56, 0.04, '#5a3820');
    k.box(0.02, 0.42, -0.01, 0.24, 0.22, 0.04, '#33454d', 0, 'glass');
    k.gable(-0.35, 0.86, -0.44, 1.68, 0.52, 1.56, THATCH, THATCH_DARK, false);
    k.box(-0.35, 1.35, -0.44, 1.7, 0.07, 0.12, THATCH_DARK);
    // Verandah pillars, carved stools & clay water pot.
    for (const vx of [-0.94, 0.24]) k.cyl(vx, 0.14, 0.18, 0.035, 0.04, 0.72, WOOD, 6);
    for (const sx of [-0.74, -0.5]) {
      k.cyl(sx, 0.14, 0.06, 0.08, 0.09, 0.16, '#694225', 8);
    }
    k.ball(0.15, 0.24, 0.08, 0.11, '#9d5336', 0.9, 1);
    // Warm cooking hearth in courtyard corner.
    k.cyl(-0.88, 0.06, 0.72, 0.18, 0.2, 0.08, '#7a4b32', 8);
    k.ball(-0.88, 0.14, 0.72, 0.09, '#e86f2c', 0.6, 1);
    // Dynamic Fruit Orchard (up to 6 planted trees).
    const orchardSlots = [
      [0.82, -0.78], [0.88, 0.04], [0.82, 0.82],
      [-0.86, -0.92], [0.22, 0.88], [-0.34, 0.88],
    ];
    const trees = Array.isArray(state?.orchard) ? state.orchard : [];
    trees.slice(0, orchardSlots.length).forEach((tree, idx) => {
      const [tx, tz] = orchardSlots[idx];
      const kind = tree?.kind || 'mango';
      if (kind === 'mango') {
        k.cyl(tx, 0.06, tz, 0.055, 0.08, 0.56, WOOD, 6);
        k.ball(tx, 0.78, tz, 0.34, '#3c6e2f', 0.82, 1);
        k.ball(tx + 0.1, 0.72, tz + 0.08, 0.22, '#4a8038', 0.85, 1);
        for (const [fx, fy, fz] of [[0.14, 0.56, 0.16], [-0.15, 0.6, 0.12], [0.06, 0.64, -0.16]]) {
          k.ball(tx + fx, fy, tz + fz, 0.045, '#f29b1d');
        }
      } else if (kind === 'pawpaw') {
        k.cyl(tx, 0.06, tz, 0.038, 0.05, 0.76, '#756648', 6);
        for (let a = 0; a < 5; a++) {
          const ang = (a / 5) * Math.PI * 2;
          k.add(new THREE.BoxGeometry(0.32, 0.03, 0.1), '#4e8a38', tx + Math.cos(ang) * 0.16, 0.86, tz + Math.sin(ang) * 0.16, 0, -ang, 0.25);
        }
        for (let f = 0; f < 3; f++) {
          const ang = f * 2.1;
          k.ball(tx + Math.cos(ang) * 0.06, 0.74, tz + Math.sin(ang) * 0.06, 0.052, '#c8d63e', 1.35, 1);
        }
      } else if (kind === 'banana') {
        k.cyl(tx, 0.06, tz, 0.045, 0.055, 0.5, '#647d34', 6);
        for (let a = 0; a < 5; a++) {
          const ang = (a / 5) * Math.PI * 2 + 0.2;
          k.add(new THREE.BoxGeometry(0.36, 0.025, 0.14), '#5ea03a', tx + Math.cos(ang) * 0.17, 0.62, tz + Math.sin(ang) * 0.17, 0, -ang, -0.28);
        }
        k.box(tx + 0.08, 0.44, tz + 0.08, 0.07, 0.16, 0.07, '#f4cb29');
      } else {
        k.cyl(tx, 0.06, tz, 0.05, 0.07, 0.62, '#5a3d26', 6);
        k.ball(tx, 0.82, tz, 0.31, '#33622c', 0.9, 1);
        for (const [fx, fy, fz] of [[0.12, 0.62, 0.14], [-0.14, 0.64, 0.1]]) {
          k.ball(tx + fx, fy, tz + fz, 0.042, '#2d531e', 1.25, 1);
        }
      }
    });
    // Dynamic Friendly Pets.
    const pets = Array.isArray(state?.pets) ? state.pets : [];
    if (pets.includes('dog')) {
      k.box(0.45, 0.16, 0.48, 0.24, 0.13, 0.11, '#b86e33');
      k.box(0.57, 0.26, 0.48, 0.11, 0.11, 0.1, '#b86e33');
      k.box(0.31, 0.22, 0.48, 0.08, 0.04, 0.04, '#8f4f22');
      for (const [lx, lz] of [[0.36, 0.44], [0.54, 0.44], [0.36, 0.52], [0.54, 0.52]]) {
        k.box(lx, 0.06, lz, 0.035, 0.11, 0.035, '#9e5c29');
      }
    }
    if (pets.includes('pigeons')) {
      k.cyl(-0.88, 0.06, -0.05, 0.03, 0.035, 1.35, WOOD, 6);
      k.box(-0.88, 1.42, -0.05, 0.32, 0.24, 0.28, PLASTER);
      k.gable(-0.88, 1.66, -0.05, 0.38, 0.16, 0.34, THATCH, THATCH_DARK, false);
      for (const [px, py, pz] of [[-0.95, 1.84, -0.02], [-0.79, 1.84, -0.08], [-0.76, 1.54, 0.1]]) {
        k.ball(px, py, pz, 0.045, '#f8f6ef', 0.85, 1);
      }
    }
    if (pets.includes('guineafowl')) {
      for (const [gx, gz] of [[0.42, -0.2], [0.56, -0.08], [0.36, -0.04]]) {
        k.ball(gx, 0.14, gz, 0.07, '#465466', 0.85, 1);
        k.ball(gx + 0.05, 0.21, gz, 0.032, '#e2e8f0');
      }
    }
  },
  monument(k, g) {
    k.cyl(0, 0, 0, 2.25, 2.25, 0.22, '#c8c3b6', 12);
    k.cyl(0, 0.22, 0, 1.85, 1.7, 0.35, '#b8b2a4', 12);
    k.box(0, 0.57, 0, 1.7, 3.4, 1.7, '#c9c3b6');
    for (const y of [1.4, 2.3, 3.2]) k.box(0, y, 0, 1.85, 0.14, 1.85, '#a4513a');
    k.box(0, 3.97, 0, 2.0, 0.22, 2.0, '#ddd6c5');
    k.cyl(0, 4.2, 0, 0.7, 0.4, 1.3, '#b2603f', 8);
    k.cyl(0, 5.5, 0, 0.06, 0.06, 2.4, '#5c6164', 6);
    k.box(0.42, 7.2, 0, 0.8, 0.5, 0.04, '#111111');
    k.box(0.42, 6.7, 0, 0.8, 0.5, 0.04, '#c8102e');
    k.box(0.42, 6.2, 0, 0.8, 0.5, 0.04, '#2e7d32');
    for (const [x, z] of [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9]]) {
      k.cyl(x, 0, z, 0.09, 0.09, 1.4, '#a4513a', 6);
      k.box(x, 1.4, z, 0.2, 0.2, 0.2, '#f0c53a');
    }
  },
  solargrid(k) {
    fence(k, 3.8, 2.8, { color: '#777', h: 0.35 });
    for (const z of [-0.75, 0.25]) {
      for (let x = -1.35; x <= 0.7; x += 1.0) {
        k.cyl(x, 0, z, 0.03, 0.03, 0.4, '#666', 6);
        solarPanel(k, x, 0.5, z, 0.9, 0.7);
      }
    }
    k.box(1.35, 0, -0.3, 0.7, 0.8, 0.9, '#c9c4b4');
    k.gable(1.35, 0.8, -0.3, 0.85, 0.2, 1.05, IRON, '#c9c4b4');
    k.cyl(1.5, 0, 0.8, 0.04, 0.06, 1.8, WOOD, 6);
  },
  mobilemoney(k, g) {
    k.box(0, 0, -0.2, 1.3, 0.95, 0.9, '#c8102e');
    k.gable(0, 0.95, -0.2, 1.55, 0.22, 1.2, IRON, '#c8102e');
    k.box(0, 0.42, 0.26, 0.75, 0.38, 0.04, DARK);
    k.box(0, 0.38, 0.34, 0.9, 0.05, 0.2, WOOD);
    addSign(g, ['Airtel Money · Mpamba', 1.2, 0.2, '#ffffff', '#c8102e'], 0, 0.9, 0.27);
  },
  auction(k, g) {
    ironHouse(k, 0, -0.4, 5.3, 2.6, { wall: PLASTER, h: 1.4, rise: 0.75, door: DARK });
    for (let i = 0; i < 14; i++) k.box(-2.4 + (i % 7) * 0.55, Math.floor(i / 7) * 0.22, 1.35, 0.45, 0.22, 0.4, '#a98c4a');
    addSign(g, ['AUCTION FLOORS', 2.4, 0.38, '#2e5b32', '#f4e9c8'], 0, 1.15, 0.93);
  },
  factory(k, g) {
    k.box(0, 0, 0, 5.8, 0.1, 4.8, CONCRETE);
    for (const x of [-1.6, 0, 1.6]) ironHouse(k, x, -0.5, 1.5, 2.8, { wall: '#c7b9a0', h: 1.5, rise: 0.55, door: DARK });
    k.cyl(2.4, 0, -1.9, 0.22, 0.28, 3.4, BRICK_DARK, 10);
    for (const x of [-2.1, -1.25]) k.cyl(x, 0, 1.5, 0.38, 0.38, 1.1, '#b9bfc0', 12, false, 'metal');
    k.box(1.4, 0.1, 1.6, 1.3, 0.55, 0.65, '#2f6e9c', 0, 'metal');
    k.box(2.25, 0.1, 1.6, 0.4, 0.75, 0.65, '#c8c8c8', 0, 'metal');
    for (const x of [1.0, 1.8, 2.25]) k.add(new THREE.CylinderGeometry(0.16, 0.16, 0.75, 10), '#1c1c1c', x, 0.16, 1.6, Math.PI / 2);
    addSign(g, ['M’MUDZI AGRO-PROCESSING', 3.0, 0.36, '#efe6d0', '#3a2a14'], 0, 1.25, 0.93);
  },
  clinic(k, g) {
    classroomBlock(k, 0, -0.35, 3.4, { wall: '#4f7f70', band: '#e8e4d8' });
    k.box(1.5, 1.45, 0.35, 0.42, 0.42, 0.04, '#f4f1e8');
    k.box(1.5, 1.6, 0.375, 0.3, 0.11, 0.02, '#c8102e');
    k.box(1.5, 1.5, 0.375, 0.11, 0.3, 0.02, '#c8102e');
    addSign(g, ['CHIPATALA · CLINIC', 1.9, 0.3, '#ffffff', '#1d6b50'], -0.3, 1.2, 0.83);
  },
  school(k, g) {
    classroomBlock(k, -0.1, -0.8, 4.0);
    flagpole(k, 2.0, 1.2);
    addSign(g, ['PRIMARY SCHOOL', 1.6, 0.26, '#efe6d0', '#22406b'], 0, 1.2, 0.08);
  },
  brickschool(k, g) {
    classroomBlock(k, 0, -0.95, 4.4, { band: BRICK });
    classroomBlock(k, -0.9, 0.85, 2.6, { band: BRICK });
    flagpole(k, 2.0, 1.2);
    addSign(g, ['SCHOOL BLOCK B', 1.4, 0.24, '#efe6d0', '#22406b'], -0.9, 1.15, 1.79);
  },
  secondary(k, g) {
    fence(k, 6.8, 4.8, { color: '#c9c2b0', gap: 1.6 });
    classroomBlock(k, -0.9, -1.3, 4.4);
    classroomBlock(k, 2.2, -1.3, 1.6);
    classroomBlock(k, -1.6, 0.8, 2.6, { band: '#d9b77a' });
    flagpole(k, 1.6, 1.3);
    addSign(g, ['SECONDARY SCHOOL', 2.2, 0.32, '#22406b', '#f4e9c8'], -0.9, 1.22, -0.42);
  },
  police(k, g) {
    ironHouse(k, 0, -0.3, 2.0, 1.4, { wall: '#d6d0c0', door: '#1d3b72' });
    k.box(0, 0.06, -0.3, 2.02, 0.28, 1.42, '#1d3b72');
    flagpole(k, 1.0, 1.0);
    addSign(g, ['POLICE', 0.9, 0.24, '#1d3b72', '#ffffff'], 0.1, 0.82, 0.43);
  },
  hall(k, g) {
    ironHouse(k, 0, -0.35, 3.1, 2.2, { wall: PLASTER, h: 1.15, rise: 0.6 });
    // Cozy outdoor timber picnic tables & benches in front of the hall.
    for (const tx of [-0.95, 0.95]) {
      k.box(tx, 0.24, 1.25, 0.62, 0.04, 0.34, WOOD);
      k.box(tx, 0.12, 1.04, 0.62, 0.04, 0.12, '#7d5634');
      k.box(tx, 0.12, 1.46, 0.62, 0.04, 0.12, '#7d5634');
      k.box(tx - 0.22, 0, 1.25, 0.06, 0.24, 0.34, '#543820');
      k.box(tx + 0.22, 0, 1.25, 0.06, 0.24, 0.34, '#543820');
    }
    addSign(g, ['COMMUNITY HALL', 1.7, 0.28, '#5a2d18', '#f4e9c8'], 0.2, 0.98, 0.78);
  },
  hospital(k, g) {
    k.box(0, 0, 0, 5.8, 0.08, 4.8, CONCRETE);
    classroomBlock(k, 0, -1.4, 5.0, { wall: '#4f7f70', band: '#eee9dc' });
    classroomBlock(k, -1.6, 0.6, 2.0, { wall: '#4f7f70', band: '#eee9dc' });
    classroomBlock(k, 1.6, 0.6, 2.0, { wall: '#4f7f70', band: '#eee9dc' });
    k.box(0, 0.1, 1.9, 0.8, 0.45, 0.45, '#f4f4f0');
    k.box(0, 0.35, 2.13, 0.5, 0.07, 0.02, '#c8102e');
    addSign(g, ['DISTRICT HOSPITAL', 2.6, 0.36, '#ffffff', '#c8102e'], 0, 1.55, -0.3);
  },
};

function fieldBase(k, def) {
  const w = def.w - 0.3;
  const d = def.h - 0.3;
  k.box(0, -0.05, 0, w, 0.09, d, '#7c4a2c');
  for (let z = -d / 2 + 0.25; z < d / 2; z += 0.55) k.box(0, 0.02, z, w - 0.15, 0.08, 0.24, '#915833');
}

const cropGeometry = new Map();

function cropPlant(crop) {
  if (cropGeometry.has(crop)) return cropGeometry.get(crop);
  reseed(crop.length * 31);
  const k = new Kit();
  const leaves = (y, len, color, n, tilt = 0.55) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + y * 5;
      k.add(new THREE.BoxGeometry(len, 0.012, len * 0.28), color, Math.cos(a) * len * 0.4, y, Math.sin(a) * len * 0.4, 0, -a, tilt * 0.6);
    }
  };
  if (crop === 'maize') {
    k.cyl(0, 0, 0, 0.012, 0.025, 0.95, '#7d9a3a', 4);
    for (const y of [0.22, 0.42, 0.62, 0.8]) leaves(y, 0.34, '#5f8c2c', 3);
    k.cone(0, 0.92, 0, 0.04, 0.2, '#d9c478', 5);
    k.cyl(0.05, 0.45, 0, 0.02, 0.035, 0.17, '#c9b45a', 5);
  } else if (crop === 'tobacco') {
    k.cyl(0, 0, 0, 0.015, 0.02, 0.45, '#6f8a35', 4);
    leaves(0.14, 0.4, '#5c8f35', 5, 0.3);
    leaves(0.34, 0.3, '#86a83c', 4, 0.6);
  } else if (crop === 'cotton') {
    leaves(0.2, 0.25, '#4f7a30', 4);
    for (let i = 0; i < 5; i++) k.ball((rnd() - 0.5) * 0.25, 0.25 + rnd() * 0.15, (rnd() - 0.5) * 0.25, 0.05, '#f3f0e8');
  } else if (crop === 'sunflower') {
    k.cyl(0, 0, 0, 0.012, 0.018, 0.65, '#6f8a35', 4);
    leaves(0.3, 0.26, '#5c8f35', 4);
    k.ball(0, 0.7, 0.03, 0.12, '#f0bc1e', 0.45);
    k.ball(0, 0.72, 0.05, 0.05, '#5b3a16');
  } else if (crop === 'cassava') {
    k.cyl(0, 0, 0, 0.012, 0.02, 0.6, '#8b5a3a', 4);
    leaves(0.55, 0.32, '#3f7a3a', 6, 0.2);
    leaves(0.38, 0.26, '#4f8a3e', 4);
  } else {
    const color = { groundnuts: '#4c7f2a', soya: '#6d9a34', sweetpotato: '#3d6e2e', pigeonpea: '#66853a' }[crop];
    for (let i = 0; i < 4; i++) k.ball((rnd() - 0.5) * 0.2, 0.1 + rnd() * 0.05, (rnd() - 0.5) * 0.2, 0.12, color, 0.75);
  }
  const g = k.geometry();
  cropGeometry.set(crop, g);
  return g;
}

export function fieldPositions(def) {
  const out = [];
  const d = def.h - 0.3;
  for (let z = -d / 2 + 0.25; z < d / 2; z += 0.55) {
    for (let x = -def.w / 2 + 0.45; x < def.w / 2 - 0.3; x += 0.42) out.push([x, z]);
  }
  return out;
}

// `density` thins the plants per field: a maize field is ~120 plants at 190
// triangles each, which adds up quickly when a village has a dozen fields.
export function cropMesh(crop, def, material, density = 1) {
  const all = fieldPositions(def);
  const spots = density >= 1 ? all : all.filter((_, i) => (i * 37) % 100 < density * 100);
  const mesh = new THREE.InstancedMesh(cropPlant(crop), material, spots.length);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.spots = spots;
  return mesh;
}

export const ALL_MODELS = { ...BUILDINGS, ...MATERIAL_BUILDINGS };

export function createModel(b, state = null) {
  const def = ALL_MODELS[b.type];
  reseed(b.id * 13 + 1);
  const group = new THREE.Group();
  const k = new Kit();
  if (b.type === 'field') {
    fieldBase(k, def);
  } else if (b.progress < 1) {
    k.box(0, 0, 0, def.w - 0.5, 0.1, def.h - 0.5, CONCRETE);
    const w = def.w / 2 - 0.4;
    const d = def.h / 2 - 0.4;
    for (const x of [-w, 0, w]) for (const z of [-d, d]) k.cyl(x, 0, z, 0.04, 0.05, 1.3, WOOD, 6);
    for (const z of [-d, d]) k.rod([-w, 1.25, z], [w, 1.25, z], 0.03, WOOD);
    for (const x of [-w, w]) k.rod([x, 1.25, -d], [x, 1.25, d], 0.03, WOOD);
    const rise = 0.1 + b.progress * 0.8;
    k.box(0, 0.1, -d, w * 2, rise, 0.14, BRICK);
    k.box(-w, 0.1, 0, 0.14, rise * 0.7, d * 2, BRICK);
    k.box(w, 0.1, -d / 2, 0.14, rise * 0.5, d, BRICK);
    for (let i = 0; i < 4; i++) k.box(w * 0.4, i * 0.11, d * 0.5, 0.55, 0.095, 0.35, BRICK_DARK);
    k.cone(-w * 0.45, 0.1, d * 0.45, 0.45, 0.3, '#b9804f', 8);
  } else {
    builders[b.type](k, group, b, state);
  }
  for (const m of k.meshes()) group.add(m);
  group.userData.id = b.id;
  return group;
}

export function disposeModel(group) {
  group.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    else if (o.isMesh) {
      o.geometry.dispose();
      if (o.userData.ownMaterial) {
        o.material.map?.dispose();
        o.material.dispose();
      }
    }
  });
}
