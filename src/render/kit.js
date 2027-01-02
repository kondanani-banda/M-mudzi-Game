// A procedural PBR modelling kit: coloured primitives with world-space triplanar UVs
// merged per material class (masonry/thatch/wood, corrugated metal, glossy glass).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createFoliageMaps, createMetalMaps, createSurfaceMaps } from './textures.js';

const surface = createSurfaceMaps(256);
const metalMaps = createMetalMaps(256);
const foliageMaps = createFoliageMaps(128);

// Double-sided is needed for open cones and flat greenery, while closed shapes
// use SOLID (FrontSide) to avoid doubling fragment work on mobile tile GPUs.
export const MATERIAL = new THREE.MeshStandardMaterial({
  vertexColors: true,
  side: THREE.DoubleSide,
  map: surface.map,
  normalMap: surface.normalMap,
  normalScale: new THREE.Vector2(0.55, 0.55),
  roughnessMap: surface.roughnessMap,
  roughness: 0.86,
  metalness: 0.04,
  envMapIntensity: 0.85,
});

export const SOLID = new THREE.MeshStandardMaterial({
  vertexColors: true,
  side: THREE.FrontSide,
  map: surface.map,
  normalMap: surface.normalMap,
  normalScale: new THREE.Vector2(0.55, 0.55),
  roughnessMap: surface.roughnessMap,
  roughness: 0.86,
  metalness: 0.04,
  envMapIntensity: 0.85,
});

export const METAL = new THREE.MeshStandardMaterial({
  vertexColors: true,
  side: THREE.DoubleSide,
  map: metalMaps.map,
  normalMap: metalMaps.normalMap,
  normalScale: new THREE.Vector2(0.85, 0.85),
  roughnessMap: metalMaps.roughnessMap,
  roughness: 0.36,
  metalness: 0.72,
  envMapIntensity: 1.2,
});

export const GLASS = new THREE.MeshPhysicalMaterial({
  vertexColors: true,
  side: THREE.DoubleSide,
  roughness: 0.08,
  metalness: 0.14,
  clearcoat: 1.0,
  clearcoatRoughness: 0.05,
  envMapIntensity: 1.45,
});

export const FOLIAGE = new THREE.MeshStandardMaterial({
  vertexColors: true,
  side: THREE.FrontSide,
  map: foliageMaps.map,
  normalMap: foliageMaps.normalMap,
  normalScale: new THREE.Vector2(0.5, 0.5),
  roughness: 0.82,
  metalness: 0.02,
  envMapIntensity: 0.8,
});

export const FOLIAGE_TWO = FOLIAGE.clone();
FOLIAGE_TWO.side = THREE.DoubleSide;

const tmp = new THREE.Color();
let jitterSeed = 7;
export function rnd() {
  jitterSeed = (jitterSeed * 16807) % 2147483647;
  return (jitterSeed - 1) / 2147483646;
}
export const reseed = (s) => { jitterSeed = (Math.abs(s * 7919) % 2147483646) + 1; };

