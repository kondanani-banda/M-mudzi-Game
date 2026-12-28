// Batches building geometry into one mesh per map chunk.
//
// Every building used to be its own mesh, so a large town cost one draw call
// (and one shadow-pass draw) per building, per frame: ~400 draw calls at 260
// buildings. Buildings share a single vertex-coloured material, so they can be
// merged. Merging the whole town on each placement would be O(town), so the map
// is cut into chunks and only the touched chunk is re-merged.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MATERIAL, SOLID } from './kit.js';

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
    this.buildings = new Map(); // id -> { key, chunk, geometry, signs }
    this.chunks = new Map(); // chunk key -> { mesh, ranges, ids }
    this.signs = new SignPool(scene);
    this.dirty = new Set();
  }

  chunkOf(b) {
    return `${Math.floor(b.x / this.chunkW)},${Math.floor(b.z / this.chunkH)}`;
  }

  // True when this building is already drawn with exactly this model.
  has(id, key, b) {
    const entry = this.buildings.get(id);
    return Boolean(entry) && entry.key === key && entry.chunk === this.chunkOf(b);
  }

  // Takes ownership of a model group from createModel(): the merged bulk mesh
  // is kept for chunk merging, sign planes stay as their own meshes.
  set(id, key, b, group, cx, cz) {
    this.remove(id);
    const chunk = this.chunkOf(b);
    let geometry = null;
    const signs = [];
    for (const child of [...group.children]) {
      group.remove(child);
      // The bulk mesh shares the vertex-coloured material and can be merged;
      // sign planes carry their own texture and are instanced instead.
      if (child.material === MATERIAL) geometry = child.geometry;
      else signs.push(child);
    }
    // Bake the rotation and placement into the geometry once: chunk merges then
    // only copy buffers instead of cloning and transforming every building again.
    const ry = ((b.rot || 0) & 3) * (Math.PI / 2);
    if (geometry) {
      if (ry) geometry.applyMatrix4(new THREE.Matrix4().makeRotationY(ry));
      geometry.applyMatrix4(new THREE.Matrix4().makeTranslation(cx, 0, cz));
    }
    const cos = Math.cos(ry);
    const sin = Math.sin(ry);
    for (const s of signs) {
      const rx = s.position.x * cos + s.position.z * sin;
      const rz = -s.position.x * sin + s.position.z * cos;
      this.signs.add(id, s.material, s.geometry, cx + rx, s.position.y, cz + rz, ry + (s.rotation?.y || 0));
    }
    this.buildings.set(id, { key, chunk, geometry, signs: signs.map((s) => s.material) });
    let entry = this.chunks.get(chunk);
    if (!entry) {
      entry = { mesh: null, ranges: [], ids: new Set() };
      this.chunks.set(chunk, entry);
    }
    entry.ids.add(id);
    this.dirty.add(chunk);
  }

  remove(id) {
    const entry = this.buildings.get(id);
    if (!entry) return;
    this.buildings.delete(id);
    entry.geometry?.dispose();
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
  // Merges dirty chunks. `max` lets the caller bound how long one frame spends
  // here; whatever is left stays dirty for the next call. Returns true when
  // work remains.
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
      if (entry.mesh) {
        this.scene.remove(entry.mesh);
        entry.mesh.geometry.dispose();
      }
      return;
    }
    const parts = [];
    const ranges = [];
    let start = 0;
    for (const id of [...entry.ids].sort((a, b) => a - b)) {
      const src = this.buildings.get(id);
      if (!src?.geometry) continue;
      parts.push(src.geometry);
      ranges.push({ id, start, count: src.geometry.attributes.position.count });
      start += src.geometry.attributes.position.count;
    }
    if (!parts.length) return;
    const merged = mergeGeometries(parts, false);
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    entry.ranges = ranges;
    if (entry.mesh) {
      entry.mesh.geometry.dispose();
      entry.mesh.geometry = merged;
    } else {
      entry.mesh = new THREE.Mesh(merged, SOLID);
      entry.mesh.castShadow = true;
      entry.mesh.receiveShadow = true;
      entry.mesh.userData.chunk = key;
      this.scene.add(entry.mesh);
    }
  }

  // Meshes a ray should be tested against.
  targets(out = []) {
    for (const c of this.chunks.values()) if (c.mesh) out.push(c.mesh);
    return this.signs.meshes(out);
  }

  // Maps a raycast hit back to the building id it belongs to.
  resolve(hit) {
    const o = hit?.object;
    if (!o) return null;
    if (o.userData.sign) return this.signs.resolve(hit);
    // Merged chunk: the triangle index maps back to the building it came from.
    const vertex = (hit.faceIndex ?? 0) * 3;
    const chunk = this.chunks.get(o.userData.chunk);
    const range = chunk?.ranges.find((r) => vertex >= r.start && vertex < r.start + r.count);
    return range ? range.id : null;
  }

  stats() {
    let meshes = 0;
    let vertices = 0;
    for (const c of this.chunks.values()) {
      if (!c.mesh) continue;
      meshes++;
      vertices += c.mesh.geometry.attributes.position.count;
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
