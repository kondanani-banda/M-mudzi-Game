// Batches building geometry into merged meshes per map chunk & PBR material class.
//
// Every building used to be its own mesh, so a large town cost one draw call
// (and one shadow-pass draw) per building, per frame: ~400 draw calls at 260
// buildings. Buildings share three PBR material classes (masonry/thatch, metal,
// and glass), so each chunk costs only 1–3 draw calls regardless of town size.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLASS, MATERIAL, METAL, SOLID } from './kit.js';

const BUCKETS = [
  ['solid', SOLID],
  ['metal', METAL],
  ['glass', GLASS],
];

// Signs share one texture per wording, so every sign in the town can be an
// instance of one mesh per wording: 17 draw calls for a whole city, however
// many shops it has.
class SignPool {
  constructor(scene) {
    this.scene = scene;
    this.pools = new Map(); // material -> { material, geometry, members, mesh }
    this.byMesh = new Map(); // mesh -> pool
  }

  poolFor(material, geometry) {
    let pool = this.pools.get(material);
    if (pool) {
      geometry.dispose(); // same plane as the pool's
      return pool;
    }
    pool = { material, geometry, members: [], mesh: null };
    this.pools.set(material, pool);
    return pool;
  }

  add(id, material, geometry, x, y, z, ry = 0) {
    const pool = this.poolFor(material, geometry);
    pool.members.push({ id, x, y, z, ry });
    this.grow(pool);
  }

  remove(id) {
    for (const pool of this.pools.values()) {
      const at = pool.members.findIndex((m) => m.id === id);
      if (at < 0) continue;
      pool.members.splice(at, 1);
      this.grow(pool);
    }
  }

  grow(pool) {
    const needed = pool.members.length;
    if (!pool.mesh) {
      if (!needed) return;
      pool.mesh = new THREE.InstancedMesh(pool.geometry, pool.material, Math.max(8, needed));
      pool.mesh.count = 0;
      pool.mesh.frustumCulled = false;
      pool.mesh.userData.sign = true;
      this.scene.add(pool.mesh);
      this.byMesh.set(pool.mesh, pool);
    } else if (needed > pool.mesh.instanceMatrix.count) {
      const capacity = pool.mesh.instanceMatrix.count;
      let grown = capacity * 2;
      while (grown < needed) grown *= 2;
      const mesh = new THREE.InstancedMesh(pool.geometry, pool.material, grown);
      mesh.frustumCulled = false;
      mesh.userData.sign = true;
      mesh.instanceMatrix.array.set(pool.mesh.instanceMatrix.array.subarray(0, capacity * 16));
      this.scene.remove(pool.mesh);
      pool.mesh.dispose();
      this.byMesh.delete(pool.mesh);
      pool.mesh = mesh;
      this.byMesh.set(mesh, pool);
      this.scene.add(mesh);
    }
    const matrix = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const scale = new THREE.Vector3(1, 1, 1);
    pool.members.forEach((m, i) => {
      quat.setFromAxisAngle(up, m.ry || 0);
      matrix.compose(pos.set(m.x, m.y, m.z), quat, scale);
      pool.mesh.setMatrixAt(i, matrix);
    });
    pool.mesh.count = needed;
    pool.mesh.instanceMatrix.needsUpdate = true;
  }

  meshes(out = []) {
    for (const pool of this.pools.values()) if (pool.mesh?.count) out.push(pool.mesh);
    return out;
  }

  // Building id behind a hit sign instance.
  resolve(hit) {
    const pool = this.byMesh.get(hit.object);
    return pool?.members[hit.instanceId]?.id ?? null;
  }

  clear() {
    for (const pool of this.pools.values()) {
      if (!pool.mesh) continue;
      this.scene.remove(pool.mesh);
      pool.mesh.dispose();
      pool.geometry.dispose();
    }
    this.pools.clear();
    this.byMesh.clear();
  }
}

export class BuildingBatch {
  constructor(scene, chunkW = 14, chunkH = 11) {
    this.scene = scene;
    this.chunkW = chunkW;
    this.chunkH = chunkH;
    this.buildings = new Map(); // id -> { key, chunk, geoms, signs }
    this.chunks = new Map(); // chunk key -> { meshes: { solid, metal, glass }, ids }
    this.signs = new SignPool(scene);
    this.dirty = new Set();
  }

  chunkOf(b) {
    return `${Math.floor(b.x / this.chunkW)},${Math.floor(b.z / this.chunkH)}`;
  }

  // True when this building is already drawn with exactly this model at its current tile.
  has(id, key, b) {
    const entry = this.buildings.get(id);
    return Boolean(entry) && entry.key === key && entry.x === b.x && entry.z === b.z && entry.chunk === this.chunkOf(b);
  }

