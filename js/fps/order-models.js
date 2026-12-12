import * as T from '../../vendor/three.module.js';

// Rigs face +Z. Parts use dimensions (not radii), including collision surfaces.
export function kit(low = false) {
  const root = new T.Group(),
    materials = new Map(),
    hitMeshes = [],
    batches = [];
  const geo = {
    box: new T.BoxGeometry(),
    orb: new T.SphereGeometry(0.5, low ? 8 : 14, low ? 6 : 10),
    drum: new T.CylinderGeometry(0.5, 0.5, 1, low ? 10 : 20),
    tip: new T.ConeGeometry(0.5, 1, low ? 6 : 12),
    ring: new T.TorusGeometry(0.47, 0.03, 6, low ? 18 : 40),
  };
  function group(p = root, x = 0, y = 0, z = 0) {
    const o = new T.Group();
    p.add(o);
    o.position.set(x, y, z);
    return o;
  }
  function material(c, glow = false) {
    if (c.isMaterial) return c;
    const id = c + '-' + glow;
    if (!materials.has(id))
      materials.set(
        id,
        glow
          ? new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(2.1) })
          : new T.MeshStandardMaterial({ color: c, roughness: 0.52, metalness: 0.18 }),
      );
    return materials.get(id);
  }
  function mesh(p, g, c, x, y, z, w, h, d, part = '', rx = 0, ry = 0, rz = 0) {
    const o = new T.Mesh(geo[g], material(c));
    p.add(o);
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    o.rotation.set(rx, ry, rz);
    if (part) {
      o.userData = {
        part,
        multiplier: part === 'head' ? 1.7 : part === 'core' ? 1.55 : part === 'limb' ? 0.8 : 1,
      };
      hitMeshes.push(o);
    }
    return o;
  }
  // Batch rigid decorations within the same pivot. Leave hit surfaces raycastable.
  function pack(p) {
    const bins = new Map();
    for (const o of p.children)
      if (o.isMesh && !o.userData.part && !o.material.transparent) {
        const id = o.geometry.id + '-' + o.material.id;
        if (!bins.has(id)) bins.set(id, []);
        bins.get(id).push(o);
      }
    for (const list of bins.values())
      if (list.length > 1) {
        const im = new T.InstancedMesh(list[0].geometry, list[0].material, list.length);
        list.forEach((o, i) => {
          o.updateMatrix();
          im.setMatrixAt(i, o.matrix);
          p.remove(o);
        });
        p.add(im);
        batches.push(im);
      }
  }
  function dispose() {
    root.removeFromParent();
    for (const g of Object.values(geo)) g.dispose();
    for (const m of materials.values()) {
      m.map?.dispose();
      m.dispose();
    }
    for (const im of batches) im.dispose();
    root.clear();
  }
  return { root, mesh, group, pack, material, materials, hitMeshes, dispose };
}
