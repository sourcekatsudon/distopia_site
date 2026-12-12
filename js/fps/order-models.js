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
export function createOrganic(type, { quality }) {
  const k = kit(quality === 'low'),
    { root, group, mesh: m, material, hitMeshes } = k;
  const guard = type === 'guard',
    boss = type === 'director',
    hound = type === 'hound';
  const dark = 0x192237,
    porcelain = 0xe1d5ae,
    red = 0xb33829,
    skin = 0xd79771;
  const glow = material(guard ? 0xffbf50 : boss ? 0xff1158 : hound ? 0xff6a19 : 0x9cff22, true);
  const body = group(root),
    joints = [],
    halo = [],
    eyes = [];
  if (guard) {
    // Cap, exposed face, padded work jacket, name tag, headset and utility belt.
    m(body, 'orb', red, 0, 1.32, 0, 0.74, 0.82, 0.44, 'body');
    m(body, 'box', dark, 0, 1.31, 0.15, 0.52, 0.46, 0.19, 'body');
    m(body, 'box', porcelain, 0.13, 1.4, 0.253, 0.17, 0.068, 0.02);
    m(body, 'drum', dark, 0, 1, 0, 0.61, 0.13, 0.43, 'body');
    m(body, 'orb', skin, 0, 1.81, 0.03, 0.395, 0.49, 0.4, 'head');
    m(body, 'orb', dark, 0, 1.985, 0, 0.465, 0.26, 0.45, 'head');
    m(body, 'box', red, 0, 1.975, 0.21, 0.42, 0.044, 0.25);
    m(body, 'box', dark, 0, 1.85, 0.18, 0.36, 0.1, 0.09);
    m(body, 'box', glow, 0, 1.86, 0.23, 0.31, 0.035, 0.02);
    for (const a of [-1, 1]) {
      m(body, 'orb', dark, 0.206 * a, 1.86, 0, 0.09, 0.2, 0.18);
      m(body, 'box', dark, 0.26 * a, 0.96, 0.08, 0.14, 0.2, 0.24);
      const leg = group(body, 0.16 * a, 0.96, 0),
        arm = group(body, 0.36 * a, 1.55, 0);
      m(leg, 'orb', 0x435572, 0, -0.26, 0, 0.285, 0.63, 0.35, 'limb');
      m(leg, 'drum', dark, 0, -0.66, 0, 0.22, 0.54, 0.25, 'limb');
      m(leg, 'box', dark, 0, -0.86, 0.055, 0.245, 0.17, 0.39);
      m(arm, 'orb', red, 0.03 * a, -0.16, 0.045, 0.27, 0.5, 0.27, 'limb', -0.3);
      m(arm, 'drum', porcelain, 0.03 * a, -0.19, 0.046, 0.27, 0.07, 0.27, '', -0.3);
      m(arm, 'orb', dark, -0.09 * a, -0.25, 0.27, 0.21, 0.22, 0.55, 'limb', 0.2, -a * 0.55);
      joints.push({ leg, arm, a });
    }
    m(body, 'box', 0x364357, 0, 1.36, 0.52, 0.18, 0.24, 0.64, 'body');
    m(body, 'box', glow, 0, 1.39, 0.849, 0.09, 0.065, 0.02);
  } else if (boss) {
    // Corporate porcelain mask suspended inside a moving mechanical iris.
    m(body, 'orb', dark, 0, 2, 0, 3.2, 3.65, 2.3, 'body');
    m(body, 'orb', porcelain, 0, 2, 0.62, 2.75, 3.25, 1.56, 'body');
    m(body, 'orb', dark, 0, 2.14, 1.22, 2.38, 1.1, 0.68, 'body');
    m(body, 'orb', glow, 0, 2.14, 1.57, 0.85, 0.85, 0.46, 'core');
    m(body, 'orb', dark, 0, 2.14, 1.8, 0.18, 0.66, 0.07, 'core');
    for (let i = 0; i < 3; i++)
      halo.push(m(body, 'ring', i === 1 ? glow : porcelain, 0, 2, -0.25, 4 + i * 0.55, 4 + i * 0.55, 1));
    for (let i = -3; i <= 3; i++) m(body, 'box', dark, i * 0.19, 1.1 + i * i * 0.026, 1.29, 0.1, 0.27, 0.12);
    for (let n = 0; n < 16; n++) {
      const a = (n * Math.PI) / 8;
      m(body, 'tip', glow, Math.sin(a) * 2.5, 2 + Math.cos(a) * 2.5, 0, 0.24, 0.76, 0.25, '', 0, 0, -a);
    }
  } else {
    const shell = hound ? 0x922648 : 0x395971,
      tissue = hound ? 0xe48857 : 0xafdd66;
    const y = hound ? 0.91 : 1.28;
    m(body, 'orb', shell, 0, y, 0, 0.95, 1.04, 1.93, 'body');
    m(body, 'orb', tissue, 0, y - 0.08, 0.37, 0.72, 0.82, 1.5, 'body');
    m(body, 'orb', shell, 0, y + 0.17, 0.85, 1, 0.84, 0.95, 'head');
    m(body, 'orb', dark, 0, y + 0.03, 1.19, 0.84, 0.55, 0.36, 'head');
    for (let n = -2; n <= 2; n++) {
      m(body, 'tip', porcelain, n * 0.126, y + 0.1, 1.34, 0.105, 0.27, 0.1, '', Math.PI);
      m(body, 'tip', tissue, 0, y + 0.65, n * 0.33, 0.26, 0.63 - 0.05 * n, 0.3, '', -0.55);
    }
    for (const a of [-1, 1]) {
      for (let n = 0; n < 3; n++)
        eyes.push(
          m(
            body,
            'orb',
            glow,
            a * (0.18 + n * 0.105),
            y + 0.32 + n * 0.045,
            1.284 - n * 0.064,
            0.145,
            0.13,
            0.14,
          ),
        );
      for (const b of [-1, 1]) {
        const leg = group(body, 0.31 * a, y, 0.55 * b);
        m(leg, 'orb', shell, a * 0.21, -0.2, -b * 0.13, 0.34, 0.78, 0.46, 'limb', 0.56 * b, 0, 0.62 * a);
        m(leg, 'tip', tissue, a * 0.45, -y * 0.67, 0, 0.28, y * 0.86, 0.3, 'limb', Math.PI - 0.42 * b);
        joints.push({ leg, a: a * b });
      }
      if (!hound)
        for (let i = 0; i < 3; i++)
          m(body, 'orb', glow, a * 0.42, y + 0.38, -0.34 * i, 0.52, 0.77, 0.61, 'core');
    }
  }
  k.pack(body);
  function update(dt, t, s = {}) {
    const wave = Math.sin(t * (guard ? 9 : 14)),
      wind = s.telegraph > 0,
      kick = s.stagger > 0;
    body.position.y = boss
      ? 0.52 + 0.21 * Math.sin(t * 2)
      : wind && !guard
        ? -0.22
        : s.state === 'LUNGE'
          ? 0.4
          : s.moving
            ? Math.abs(wave) * 0.062
            : 0;
    body.rotation.x = kick ? -0.21 : wind ? 0.13 : 0;
    for (const { leg, arm, a } of joints) {
      leg.rotation.x = s.moving ? wave * a * 0.47 : 0;
      if (arm) arm.rotation.x = wind ? -0.8 : s.state === 'ATTACK' ? -0.3 : 0;
    }
    halo.forEach((o, i) => {
      o.rotation.y = Math.sin(t * (i + 1)) * 0.7;
      o.rotation.x = Math.cos(t * 0.88 + i) * 0.52;
    });
    for (const eye of eyes) eye.scale.y = wind ? 0.24 : 0.13;
    glow.color
      .setHex(wind ? 0xff2010 : guard ? 0xffbf50 : boss ? 0xff1158 : hound ? 0xff6a19 : 0x9cff22)
      .multiplyScalar(wind ? 5 : 2);
  }
  return {
    root,
    hitMeshes,
    update,
    dispose: k.dispose,
    reset() {
      update(0, 0);
    },
  };
}
