// A tiny procedural modelling kit: coloured primitives merged into one mesh per object.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Double-sided is needed for open cones and flat greenery, but it doubles the
// fragment work for closed shapes on a tile-based phone GPU. Buildings, people
// and vehicles are all closed, so they use SOLID and cull their back faces.
export const MATERIAL = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true });
export const SOLID = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.FrontSide, flatShading: true });

const tmp = new THREE.Color();
let jitterSeed = 7;
export function rnd() {
  jitterSeed = (jitterSeed * 16807) % 2147483647;
  return (jitterSeed - 1) / 2147483646;
}
export const reseed = (s) => { jitterSeed = (Math.abs(s * 7919) % 2147483646) + 1; };

export class Kit {
  constructor() { this.parts = []; }

  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, jitter = 0.05) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')));
    g.translate(x, y, z);
    tmp.set(color).offsetHSL(0, 0, (rnd() - 0.5) * jitter * 2);
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) tmp.toArray(colors, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(g);
    return this;
  }

  // y is the bottom of the box.
  box(x, y, z, w, h, d, color, ry = 0) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, 0, ry);
  }

  cyl(x, y, z, rTop, rBottom, h, color, seg = 8, open = false) {
    return this.add(new THREE.CylinderGeometry(rTop, rBottom, h, seg, 1, open), color, x, y + h / 2, z);
  }

  cone(x, y, z, r, h, color, seg = 12) {
    return this.add(new THREE.ConeGeometry(r, h, seg), color, x, y + h / 2, z);
  }

  ball(x, y, z, r, color, sy = 1, detail = 0) {
    const g = new THREE.IcosahedronGeometry(r, detail);
    g.scale(1, sy, 1);
    return this.add(g, color, x, y, z, 0, rnd() * 3, 0, 0.07);
  }

  // A rod between two points, for rails, poles and branches.
  rod(a, b, r, color, seg = 5) {
    const va = new THREE.Vector3(...a);
    const dir = new THREE.Vector3(...b).sub(va);
    const g = new THREE.CylinderGeometry(r * 0.8, r, dir.length(), seg);
    g.translate(0, dir.length() / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    return this.add(g, color, va.x, va.y, va.z);
  }

  // Gabled iron-sheet roof with a ridge along x, including ribs and gable ends.
  gable(x, y, z, w, rise, d, color, wallColor, ribs = true) {
    const slope = Math.hypot(d / 2, rise);
    const angle = Math.atan2(rise, d / 2);
    for (const side of [1, -1]) {
      this.add(new THREE.BoxGeometry(w, 0.05, slope + 0.08), color, x, y + rise / 2, z + (side * d) / 4, side * angle);
      if (ribs) {
        for (let i = -w / 2 + 0.12; i < w / 2; i += 0.22) {
          this.add(new THREE.BoxGeometry(0.05, 0.05, slope + 0.08), rnd() < 0.15 ? '#8a5a40' : '#b9bdbd',
            x + i, y + rise / 2 + 0.035, z + (side * d) / 4, side * angle);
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
    const g = mergeGeometries(this.parts, false);
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    return g;
  }

  mesh(shadow = true) {
    const m = new THREE.Mesh(this.geometry(), MATERIAL);
    m.castShadow = shadow;
    m.receiveShadow = shadow;
    return m;
  }
}
