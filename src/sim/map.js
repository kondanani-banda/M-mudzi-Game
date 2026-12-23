// Grid geography: a river in the north-east, rocky hills in the north-west
// and two dirt roads that cross at the trading centre.

export const MAP_W = 56;
export const MAP_H = 44;

export const T = { GRASS: 0, ROAD: 1, WATER: 2, BRIDGE: 3, HILL: 4 };

export const RIVER = [[35, -4], [40, 5], [46, 13], [52, 18], [60, 22]];
export const ROADS = [
  [[-1, 17], [18, 24], [30, 30], [42, 43]],
  [[12, 45], [30, 30], [44, 23], [57, 12]],
];
export const HILL = { x: 5, z: 3, r: 10 };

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

function buildTerrain() {
  const grid = new Uint8Array(MAP_W * MAP_H);
  for (let z = 0; z < MAP_H; z++) {
    for (let x = 0; x < MAP_W; x++) {
      const cx = x + 0.5;
      const cz = z + 0.5;
      const water = distToPolyline(cx, cz, RIVER) < RIVER_HALF_WIDTH;
      const road = ROADS.some((r) => distToPolyline(cx, cz, r) < ROAD_HALF_WIDTH);
      let t = T.GRASS;
      if (Math.hypot(cx - HILL.x, cz - HILL.z) < HILL.r) t = T.HILL;
      if (water) t = road ? T.BRIDGE : T.WATER;
      else if (road) t = T.ROAD;
      grid[z * MAP_W + x] = t;
    }
  }
  return grid;
}

export const TERRAIN = buildTerrain();

export const inMap = (x, z) => x >= 0 && z >= 0 && x < MAP_W && z < MAP_H;
export const terrainAt = (x, z) => (inMap(x, z) ? TERRAIN[z * MAP_W + x] : T.HILL);

export function touchesWater(x, z, w, h, reach = 2) {
  for (let j = z - reach; j < z + h + reach; j++) {
    for (let i = x - reach; i < x + w + reach; i++) {
      if (inMap(i, j) && terrainAt(i, j) === T.WATER) return true;
    }
  }
  return false;
}
