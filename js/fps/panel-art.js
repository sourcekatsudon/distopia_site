import * as T from '../../vendor/three.module.js';
import { seededRandom } from './simulation.js';

// One continuous print per partition. A severed piece keeps its original UVs.
export function makePanelMaterial(style, low) {
  const canvas = document.createElement('canvas'),
    r = seededRandom(1071);
  const n = low ? 384 : 768;
  canvas.width = canvas.height = n;
  const g = canvas.getContext('2d');
  g.scale(n / 768, n / 768);
  const ink = '#162332',
    cream = '#e8debc',
    ruby = '#b82b20',
    sky = '#87fafa';
  function rect(c, x, y, w, h) {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  }
  function disc(c, x, y, rad) {
    g.fillStyle = c;
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fill();
  }
  function text(c, x, y, size, str, maxWidth = 740) {
    g.fillStyle = c;
    g.font = 'bold ' + size + 'px monospace';
    g.fillText(str, x, y, maxWidth);
  }
  function hatch(x, y, w, h, c) {
    rect(ink, x, y, w, h);
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.fillStyle = c;
    for (let i = x - h; i < x + w; i += 34) {
      g.beginPath();
      g.moveTo(i, y + h);
      g.lineTo(i + 17, y + h);
      g.lineTo(i + 17 + h, y);
      g.lineTo(i + h, y);
      g.fill();
    }
    g.restore();
  }
  function plate(x, y, w, h, c) {
    rect('#090e14', x, y, w, h);
    rect('#aec0c8', x + 4, y + 3, w - 8, h - 11);
    rect(c, x + 6, y + 7, w - 12, h - 17);
    for (const u of [x + 15, x + w - 15])
      for (const v of [y + 16, y + h - 20]) {
        disc('#ffffff65', u, v + 1, 5);
        disc('#192128', u, v, 5);
        rect('#9aadb2', u - 3, v, 6, 1);
      }
  }
  const diner = style === 'diner',
    cargo = style === 'barrier',
    ice = style === 'panel';
  rect(ink, 0, 0, 768, 768);
  if (style === 'archive') {
    rect('#394454', 16, 24, 736, 720);
    for (let i = 0; i < 3; i++) {
      const x = 26 + 241 * i;
      rect('#0e1722', x, 14, 234, 62);
      text(cream, x + 10, 57, 29, 'CH  /  ' + ['01', '02', '03'][i]);
      rect(sky, x + 192, 32, 26, 12);
      for (let j = 0; j < 7; ++j) {
        const y = 82 + j * 94;
        plate(x, y, 236, 94, ['#657581', '#856c57', '#465968', '#67717b'][Math.floor(r() * 4)]);
        rect('#18212a', x + 59, y + 20, 116, 40);
        rect(cream, x + 63, y + 24, 108, 27);
        text(ink, x + 67, y + 44, 18, 'ID ' + (7100 + i * 7 + j));
        rect('#111d27', x + 78, y + 68, 80, 12);
        rect('#c5ccd3', x + 78, y + 62, 80, 9);
        rect(j === 3 ? '#ff6037' : sky, x + 187, y + 35, 16, 6);
      }
    }
  } else {
    const color = diner ? ruby : ice ? '#2f8594' : cargo ? '#b9661a' : '#d5cdb4';
    const front = cargo || ice || diner ? cream : ink;
    plate(5, 3, 758, 762, '#405262');
    plate(31, 27, 706, 699, color);
    rect(ink, 39, 35, 690, 97);
    text(cream, 68, 97, 34, diner ? 'CHICKEN HOUSE' : 'CH  /  SECTOR  07');
    for (let i = 0; i < 6; ++i) rect(i < 4 ? sky : '#3c5463', 566 + i * 22, 67, 15, 26);
    for (let i = 0; i < 28; ++i) {
      rect(front, 62 + i * 12, 155, 4 + 3 * r(), i % 3 ? 17 : 30);
      rect(front, 695, 200 + i * 13, i % 4 ? 11 : 24, 3);
    }
    text(front, 520, 181, 22, '#071 • 3742');
    // Printed chicken seal. The same motif appears on the reception marquee.
    disc(diner ? cream : ruby, 337, 347, 133);
    disc(diner ? ruby : cream, 332, 360, 73);
    const mark = diner ? ruby : cream;
    for (let i = 0; i < 3; i++) disc(mark, 296 + 31 * i, i === 1 ? 274 : 289, 22);
    g.beginPath();
    g.moveTo(388, 340);
    g.lineTo(438, 368);
    g.lineTo(385, 374);
    g.fill();
    disc(ink, 360, 343, 10);
    rect(color, 247, 405, 105, 8);
    text(
      front,
      68,
      562,
      54,
      diner ? 'おいしい未来。' : ice ? 'COLD STORAGE' : cargo ? 'BULKHEAD' : '市民登録局',
      593,
    );
    text(front, 70, 603, 24, diner ? 'CHICKEN HOUSE  /  OPEN 24 H' : 'CH-071    //    FRANGIBLE', 588);
    hatch(40, 632, 688, 41, '#ffb536');
    for (let i = 0; i < 13; ++i) rect(ink, 155 + i * 36, 685, 26, 14);
    for (let i = 0; i < 120; ++i) rect('#16283966', 38 + r() * 688, 134, 1 + r() * 2, r() ** 5 * 98);
  }
  for (let i = 0; i < 16000; ++i)
    rect(r() < 0.5 ? '#17253430' : '#ffffff33', r() * 768, r() * 768, 0.5 + 4 * r(), 0.5 + 1.4 * r());
  for (let i = 0; i < 520; ++i) {
    const x = r() * 768,
      y = r() * 768,
      length = 2 + r() ** 6 * 76;
    rect('#090c1580', x, y, length, 1);
    rect('#ffffff70', x, y + 1, length, 0.7);
  }
  // Neutral texel for newly exposed edges.
  rect('#9ca7ac', 750, 0, 18, 14);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = low ? 1 : 4;
  return new T.MeshStandardMaterial({
    map,
    vertexColors: true,
    roughness: 0.49,
    metalness: 0.26,
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 0.14,
  });
}

