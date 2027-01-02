// Pure procedural seamless PBR textures (albedo grain, normal maps, roughness maps).
// Built with DataTexture so every material works identically in browsers and Node tests.
import * as THREE from 'three';

function hash2(ix, iy, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function tileNoise(u, v, period, seed) {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((iy % period) + period) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
}

function makeTexture(data, size, { srgb = false, repeatX = 1, repeatY = 1, anisotropy = 2 } = {}) {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildNormalData(height, size, strength) {
  const out = new Uint8Array(size * size * 4);
  const sample = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const invLen = 1 / Math.hypot(-dx, -dy, 1);
      const nx = -dx * invLen;
      const ny = -dy * invLen;
      const nz = invLen;
      const idx = (y * size + x) * 4;
      out[idx] = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
      out[idx + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
      out[idx + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
      out[idx + 3] = 255;
    }
  }
  return out;
}

// Masonry, baked clay brick, mud plaster, timber & thatch detail.
export function createSurfaceMaps(size = 256) {
  const height = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = tileNoise(u, v, 8, 11);
      const n2 = tileNoise(u, v, 24, 23);
      const grit = tileNoise(u, v, 64, 37);
      // Subtle horizontal courses & mortar/weave grooves
      const course = Math.pow(Math.abs(Math.sin(v * Math.PI * 10)), 0.35);
      const h = n1 * 0.38 + n2 * 0.28 + grit * 0.19 + course * 0.15;
      const idx = y * size + x;
      height[idx] = h;

      const shade = Math.round(220 + h * 35);
      const p = idx * 4;
      albedo[p] = Math.min(255, shade + 2);
      albedo[p + 1] = shade;
      albedo[p + 2] = Math.max(0, shade - 3);
      albedo[p + 3] = 255;

      const r = Math.round(202 + (1 - h) * 46);
      rough[p] = rough[p + 1] = rough[p + 2] = r;
      rough[p + 3] = 255;
    }
  }

  return {
    map: makeTexture(albedo, size, { srgb: true }),
    normalMap: makeTexture(buildNormalData(height, size, 2.8), size),
    roughnessMap: makeTexture(rough, size),
  };
}

// Corrugated iron sheets, silos, steel frames & vehicle bodywork.
export function createMetalMaps(size = 256) {
  const height = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const rib = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 16);
      const brush = tileNoise(u, v * 0.25, 32, 71);
      const speck = tileNoise(u, v, 48, 89);
      const h = rib * 0.78 + brush * 0.14 + speck * 0.08;
      const idx = y * size + x;
      height[idx] = h;

      const shade = Math.round(222 + rib * 26 + brush * 7);
      const p = idx * 4;
      albedo[p] = albedo[p + 1] = albedo[p + 2] = Math.min(255, shade);
      albedo[p + 3] = 255;

      const r = Math.round(64 + (1 - rib) * 34 + speck * 28);
      rough[p] = rough[p + 1] = rough[p + 2] = r;
      rough[p + 3] = 255;
    }
  }

  return {
    map: makeTexture(albedo, size, { srgb: true }),
    normalMap: makeTexture(buildNormalData(height, size, 3.6), size),
    roughnessMap: makeTexture(rough, size),
  };
}

// Savanna earth, fine soil grit, grass fibers & laterite gravel for the terrain mesh.
export function createTerrainMaps(size = 256) {
  const height = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const broad = tileNoise(u, v, 10, 101);
      const med = tileNoise(u, v, 28, 131);
      const fine = tileNoise(u, v, 72, 167);
      const pebble = tileNoise(u, v, 48, 193) > 0.78 ? 0.18 : 0;
      const h = broad * 0.4 + med * 0.3 + fine * 0.22 + pebble;
      const idx = y * size + x;
      height[idx] = h;

      const shade = Math.round(218 + h * 36);
      const p = idx * 4;
      albedo[p] = Math.min(255, shade + 2);
      albedo[p + 1] = shade;
      albedo[p + 2] = Math.max(0, shade - 4);
      albedo[p + 3] = 255;

      const r = Math.round(206 + (1 - h) * 44);
      rough[p] = rough[p + 1] = rough[p + 2] = r;
      rough[p + 3] = 255;
    }
  }

  return {
    map: makeTexture(albedo, size, { srgb: true, repeatX: 34, repeatY: 36 }),
    normalMap: makeTexture(buildNormalData(height, size, 2.3), size, { repeatX: 34, repeatY: 36 }),
    roughnessMap: makeTexture(rough, size, { repeatX: 34, repeatY: 36 }),
  };
}

// Seamless river ripple wave normal map for animated water sheen.
export function createWaterNormalMap(size = 256) {
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const w1 = Math.sin((u * 4 + v * 2) * Math.PI * 2) * 0.28;
      const w2 = Math.sin((u * 7 - v * 5) * Math.PI * 2) * 0.22;
      const w3 = tileNoise(u, v, 16, 211) * 0.35 + tileNoise(u, v, 36, 241) * 0.25;
      height[y * size + x] = 0.5 + w1 + w2 + (w3 - 0.3);
    }
  }
  return makeTexture(buildNormalData(height, size, 2.9), size, { repeatX: 12, repeatY: 3 });
}

// Organic bark & leaf canopy micro-relief.
export function createFoliageMaps(size = 128) {
  const height = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const cluster = tileNoise(u, v, 12, 307);
      const leaf = tileNoise(u, v, 32, 331);
      const h = cluster * 0.55 + leaf * 0.45;
      const idx = y * size + x;
      height[idx] = h;
      const shade = Math.round(224 + h * 31);
      const p = idx * 4;
      albedo[p] = shade;
      albedo[p + 1] = Math.min(255, shade + 2);
      albedo[p + 2] = shade;
      albedo[p + 3] = 255;
    }
  }
  return {
    map: makeTexture(albedo, size, { srgb: true }),
    normalMap: makeTexture(buildNormalData(height, size, 2.4), size),
  };
}
