// Bake static meshes that share a material into a few big meshes (binned along the run so
// frustum culling still works). Cuts hundreds of draw calls for signs, posts, huts, etc.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function mergeStatic(root: THREE.Object3D, opts: { binSize?: number; skip?: Set<THREE.Object3D> } = {}): { before: number; after: number } {
  const bin = opts.binSize ?? 256;
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map<string, { mat: THREE.Material; cast: boolean; recv: boolean; geos: THREE.BufferGeometry[]; meshes: THREE.Mesh[] }>();
  const candidates: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || (m as unknown as THREE.SkinnedMesh).isSkinnedMesh) return;
    if (opts.skip?.has(m) || m.userData.dynamic) return;
    if (Array.isArray(m.material)) return;
    candidates.push(m);
  });
  let before = 0;
  const pos = new THREE.Vector3();
  for (const m of candidates) {
    before++;
    const g = m.geometry;
    const attrs = Object.keys(g.attributes).sort().join(',');
    m.getWorldPosition(pos);
    const key = `${(m.material as THREE.Material).uuid}|${m.castShadow}|${m.receiveShadow}|${attrs}|${Math.floor(pos.z / bin)}|${Math.floor(pos.x / (bin * 2))}`;
    let e = groups.get(key);
    if (!e) groups.set(key, (e = { mat: m.material as THREE.Material, cast: m.castShadow, recv: m.receiveShadow, geos: [], meshes: [] }));
    const baked = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    // morph targets / groups would not survive a merge
    baked.clearGroups();
    e.geos.push(baked);
    e.meshes.push(m);
  }
  let after = 0;
  for (const e of groups.values()) {
    if (e.meshes.length < 2) {
      e.geos.forEach((g) => g.dispose());
      after++;
      continue;
    }
    const merged = mergeGeometries(e.geos, false);
    e.geos.forEach((g) => g.dispose());
    if (!merged) {
      after += e.meshes.length;
      continue;
    }
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, e.mat);
    mesh.castShadow = e.cast;
    mesh.receiveShadow = e.recv;
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
    for (const m of e.meshes) m.removeFromParent();
    after++;
  }
  // drop groups left empty
  const empties: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (o !== root && !(o as THREE.Mesh).isMesh && o.children.length === 0 && o.type === 'Group') empties.push(o);
  });
  empties.forEach((o) => o.removeFromParent());
  return { before, after };
}