// Only the boundary of the remaining material gets cut faces. No internal cubes or cracks.
export function panelGeometry(grid, indices, origin) {
  const { nx, ny, cells, dx, dy, box } = grid;
  const live = indices ? new Uint8Array(cells.length) : cells;
  if (indices) for (const k of indices) live[k] = 1;
  const pos = [],
    uv = [],
    colors = [],
    triangles = [];
  const z1 = box.maxZ - origin.z,
    z0 = box.minZ - origin.z;
  const solid = !indices && !live.includes(0);
  // Fade printed enamel into scorched edges without tinting whole square cells.
  function scorched(u, v) {
    if (solid) return 1;
    for (let j = v - 1; j <= v; j++)
      for (let i = u - 1; i <= u; i++)
        if (i >= 0 && i < nx && j >= 0 && j < ny && !live[j * nx + i])
          return 0.05 + 0.13 * Math.abs(Math.sin(i * 101 + j * 17));
    return 1;
  }
  const edge = (a, b, c, d, tint, side = false) => {
    const offset = pos.length / 3;
    for (const [u, v, z] of [a, b, c, d]) {
      pos.push(box.minX + u * dx - origin.x, box.minY + v * dy - origin.y, z);
      if (side) uv.push(0.99, 0.995);
      else uv.push(z === z1 ? u / nx : 1 - u / nx, v / ny);
      const k = side ? 1 : scorched(u, v);
      colors.push(tint[0] * k, tint[1] * k, tint[2] * k);
    }
    triangles.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
  };
  const white = [1, 1, 1];
  for (let k = 0; k < live.length; k++) {
    if (!live[k]) continue;
    const i = k % nx,
      j = Math.floor(k / nx);
    const right = solid ? nx : i + 1,
      top = solid ? ny : j + 1;
    const l = !i || !live[k - 1],
      r = i === nx - 1 || !live[k + 1],
      b = !live[k - nx],
      t = !live[k + nx];
    const burn = (i && l) || (i < nx - 1 && r) || (j && b) || (j < ny - 1 && t);
    const tint = white;
    const a = [i, j, z1],
      e = [right, j, z1],
      f = [right, top, z1],
      h = [i, top, z1];
    const A = [i, j, z0],
      E = [right, j, z0],
      F = [right, top, z0],
      H = [i, top, z0];
    edge(a, e, f, h, tint);
    edge(E, A, H, F, tint);
    const slab = burn ? [0.82, 0.51, 0.31] : [0.23, 0.25, 0.26];
    if (l) edge(A, a, h, H, slab, true);
    if (r || solid) edge(e, E, F, f, slab, true);
    if (t || solid) edge(h, f, F, H, slab, true);
    if (b) edge(A, E, e, a, slab, true);
    if (solid) break;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(triangles);
  geo.computeVertexNormals();
  return geo;
}