  // Takes ownership of a model group from createModel(): bulk meshes are kept
  // by PBR material class for chunk merging, sign planes are instanced instead.
  set(id, key, b, group, cx, cz) {
    this.remove(id);
    const chunk = this.chunkOf(b);
    const geoms = { solid: null, metal: null, glass: null };
    const signs = [];
    for (const child of [...group.children]) {
      group.remove(child);
      if (child.material === MATERIAL || child.material === SOLID) geoms.solid = child.geometry;
      else if (child.material === METAL) geoms.metal = child.geometry;
      else if (child.material === GLASS) geoms.glass = child.geometry;
      else signs.push(child);
    }
    // Bake rotation and placement into each geometry once so chunk merges only
    // copy buffers instead of transforming every building repeatedly.
    const ry = ((b.rot || 0) & 3) * (Math.PI / 2);
    const rotMat = ry ? new THREE.Matrix4().makeRotationY(ry) : null;
    const transMat = new THREE.Matrix4().makeTranslation(cx, 0, cz);
    for (const g of Object.values(geoms)) {
      if (!g) continue;
      if (rotMat) g.applyMatrix4(rotMat);
      g.applyMatrix4(transMat);
    }
    const cos = Math.cos(ry);
    const sin = Math.sin(ry);
    for (const s of signs) {
      const rx = s.position.x * cos + s.position.z * sin;
      const rz = -s.position.x * sin + s.position.z * cos;
      this.signs.add(id, s.material, s.geometry, cx + rx, s.position.y, cz + rz, ry + (s.rotation?.y || 0));
    }
    this.buildings.set(id, { key, x: b.x, z: b.z, chunk, geoms, signs: signs.map((s) => s.material) });
    let entry = this.chunks.get(chunk);
    if (!entry) {
      entry = { meshes: {}, ids: new Set() };
      this.chunks.set(chunk, entry);
    }
    entry.ids.add(id);
    this.dirty.add(chunk);
  }

  remove(id) {
    const entry = this.buildings.get(id);
    if (!entry) return;
    this.buildings.delete(id);
    for (const g of Object.values(entry.geoms)) g?.dispose();
    if (entry.signs?.length) this.signs.remove(id);
    const chunk = this.chunks.get(entry.chunk);
    if (chunk) {
      chunk.ids.delete(id);
      this.dirty.add(entry.chunk);
    }
  }

  ids() {
    return this.buildings.keys();
  }

  // Re-merges the chunks touched since the last flush.
  flush(max = Infinity) {
    if (max <= 0) return this.dirty.size > 0;
    for (const key of this.dirty) {
      this.dirty.delete(key);
      this.rebuild(key);
      max -= 1;
      if (max <= 0) break;
    }
    return this.dirty.size > 0;
  }

  rebuild(key) {
    const entry = this.chunks.get(key);
    if (!entry) return;
    if (!entry.ids.size) {
      this.chunks.delete(key);
      for (const mesh of Object.values(entry.meshes)) {
        if (!mesh) continue;
        this.scene.remove(mesh);
        mesh.geometry.dispose();
      }
      entry.meshes = {};
      return;
    }
    const sortedIds = [...entry.ids].sort((a, b) => a - b);
    for (const [bucket, mat] of BUCKETS) {
      const parts = [];
      const ranges = [];
      let start = 0;
      for (const id of sortedIds) {
        const src = this.buildings.get(id);
        const g = src?.geoms?.[bucket];
        if (!g) continue;
        parts.push(g);
        ranges.push({ id, start, count: g.attributes.position.count });
        start += g.attributes.position.count;
      }
      if (!parts.length) {
        const old = entry.meshes[bucket];
        if (old) {
          this.scene.remove(old);
          old.geometry.dispose();
          delete entry.meshes[bucket];
        }
        continue;
      }
      const merged = mergeGeometries(parts, false);
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      if (entry.meshes[bucket]) {
        entry.meshes[bucket].geometry.dispose();
        entry.meshes[bucket].geometry = merged;
        entry.meshes[bucket].userData.ranges = ranges;
      } else {
        const mesh = new THREE.Mesh(merged, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData = { chunk: key, bucket, ranges };
        this.scene.add(mesh);
        entry.meshes[bucket] = mesh;
      }
    }
  }

  // Meshes a ray should be tested against.
  targets(out = []) {
    for (const c of this.chunks.values()) {
      for (const mesh of Object.values(c.meshes)) if (mesh) out.push(mesh);
    }
    return this.signs.meshes(out);
  }

  // Maps a raycast hit back to the building id it belongs to.
  resolve(hit) {
    const o = hit?.object;
    if (!o) return null;
    if (o.userData.sign) return this.signs.resolve(hit);
    const vertex = (hit.faceIndex ?? 0) * 3;
    const ranges = o.userData.ranges;
    const range = ranges?.find((r) => vertex >= r.start && vertex < r.start + r.count);
    return range ? range.id : null;
  }

  stats() {
    let meshes = 0;
    let vertices = 0;
    for (const c of this.chunks.values()) {
      for (const mesh of Object.values(c.meshes)) {
        if (!mesh) continue;
        meshes++;
        vertices += mesh.geometry.attributes.position.count;
      }
    }
    return { meshes, vertices, signs: this.signs.meshes().length, buildings: this.buildings.size };
  }

  clear() {
    for (const id of [...this.buildings.keys()]) this.remove(id);
    this.flush();
    this.signs.clear();
    this.chunks.clear();
    this.buildings.clear();
    this.dirty.clear();
  }
}
