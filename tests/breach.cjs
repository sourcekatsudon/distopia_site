const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
(async () => {
  const { panelGrid, fracture } = await import('../js/fps/breach.js');
  const { panelGeometry } = await import('../js/fps/panel-art.js');
  const { createCampaignLayout } = await import('../js/fps/campaign-layout.js');
  const { floorMap, floorPlan } = await import('../js/fps/last-order.js');
  const { circleBlocked, hasSight, rayBoxDistance, movePlayer } = await import('../js/fps/simulation.js');
  const { Raycaster, Vector3, Mesh, MeshBasicMaterial } = await import('../vendor/three.module.js');
  function lobby() {
    const map = createCampaignLayout(731);
    const data = floorMap(map, floorPlan(map, 0)).segmentLayout(0);
    return data.destructibles.find((o) => o.id === 'env-0-wall-lobby');
  }
  const d = lobby(),
    p = d.position,
    b = d.collider,
    state = { hp: 220, max: 220 };
  let grid = panelGrid(d, state);
  const origin = { x: p.x, y: 1.59, z: 4 },
    dir = { x: 0, y: 0, z: -1 },
    target = { ...origin, z: 0.6 };
  function checkFaces(grid, d) {
    const mesh = new Mesh(panelGeometry(grid, null, d.position), new MeshBasicMaterial());
    mesh.position.copy(d.position);
    mesh.updateMatrixWorld(true);
    const q = new Raycaster(),
      box = grid.box;
    for (let k = 0; k < grid.cells.length; k++) {
      const x = box.minX + ((k % grid.nx) + 0.5) * grid.dx,
        y = (Math.floor(k / grid.nx) + 0.5) * grid.dy;
      for (const s of [-1, 1]) {
        const src = new Vector3(x, y, d.position.z + s * 2),
          v = new Vector3(0, 0, -s);
        q.set(src, v);
        const rendered = q.intersectObject(mesh).length > 0;
        assert.equal(rendered, !!grid.cells[k], 'drawn cell ' + k);
        assert.equal(Number.isFinite(rayBoxDistance(src, v, box)), rendered, 'blocking cell ' + k);
      }
    }
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
  checkFaces(grid, d);
  assert.equal(hasSight(origin, target, [b]), false);
  const first = fracture(grid, state, origin, 20);
  assert.equal(first.falling.length, 0);
  assert.ok(first.chips.length >= 5);
  assert.equal(state.hp, 200);
  assert.ok(hasSight(origin, target, [b]) && hasSight(target, origin, [b]));
  assert.equal(rayBoxDistance(origin, dir, b), Infinity);
  assert.ok(Number.isFinite(rayBoxDistance({ ...origin, x: 2.1 }, dir, b)));
  assert.ok(circleBlocked(p.x, p.z, 1.7, [b]), 'sightline is too narrow to walk through');
  checkFaces(grid, d);
  const retry = lobby(),
    retryGrid = panelGrid(retry, state);
  assert.deepEqual(retry.collider, b);
  assert.ok(hasSight(origin, target, [retry.collider]));
  assert.ok(!hasSight(origin, target, [panelGrid(lobby(), { hp: 220 }).box]));
  let fallen = [];
  for (const x of [1.94, 2.4, 2.86, 3.32, 3.78, 4.24]) {
    const result = fracture(retryGrid, state, { x, y: 0.67 }, 20);
    fallen.push(...result.falling);
  }
  assert.ok(
    fallen.some((group) => group.length > 60),
    'an unsupported cluster dropped before HP depletion',
  );
  assert.ok(state.hp > 0 && retry.collider.enabled, 'a separate, supported foot remains');
  checkFaces(retryGrid, retry);
  assert.ok(!hasSight({ ...origin, y: 0.12 }, target, [retry.collider]));
  fracture(retryGrid, state, { x: p.x, y: 0.1 }, 200);
  assert.equal(state.hp, 0);
  assert.equal(retry.collider.enabled, false);
  assert.equal(panelGrid(lobby(), state).box.enabled, false);
  assert.ok(Math.abs(movePlayer({ ...origin, y: 1.7 }, 0, -3, [retry.collider]).z - 1) < 1e-6);
  // Entire center strip can be walked through with both side columns intact.
  const strip = lobby(),
    s = { hp: 500 },
    g = panelGrid(strip, s);
  for (const x of [p.x - 0.27, p.x + 0.27])
    for (const y of [0.16, 0.58, 1, 1.42, 1.84]) fracture(g, s, { x, y }, 24);
  assert.ok(s.hp > 0 && strip.collider.enabled);
  assert.ok(!circleBlocked(p.x, p.z, 1.7, [strip.collider]));
  assert.ok(circleBlocked(p.x - 1, p.z, 1.7, [strip.collider]));
  assert.ok(Math.abs(movePlayer({ ...origin, y: 1.7 }, 0, -3, [strip.collider]).z - 1) < 1e-6);
  const folder = path.resolve(__dirname, '../js/fps');
  for (const file of fs.readdirSync(folder).filter((f) => f.endsWith('.js'))) {
    assert.doesNotMatch(
      fs.readFileSync(path.join(folder, file), 'utf8'),
      /new\s+Image\s*\(|TextureLoader|GLTFLoader|(?:\.(?:webp|png|jpg|mp3|wav|glb|gltf|ktx2|woff2?)\b)|data:(?:image|audio)\/[^'"]+;base64,/i,
      file,
    );
  }
  console.log(
    'Breach: geometry vs collision on both sides, support, movement, retry, reset and procedural media passed',
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