export class Kit {
  constructor() {
    this.buckets = { solid: [], metal: [], glass: [] };
  }

  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, jitter = 0.05, kind = 'solid') {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')));
    g.translate(x, y, z);
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const n = pos.count;
    const uv = new Float32Array(n * 2);
    const uvScale = kind === 'metal' ? 0.85 : 0.65;
    for (let i = 0; i < n; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const ax = Math.abs(norm.getX(i));
      const ay = Math.abs(norm.getY(i));
      const az = Math.abs(norm.getZ(i));
      if (ay >= ax && ay >= az) {
        uv[i * 2] = px * uvScale;
        uv[i * 2 + 1] = pz * uvScale;
      } else if (ax >= az) {
        uv[i * 2] = pz * uvScale;
        uv[i * 2 + 1] = py * uvScale;
      } else {
        uv[i * 2] = px * uvScale;
        uv[i * 2 + 1] = py * uvScale;
      }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    tmp.set(color).offsetHSL(0, 0, (rnd() - 0.5) * jitter * 2);
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) tmp.toArray(colors, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const bucket = this.buckets[kind] ? kind : 'solid';
    this.buckets[bucket].push(g);
    return this;
  }

  // y is the bottom of the box.
  box(x, y, z, w, h, d, color, ry = 0, kind = 'solid') {
    return this.add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, 0, ry, 0, 0.05, kind);
  }

  cyl(x, y, z, rTop, rBottom, h, color, seg = 8, open = false, kind = 'solid') {
    return this.add(new THREE.CylinderGeometry(rTop, rBottom, h, seg, 1, open), color, x, y + h / 2, z, 0, 0, 0, 0.05, kind);
  }

  cone(x, y, z, r, h, color, seg = 12, kind = 'solid') {
    return this.add(new THREE.ConeGeometry(r, h, seg), color, x, y + h / 2, z, 0, 0, 0, 0.05, kind);
  }

  ball(x, y, z, r, color, sy = 1, detail = 0, kind = 'solid') {
    const g = new THREE.IcosahedronGeometry(r, detail);
    g.scale(1, sy, 1);
    return this.add(g, color, x, y, z, 0, rnd() * 3, 0, 0.07, kind);
  }

  // A rod between two points, for rails, poles and branches.
  rod(a, b, r, color, seg = 5, kind = 'solid') {
    const va = new THREE.Vector3(...a);
    const dir = new THREE.Vector3(...b).sub(va);
    const g = new THREE.CylinderGeometry(r * 0.8, r, dir.length(), seg);
    g.translate(0, dir.length() / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    return this.add(g, color, va.x, va.y, va.z, 0, 0, 0, 0.05, kind);
  }

  // Gabled iron-sheet or thatch roof with a ridge along x, including ribs and gable ends.
  gable(x, y, z, w, rise, d, color, wallColor, ribs = true) {
    const slope = Math.hypot(d / 2, rise);
    const angle = Math.atan2(rise, d / 2);
    const roofKind = ribs ? 'metal' : 'solid';
    for (const side of [1, -1]) {
      this.add(new THREE.BoxGeometry(w, 0.05, slope + 0.08), color, x, y + rise / 2, z + (side * d) / 4, side * angle, 0, 0, 0.05, roofKind);
      if (ribs) {
        for (let i = -w / 2 + 0.12; i < w / 2; i += 0.22) {
          this.add(new THREE.BoxGeometry(0.05, 0.05, slope + 0.08), rnd() < 0.15 ? '#8a5a40' : '#b9bdbd',
            x + i, y + rise / 2 + 0.035, z + (side * d) / 4, side * angle, 0, 0, 0.05, 'metal');
        }
      }
    }
    if (wallColor) {
      for (const end of [-1, 1]) {
        const g = new THREE.BufferGeometry();
        const ex = x + (end * (w - 0.3)) / 2;
        g.setAttribute('position', new THREE.Float32BufferAttribute(
          [ex, y, z - d / 2 + 0.12, ex, y, z + d / 2 - 0.12, ex, y + rise - 0.03, z], 3));
        g.computeVertexNormals();
        this.add(g, wallColor);
      }
    }
    return this;
  }

  geometry() {
    const all = [...this.buckets.solid, ...this.buckets.metal, ...this.buckets.glass];
    const g = mergeGeometries(all, false);
    all.forEach((p) => p.dispose());
    this.buckets = { solid: [], metal: [], glass: [] };
    return g;
  }

  meshes(shadow = true) {
    const out = [];
    const defs = [
      ['solid', MATERIAL],
      ['metal', METAL],
      ['glass', GLASS],
    ];
    for (const [key, mat] of defs) {
      const parts = this.buckets[key];
      if (!parts.length) continue;
      const g = mergeGeometries(parts, false);
      parts.forEach((p) => p.dispose());
      this.buckets[key] = [];
      const m = new THREE.Mesh(g, mat);
      m.castShadow = shadow;
      m.receiveShadow = shadow;
      out.push(m);
    }
    return out;
  }

  mesh(shadow = true) {
    const list = this.meshes(shadow);
    if (list.length <= 1) return list[0];
    const g = new THREE.Group();
    for (const m of list) g.add(m);
    return g;
  }
}
