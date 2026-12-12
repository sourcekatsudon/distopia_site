import * as T from '../../vendor/three.module.js';
import { seededRandom } from './simulation.js';
import { fracture, panelGrid } from './breach.js';
import { makePanelMaterial, panelGeometry } from './panel-art.js';

function dustMap() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d'),
    r = seededRandom(9);
  for (let i = 0; i < 36; i++) {
    const x = 14 + r() * 36,
      y = 14 + r() * 36;
    const grad = g.createRadialGradient(x, y, 0, x, y, 9 + r() * 5);
    grad.addColorStop(0, '#ffffff7e');
    grad.addColorStop(1, '#ffffff00');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  return new T.CanvasTexture(canvas);
}

export function createBreachFX(root, low, motion, onLand) {
  const materials = new Map(),
    panels = new Set(),
    rand = seededRandom(173);
  const capacity = low ? 54 : 168,
    maxChunks = low ? 4 : 10;
  const outline = new T.Shape();
  outline.moveTo(-0.49, -0.34);
  for (const [x, y] of [
    [-0.1, -0.5],
    [0.47, -0.26],
    [0.23, 0.19],
    [-0.41, 0.47],
  ])
    outline.lineTo(x, y);
  outline.closePath();
  const plate = new T.ExtrudeGeometry(outline, {
    depth: 0.78,
    bevelSegments: 1,
    bevelThickness: 0.11,
    bevelSize: 0.042,
  });
  plate.translate(0, 0, -0.39);
  const paint = new T.MeshStandardMaterial({ roughness: 0.64, metalness: 0.24 });
  const bits = new T.InstancedMesh(plate, paint, capacity),
    dummy = new T.Object3D(),
    color = new T.Color();
  bits.instanceMatrix.setUsage(T.DynamicDrawUsage);
  bits.frustumCulled = false;
  bits.count = 0;
  bits.visible = false;
  root.add(bits);
  const smoke = new T.SpriteMaterial({
    map: dustMap(),
    color: 0xc8ac8c,
    depthWrite: false,
    transparent: true,
  });
  const plume = Array.from({ length: low ? 4 : 10 }, () => {
    const sprite = new T.Sprite(smoke.clone());
    sprite.visible = false;
    root.add(sprite);
    return sprite;
  });
  let n = 0;
  const chips = [],
    chunks = [];
  function puff(p, size) {
    if (!motion()) return;
    const o = plume[n++ % plume.length];
    o.position.copy(p);
    o.visible = true;
    o.material.rotation = rand() * 6;
    o.userData = { time: 0, size };
    o.material.opacity = 0.46;
    o.scale.setScalar(size * 0.45);
  }
  function chip(x, y, z, w, h, side, lift) {
    if (chips.length >= capacity) chips.shift();
    const s = 0.29 + rand() ** 1.5 * 0.87;
    chips.push({
      x,
      y,
      z,
      w: w * s,
      h: h * s * (0.42 + rand() * 0.92),
      d: 0.018 + rand() * 0.042,
      vx: (rand() - 0.5) * 3.1,
      vy: lift * (0.4 + rand() * 1.8),
      vz: side * (0.5 + rand() * 2.4),
      a: rand() * 6,
      b: rand() * 6,
      spin: (rand() - 0.5) * 15,
      life: 5 + rand() * 4,
      rest: false,
      color: [0x803424, 0x435564, 0xb1aa91, 0x364253, 0x776451][Math.floor(rand() * 5)],
    });
  }
  function clearChunk(c) {
    c.mesh.removeFromParent();
    c.mesh.geometry.dispose();
  }
  function launch(grid, group, material, side) {
    if (chunks.length >= maxChunks) clearChunk(chunks.shift());
    const { dx, dy, nx, box } = grid;
    const center = new T.Vector3(0, 0, (box.minZ + box.maxZ) / 2);
    for (const i of group) {
      center.x += ((i % nx) + 0.5) * dx;
      center.y += (Math.floor(i / nx) + 0.5) * dy;
    }
    center.x = box.minX + center.x / group.length;
    center.y = box.minY + center.y / group.length;
    const geo = panelGeometry(grid, group, center);
    geo.computeBoundingBox();
    const mesh = new T.Mesh(geo, material);
    mesh.position.copy(center);
    mesh.castShadow = !low;
    root.add(mesh);
    chunks.push({
      mesh,
      vy: 0.52,
      vz: side * (0.5 + rand()),
      tilt: side * (1.4 + rand()),
      turn: rand() - 0.5,
      depth: (box.maxZ - box.minZ) / 2,
      bottom: -geo.boundingBox.min.y,
      count: group.length,
    });
  }
  function attach(o) {
    const { d, state } = o,
      style = d.style || d.type;
    const grid = (o.grid = panelGrid(d, state));
    if (!materials.has(style)) materials.set(style, makePanelMaterial(style, low));
    o.skin = new T.Mesh(panelGeometry(grid, null, d.position), materials.get(style));
    o.skin.castShadow = !low;
    o.skin.receiveShadow = true;
    o.skin.visible = state.hp > 0;
    o.group.add(o.skin);
    panels.add(o);
  }
  function detach(o) {
    if (panels.delete(o)) o.skin.geometry.dispose();
  }
  function damage(o, point, amount, dir) {
    const { grid, skin, state, d } = o;
    const result = fracture(grid, state, point, amount);
    skin.geometry.dispose();
    skin.geometry = panelGeometry(grid, null, d.position);
    skin.visible = state.hp > 0;
    const side = dir?.z > 0 ? 1 : -1;
    const full = motion(),
      limit = full ? (low ? 10 : 30) : 4;
    const { dx, dy, nx, box } = grid;
    for (let k = 0; k < result.chips.length; k += Math.max(1, Math.ceil(result.chips.length / limit))) {
      const i = result.chips[k];
      chip(
        box.minX + ((i % nx) + 0.5) * dx,
        box.minY + (Math.floor(i / nx) + 0.5) * dy,
        d.position.z,
        dx,
        dy,
        rand() < 0.28 ? -side : side,
        full ? 1 : 0.1,
      );
    }
    for (const group of result.falling) launch(grid, group, skin.material, side);
    puff(point, Math.min(2.4, 0.6 + Math.sqrt(amount) * 0.085));
    return result.falling.length;
  }
  function reset() {
    for (const c of chunks) clearChunk(c);
    chunks.length = chips.length = bits.count = 0;
    bits.visible = false;
    for (const o of plume) o.visible = false;
  }
  function update(dt) {
    for (let i = chunks.length - 1; i >= 0; --i) {
      const c = chunks[i],
        m = c.mesh;
      c.vy -= dt * 9.81;
      m.position.y += c.vy * dt;
      m.position.z += c.vz * dt;
      m.rotation.x += dt * c.tilt;
      m.rotation.y += dt * c.turn;
      const foot = Math.abs(Math.cos(m.rotation.x)) * c.bottom + Math.abs(Math.sin(m.rotation.x)) * c.depth;
      if (m.position.y > foot + 0.04) continue;
      const p = m.position;
      p.y = 0.11;
      puff(p, Math.min(3, 0.7 + c.count * 0.03));
      for (let j = 0; j < Math.min(c.count, low ? 9 : 28); ++j)
        chip(p.x + (rand() - 0.5) * 1.6, 0.12, p.z + (rand() - 0.5), 0.32, 0.27, rand() < 0.5 ? 1 : -1, 0.8);
      onLand(c.count);
      clearChunk(c);
      chunks.splice(i, 1);
    }
    for (const o of plume)
      if (o.visible) {
        const t = (o.userData.time += dt);
        o.position.y += dt * 0.46;
        o.material.opacity = 0.55 * Math.max(0, 1 - t / 1.15) ** 2;
        o.scale.setScalar((0.45 + Math.sqrt(t) * 1.5) * o.userData.size);
        if (t > 1.15) o.visible = false;
      }
    if (!chips.length && !bits.count) return;
    let count = 0;
    for (let i = chips.length - 1; i >= 0; --i) {
      const c = chips[i];
      if ((c.life -= dt) <= 0) {
        chips.splice(i, 1);
        continue;
      }
      if (!c.rest) {
        c.vy -= 9.81 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.z += c.vz * dt;
        c.a += c.spin * dt;
        c.b += c.spin * dt * 0.7;
        if (c.y <= 0.045 + c.d * 0.5) {
          c.y = 0.045 + c.d * 0.5;
          c.vy *= -0.29;
          c.vx *= 0.46;
          c.vz *= 0.46;
          if (c.vy < 0.55) {
            c.rest = true;
            c.a = Math.PI / 2;
          }
        }
      }
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(c.a, 0, c.b);
      dummy.scale.set(c.w, c.h, c.d).multiplyScalar(Math.min(1, c.life));
      dummy.updateMatrix();
      bits.setMatrixAt(count, dummy.matrix);
      bits.setColorAt(count++, color.setHex(c.color));
    }
    bits.count = count;
    bits.visible = count > 0;
    bits.instanceMatrix.needsUpdate = true;
    if (bits.instanceColor) bits.instanceColor.needsUpdate = true;
  }
  function dispose() {
    for (const o of panels) detach(o);
    reset();
    for (const mat of materials.values()) {
      mat.map.dispose();
      mat.dispose();
    }
    bits.dispose();
    plate.dispose();
    paint.dispose();
    for (const o of plume) o.material.dispose();
    smoke.map.dispose();
    smoke.dispose();
  }
  return {
    attach,
    detach,
    damage,
    update,
    dispose,
    reset,
    stats: () => ({
      fragments: chips.length,
      falling: chunks.length,
      resting: chips.filter((c) => c.rest).length,
    }),
  };
}
