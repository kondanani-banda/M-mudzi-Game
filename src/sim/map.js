// Grid geography: biomes, rivers, rocky hills, dirt roads and across-the-river fertile banks.

export const MAP_W = 56;
export const MAP_H = 44;

export const T = { GRASS: 0, ROAD: 1, WATER: 2, BRIDGE: 3, HILL: 4 };

export const RIVER = [[35, -4], [40, 5], [46, 13], [52, 18], [60, 22]];
export const ROADS = [
  [[-1, 17], [18, 24], [30, 30], [42, 43]],
  [[12, 45], [30, 30], [44, 23], [57, 12]],
];
export const HILL = { x: 5, z: 3, r: 10 };

export const BIOMES = {
  valley: {
    name: 'Miombo Valley',
    desc: 'Classic riverside plain framed by a granite kopje in the north-west.',
    river: RIVER,
    roads: ROADS,
    hills: [HILL],
    fertility: 1.0,
  },
  delta: {
    name: 'Lush River Delta',
    desc: 'A winding river bend with wide fertile riverbanks (+10% crop yield) and rich fishing.',
    river: [[38, -4], [42, 6], [39, 14], [47, 21], [58, 25]],
    roads: ROADS,
    hills: [{ x: 4, z: 3, r: 7.5 }],
    fertility: 1.1,
  },
  highlands: {
    name: 'Twin-Hill Highlands',
    desc: 'Scenic twin kopjes framing a cool upland basin with lush woodland.',
    river: [[37, -4], [42, 6], [48, 14], [54, 19], [60, 23]],
    roads: ROADS,
    hills: [{ x: 5, z: 3, r: 9.5 }, { x: 49, z: 39, r: 7.5 }],
    fertility: 1.05,
  },
  plains: {
    name: 'Shire Floodplain',
    desc: 'Wide open savanna plains pushed clear to the east for sprawling estates.',
    river: [[42, -4], [45, 7], [49, 17], [53, 27], [59, 36]],
    roads: ROADS,
    hills: [{ x: 3, z: 2, r: 6.5 }],
    fertility: 1.04,
  },
};

export function distToPolyline(px, pz, line) {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i];
    const [bx, bz] = line[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(px - ax - dx * t, pz - az - dz * t));
  }
  return best;
}

export const RIVER_HALF_WIDTH = 2.1;
export const ROAD_HALF_WIDTH = 0.95;

const layoutCache = new Map();

function jitterPolyline(line, seed) {
  if (!seed) return line;
  return line.map(([x, z], idx) => {
    if (idx === 0 || idx === line.length - 1) return [x, z];
    const jx = Math.sin(seed * 12.9898 + idx * 78.233) * 1.6;
    const jz = Math.cos(seed * 43.123 + idx * 19.71) * 1.2;
    return [Math.round((x + jx) * 10) / 10, Math.round((z + jz) * 10) / 10];
  });
}

function buildTerrainGrid(river, roads, hills) {
  const grid = new Uint8Array(MAP_W * MAP_H);
  for (let z = 0; z < MAP_H; z++) {
    for (let x = 0; x < MAP_W; x++) {
      const cx = x + 0.5;
      const cz = z + 0.5;
      const water = distToPolyline(cx, cz, river) < RIVER_HALF_WIDTH;
      const road = roads.some((r) => distToPolyline(cx, cz, r) < ROAD_HALF_WIDTH);
      let t = T.GRASS;
      if (hills.some((h) => Math.hypot(cx - h.x, cz - h.z) < h.r)) t = T.HILL;
      if (water) t = road ? T.BRIDGE : T.WATER;
      else if (road) t = T.ROAD;
      grid[z * MAP_W + x] = t;
    }
  }
  return grid;
}

export function getMapLayout(biome = 'valley', mapSeed = 0) {
  const b = BIOMES[biome] || BIOMES.valley;
  const s = biome === 'valley' && !mapSeed ? 0 : (Number(mapSeed) || 0);
  const key = `${biome}:${s}`;
  if (layoutCache.has(key)) return layoutCache.get(key);
  const river = s ? jitterPolyline(b.river, s) : b.river;
  const roads = b.roads;
  const hills = b.hills;
  const grid = buildTerrainGrid(river, roads, hills);
  const layout = { biome: BIOMES[biome] ? biome : 'valley', river, roads, hills, grid, fertility: b.fertility };
  layoutCache.set(key, layout);
  return layout;
}

export const TERRAIN = getMapLayout('valley', 0).grid;

export const inMap = (x, z) => x >= 0 && z >= 0 && x < MAP_W && z < MAP_H;
export const terrainAt = (x, z) => (inMap(x, z) ? TERRAIN[z * MAP_W + x] : T.HILL);
export const terrainAtMap = (biome, x, z, mapSeed = 0) => (
  inMap(x, z) ? getMapLayout(biome, mapSeed).grid[z * MAP_W + x] : T.HILL
);

export function touchesWater(x, z, w, h, reach = 2) {
  for (let j = z - reach; j < z + h + reach; j++) {
    for (let i = x - reach; i < x + w + reach; i++) {
      if (inMap(i, j) && terrainAt(i, j) === T.WATER) return true;
    }
  }
  return false;
}

export function touchesWaterMap(biome, x, z, w, h, reach = 2, mapSeed = 0) {
  for (let j = z - reach; j < z + h + reach; j++) {
    for (let i = x - reach; i < x + w + reach; i++) {
      if (inMap(i, j) && terrainAtMap(biome, i, j, mapSeed) === T.WATER) return true;
    }
  }
  return false;
}

// True when a tile lies on the fertile far side of the river (north-east bank).
export function isAcrossRiver(biome, x, z, mapSeed = 0) {
  const { river } = getMapLayout(biome, mapSeed);
  // River runs from top-mid (~35..42, -4) down-right (~58..60, 22..36).
  // Sample river X at Z by linear interpolation.
  let rx = Infinity;
  for (let i = 0; i < river.length - 1; i++) {
    const [ax, az] = river[i];
    const [bx, bz] = river[i + 1];
    if ((z >= az && z <= bz) || (z >= bz && z <= az)) {
      const f = Math.abs(bz - az) < 0.01 ? 0 : (z - az) / (bz - az);
      rx = ax + (bx - ax) * f;
      break;
    }
  }
  return Number.isFinite(rx) && x > rx + RIVER_HALF_WIDTH;
}
