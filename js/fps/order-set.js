import * as T from '../../vendor/three.module.js';
import { kit } from './order-models.js';
import { objective } from './last-order.js';

export function createSet(scene, plan, order, map, quality) {
  const { floor: f, spec, start, end, at } = plan,
    low = quality === 'low';
  const k = kit(low),
    { group, root, mesh: m, material: mat } = k,
    stage = group(),
    accent = mat(spec.color, true);
  const steel = 0x637288,
    carbon = 0x1b263c,
    cream = 0xffe8bc,
    ruby = 0xbb2624,
    white = mat(0xffefd0, true),
    mint = mat(0x55ffde, true);
  const box = (x, y, z, w, h, d, c, rz = 0) => m(stage, 'box', c, x, y, z, w, h, d, '', 0, 0, rz);
  const plane = (x, y, z, w, h, c) => m(stage, 'box', c, x, y, z, w, h, 0.035);
  function label(title, sub, bg = '#121b2b', fg = '#fbf5de') {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 192;
    const g = canvas.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, 768, 192);
    g.fillStyle = fg;
    g.fillRect(0, 0, 14, 192);
    g.fillRect(23, 0, 4, 192);
    g.font = 'bold 75px sans-serif';
    g.fillText(title, 54, 96, 670);
    g.font = 'bold 33px monospace';
    g.fillText(sub, 58, 158, 655);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    const material = new T.MeshBasicMaterial({ map: texture });
    k.materials.set(texture.uuid, material);
    return material;
  }
  const logo = label('CHICKEN HOUSE', 'OPEN   24 / 7     •     SINCE   3742', '#a82024'),
    ticket = label(
      spec.code + '   ' + spec.name,
      spec.title + '     /     0' + (f + 1) + '     ↑',
      '#101c2a',
      '#' + spec.color.toString(16).padStart(6, '0'),
    );
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'),
    grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'white');
  grad.addColorStop(0.4, '#ffffff55');
  grad.addColorStop(1, '#ffffff00');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new T.CanvasTexture(c),
    bloom = new T.MeshBasicMaterial({
      map: tex,
      color: spec.color,
      blending: T.AdditiveBlending,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
  k.materials.set('bloom', bloom);
  // Layer small services onto the same instanced draws as the structural kit.
  const brass = 0xa87943,
    rubber = 0x111c2b;
  if (f === 0) {
    const reception = label('受付   /   01', 'CITIZEN CHECK-IN     •     071', '#152333', '#ffd491');
    plane(-3.08, 0.57, 3.685, 1.98, 0.47, reception);
    for (const side of [-1, 1]) {
      box(-3 + side * 1.44, 0.48, 3.67, 0.09, 0.88, 0.08, steel);
      for (let i = 0; i < 6; i++) box(-3 + side * 1.24, 0.25 + i * 0.09, 3.67, 0.19, 0.035, 0.08, brass);
      box(-3 + side * 0.76, 1.65, 2.83, 0.035, 0.94, 0.08, carbon);
      // Overhead return pipes and suspension clips above the lobby.
      for (let j = 0; j < 3; j++) {
        const x = side * (2.12 + 0.39 * j);
        m(stage, 'drum', j ? steel : brass, x, 5.51, 3.5, 0.25, 12, 0.25, '', Math.PI / 2);
        for (let t = 0; t < 4; t++)
          m(stage, 'drum', rubber, x, 5.51, 1 + t * 2.2, 0.34, 0.16, 0.34, '', Math.PI / 2);
      }
      for (let i = 0; i < 9; i++) {
        const x = side * (0.48 + 0.145 * i);
        box(x, 5.78, 3.3, 0.08, 0.2, 10.2, steel);
      }
      for (const x of [1.8, 3.38, 6.92]) {
        box(side * x, 5.58, 3.3, 0.14, 0.24, 10, carbon);
        box(side * x, 5.43, 3.3, 0.07, 0.035, 9.85, x === 3.38 ? accent : white);
      }
      for (let j = 0; j < 6; j++) {
        const z = 0.42 + j * 1.67;
        if (side === 1) box(0, 5.24, z, 14.4, 0.15, 0.18, carbon);
        box(side * 2.49, 5.14, z, 1.85, 0.067, 0.22, brass);
        box(side * 7.28, 4.85, z, 0.18, 1.68, 0.18, steel, -side * 0.64);
      }
      // Ribbed reveals on the side walls, luminous vents and baseboards.
      for (let j = 0; j < 10; j++) {
        const z = 0.5 + j * 0.92;
        box(side * 8.6, 2.55, z, 0.18, 4.92, 0.16, steel);
        box(side * 8.41, 2.3, z, 0.12, 2.84, 0.07, j % 3 ? brass : accent);
        for (let t = 0; t < 3; t++) box(side * 8.42, 0.34 + t * 0.15, z, 0.18, 0.056, 0.64, steel);
      }
      for (const x of [1.26, 7.92]) {
        for (let j = 0; j < 16; j++)
          box(side * x, 0.049, 0.25 + j * 0.48, 0.068, 0.009, 0.34, j % 4 ? brass : cream);
      }
    }
    // A waiting number hangs from the central service duct.
    box(0, 4.86, 1.48, 2.22, 0.6, 0.21, rubber);
    plane(0, 4.85, 1.605, 2.06, 0.48, label('窓口   071', 'NOW SERVING    /    00:00', '#140e13', '#ff6934'));
    for (let j = 0; j < 9; j++) {
      box(-3.97 + 0.15 * j, 1.018, 3.37, 0.115, 0.024, 0.17, steel);
      box(-3.97 + 0.15 * j, 1.034, 3.37, 0.072, 0.017, 0.12, carbon);
    }
  }
  const beams = [],
    bubbles = [];
  for (let d = 8; d < end - 3; d += 8) {
    const { x, z } = at(d),
      wide = spec.room ? 9 : Math.min(8, map.widthAt(spec.sector, d)),
      h = spec.room ? 5.4 : Math.min(7, 4.55 + f * 0.68);
    box(x, h, z, wide * 2, 0.26, 0.56, carbon);
    box(x, h - 0.14, z, wide * 1.45, 0.065, 0.22, white);
    for (const a of [-1, 1]) {
      const u = x + a * (wide - 0.38);
      box(u, h * 0.5, z, 0.24, h, 0.45, steel);
      box(u - a * 0.13, h * 0.56, z + 0.23, 0.086, h * 0.73, 0.04, accent);
      box(u - a * 0.55, h - 0.62, z, 0.23, 1.58, 0.48, carbon, -a * 0.78);
      box(u - a * 0.55, h - 0.62, z + 0.25, 0.09, 1.39, 0.04, accent, -a * 0.78);
      if (!low) plane(u, h * 0.56, z + 0.27, 1.65, h, bloom);
      for (let j = 0; j < 5; j++) box(u, 0.4 + j * 0.13, z + 0.24, 0.205, 0.047, 0.04, cream, a * 0.4);
      // Bolted heels, lamp housings and alternating broken paint along the aisle.
      box(u, 0.28, z, 0.49, 0.53, 0.64, rubber);
      box(u, 0.46, z + 0.34, 0.47, 0.066, 0.052, accent);
      box(u, h - 0.13, z, 0.54, 0.47, 0.74, steel);
      box(u, h - 0.16, z + 0.38, 0.43, 0.24, 0.06, carbon);
      for (let i = 0; i < 3; i++)
        box(u - 0.14 + i * 0.14, h - 0.14, z + 0.42, 0.071, 0.13, 0.03, i === 0 ? white : accent);
      for (let i = 0; i < 8; i++) {
        const p = at(d - 7.5 + i);
        const lane = spec.room ? 2.48 : Math.min(2.58, map.widthAt(spec.sector, d - 7.5 + i) - 0.87);
        if (f !== 0 || d > 8) box(p.x + a * lane, 0.05, p.z, 0.09, 0.009, 0.71, i % 4 === 0 ? accent : steel);
      }
      if (!low) {
        box(u - a * 0.6, h + 0.16, z + 1.85, 0.23, 0.24, 3.81, steel);
        box(u - a * 0.6, h + 0.024, z + 1.85, 0.063, 0.031, 3.75, accent);
        for (let i = 0; i < 7; i++)
          box(x + a * (0.55 + i * 0.29), h + 0.61, z + 0.8, 0.13, 0.12, 7.86, carbon);
      }
      if (f === 1) {
        for (let j = 0; j < 8; j++)
          m(
            stage,
            'tip',
            0xbdeeff,
            u - a * (0.48 + j * 0.32),
            h - 0.56,
            z + 0.22,
            0.18,
            0.45 + 1.1 * Math.abs(Math.sin(j + d)),
            0.2,
            '',
            Math.PI,
          );
        for (let j = 0; j < 3; j++) box(u - a * 0.32, h * 0.5 + j * 0.65, z, 0.21, 0.4, 0.39, accent);
      }
      if (f === 0 && d === 8) {
        const cx = a * 5.6;
        box(cx, 3.92, z + 0.9, 3.76, 1, 0.31, carbon);
        plane(cx, 3.92, z + 1.08, 3.5, 0.88, logo);
        for (const side of [-1, 1]) box(cx + side * 1.51, 5.2, z + 0.94, 0.08, 1.65, 0.08, steel);
        box(cx, 3.42, z + 1, 3.45, 0.044, 0.14, white);
      }
    }
    if (d === 8 || d === 40) {
      plane(x, 3.58, z + 0.29, 4.45, 1.11, ticket);
      for (const a of [-1, 1]) box(x + a * 1.94, (h + 4) / 2, z + 0.25, 0.064, h - 4, 0.09, steel);
    }
    if (f === 1) for (let j = 0; j < 5; j++) box(x, 0.057, z - j * 0.38, 3.6, 0.013, 0.065, accent);
    if (f === 2 && d > 8 && d < 65) {
      for (const a of [-1, 1]) {
        const u = x + a * (wide - 1.2);
        for (const y of [0.4, 4.68]) m(stage, 'drum', steel, u, y, z, 2, 0.7, 2);
        for (const y of [0.81, 4.27]) m(stage, 'ring', accent, u, y, z, 1.93, 1.93, 1, '', Math.PI / 2);
        const glass = mat(0x37d8ae);
        glass.transparent = true;
        glass.opacity = 0.32;
        glass.depthWrite = false;
        m(stage, 'drum', glass, u, 2.5, z, 1.77, 3.6, 1.77);
        m(stage, 'orb', 0xb1de76, u, 2.72, z, 0.88, 1.18, 1.1, '', 0.65);
        m(stage, 'orb', 0x6f9138, u, 2.06, z - 0.14, 0.55, 1.26, 0.7, '', -0.35);
        for (let j = 0; j < 4; j++)
          m(
            stage,
            'tip',
            0xdaeed3,
            u + (j % 2 ? 1 : -1) * 0.3,
            1.7 + j * 0.18,
            z + 0.25,
            0.22,
            1,
            0.21,
            '',
            2.48,
            0,
            j % 2 ? 0.44 : -0.44,
          );
        for (let j = 0; j < 3; j++)
          bubbles.push(
            m(stage, 'orb', accent, u + Math.sin(j * 3.5 + d) * 0.52, 2, z + 0.51, 0.059, 0.059, 0.059),
          );
        if (!low) plane(u, 2.6, z + 0.92, 4.25, 5.5, bloom);
      }
    }
  }
  if (f === 3 || f === 5) {
    const diner = f === 5;
    for (const a of [-1, 1])
      for (let d = 9; d < end - 5; d += 8) {
        const x = a * 5,
          z = start - d;
        if (diner) {
          box(x, 1.1, z, 4.1, 0.14, 2.1, cream);
          for (const b of [-1, 1]) {
            box(x, 0.64, z + b * 1.24, 4, 0.36, 0.65, ruby);
            box(x, 1.06, z + b * 1.59, 4, 1.22, 0.17, ruby);
            m(stage, 'drum', cream, x + b, 1.2, z, 0.68, 0.05, 0.68);
            m(stage, 'drum', ruby, x + b * 0.48, 1.32, z, 0.2, 0.36, 0.2);
          }
          box(x, 3.98, z, 0.04, 2.2, 0.04, carbon);
          m(stage, 'tip', ruby, x, 2.95, z, 1.5, 0.75, 1.5);
          m(stage, 'orb', white, x, 2.62, z, 0.5, 0.35, 0.5);
        } else {
          for (const y of [0.74, 2]) {
            box(x, y, z + 1.01, 3.76, 1.09, 0.08, 0x466480);
            box(x, y - 0.35, z + 1.08, 3.55, 0.29, 0.19, cream);
            box(x + 1.3, y - 0.17, z + 1.11, 0.81, 0.21, 0.19, 0xcaa289);
            for (let n = 0; n < 8; n++) box(x - 1.75 + n * 0.19, y, z + 1.21, 0.16, 1.12, 0.09, 0x974d44);
            box(x, y + 0.54, z + 1.14, 3.6, 0.05, 0.13, accent);
          }
        }
      }
    plane(0, 3.4, start - end + 0.18, 6, 1.5, logo);
    for (const x of [-8.4, 8.4]) box(x, 2.42, start - end / 2, 1, 5, end, 0x813333);
  }
  if (f === 4) {
    for (const a of [-1, 1])
      for (const d of [14, 32]) {
        const x = 5 * a,
          z = start - d;
        for (let j = 0; j < 19; j++) {
          box(x, 0.4 + j * 0.22, z + 1.55, 2, 0.15, 0.12, steel);
          box(x + 0.5, 0.41 + j * 0.22, z + 1.64, 0.72, 0.05, 0.05, j % 3 ? accent : white);
        }
      }
    for (let j = 0; j < 6; j++)
      beams.push(m(root, 'ring', accent, 0, 5, start - 44, 5 + j * 1.95, 5 + j * 1.95, 1.1));
  }
  if (f === 6) {
    for (let i = 0; i < 24; i++)
      for (const a of [-1, 1])
        box(a * 9, 0.15, start - 41 - i * 1.42, 0.23, 0.18, 0.85, i % 4 ? accent : white);
    for (const a of [-1, 1])
      for (let i = 0; i < 6; i++) box(a * 16, 6.3, start - 40 - i * 5, 0.44, 12, 0.48, accent, -a * 0.26);
  }
  if (f !== 6) {
    const z = start - end + 0.04;
    box(0, 2.27, z, 5.2, 4.6, 0.2, steel);
    for (const a of [-1, 1]) {
      box(a * 1.09, 2, z + 0.15, 2.1, 4, 0.13, carbon);
      box(a * 2.12, 2, z + 0.24, 0.086, 4, 0.055, mint);
      for (let j = 0; j < 4; j++) box(a * 0.45, 1.1 + j * 0.57, z + 0.26, 1.15, 0.1, 0.08, accent, -a * 0.5);
    }
    plane(0, 3.47, z + 0.24, 3.5, 0.88, label('↑  ' + spec.code + '   /   LIFT', 'CH     •     STAFF ONLY'));
  }
  // Scanner hoops are holograms: the player can walk through their volumes.
  const tags = [...plan.tasks, plan.exit, ...(plan.evidence ? [plan.evidence] : [])].map((target) => {
    const p = group(root, target.x, 0, target.z),
      col = target === plan.evidence ? white : mint;
    m(p, 'ring', col, 0, 0.12, 0, 1.68, 1.68, 1, '', Math.PI / 2);
    for (const a of [-1, 1]) m(p, 'box', col, a * 0.19, 2.23, 0, 0.54, 0.084, 0.1, '', 0, 0, a * 0.56);
    m(
      p,
      'box',
      label(target.label, '[ E ]   /   ' + spec.code + '     •     071', '#06221f', '#86ffdb'),
      0,
      1.64,
      0,
      2.42,
      0.61,
      0.04,
    );
    return { p, target };
  });
  const bomb = group(),
    sentry = group(),
    head = group(sentry, 0, 0.95, 0);
  m(bomb, 'drum', carbon, 0, 0.15, 0, 0.66, 0.22, 0.66);
  m(bomb, 'ring', accent, 0, 0.28, 0, 0.58, 0.58, 1, '', Math.PI / 2);
  m(bomb, 'orb', white, 0, 0.28, 0, 0.14, 0.14, 0.14);
  for (const a of [-1, 1]) {
    m(sentry, 'box', steel, a * 0.24, 0.45, 0, 0.12, 0.95, 0.32, '', 0, 0, a * 0.48);
    m(head, 'box', carbon, a * 0.26, 0, 0.23, 0.18, 0.25, 0.85);
    m(head, 'box', mint, a * 0.26, 0, 0.68, 0.12, 0.12, 0.06);
  }
  m(head, 'orb', cream, 0, 0, 0, 0.64, 0.62, 0.64);
  m(head, 'box', mint, 0, 0, 0.31, 0.24, 0.11, 0.12);
  bomb.visible = sentry.visible = false;
  const spot = new T.PointLight(spec.color, 48, 18, 1.8);
  root.add(spot);
  k.pack(stage);
  scene.add(root);
  function update(t, p, state) {
    const d = start - p.z + 5;
    spot.position.set(at(d).x, 3.65, p.z - 5);
    for (const tag of tags) {
      tag.p.visible =
        tag.target === plan.evidence
          ? !order.evidence
          : tag.target === objective(order, plan) && (f !== 4 || order.step > 0);
      const range = Math.hypot(p.x - tag.target.x, p.z - tag.target.z);
      tag.p.scale.setScalar(Math.min(1, Math.max(0.32, range / 4)));
      tag.p.position.y = 0.055 * Math.sin(t * 3);
      tag.p.rotation.y = Math.atan2(p.x - tag.target.x, p.z - tag.target.z);
    }
    beams.forEach((o, i) => (o.rotation.y = Math.sin(t + i * 0.48) * 0.48));
    bubbles.forEach((o, i) => (o.position.y = 1 + ((i * 3.31 + t * 0.6) % 3.2)));
    bomb.visible = !!state.bomb;
    sentry.visible = !!state.sentry;
    if (state.bomb) bomb.position.set(state.bomb.x, 0, state.bomb.z);
    if (state.sentry) {
      sentry.position.set(state.sentry.x, 0, state.sentry.z);
      head.rotation.y = state.sentry.yaw;
    }
  }
  return { update, dispose: k.dispose };
}
