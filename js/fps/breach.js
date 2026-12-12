// A single layer of cells through a partition. Grid resolution is independent of the renderer.
// Indices increase from the lower left corner. Only the floor is a structural anchor.
export function panelGrid(d, state) {
  const nx = Math.max(5, Math.round(d.size.x / 0.16));
  const ny = Math.max(5, Math.round(d.size.y / 0.16));
  const dx = d.size.x / nx,
    dy = d.size.y / ny;
  const cells = (state.cells ??= new Uint8Array(nx * ny).fill(state.hp > 0 ? 1 : 0));
  const grid = { nx, ny, dx, dy, cells, box: d.collider };
  rebuildBounds(grid);
  return grid;
}

// Extract horizontal runs and extend equal runs vertically. The outer box stays
// in the spatial index. Its children are consulted only after a broad-phase hit.
function rebuildBounds({ nx, ny, dx, dy, cells, box }) {
  const parts = [];
  let previous = new Map();
  for (let j = 0; j < ny; ++j) {
    const next = new Map();
    for (let i = 0; i < nx;) {
      if (!cells[i + j * nx]) {
        ++i;
        continue;
      }
      const left = i++;
      while (i < nx && cells[i + j * nx]) ++i;
      const key = left * (nx + 1) + i;
      let part = previous.get(key);
      if (!part) {
        part = {
          minX: box.minX + left * dx,
          maxX: box.minX + i * dx,
          minY: box.minY + j * dy,
          minZ: box.minZ,
          maxZ: box.maxZ,
        };
        parts.push(part);
      }
      part.maxY = box.minY + (j + 1) * dy;
      next.set(key, part);
    }
    previous = next;
  }
  box.enabled = !!parts.length;
  box.parts = cells.includes(0) ? parts : null;
}

export function fracture(grid, state, hit, amount) {
  const { cells, nx, ny, box, dx, dy } = grid;
  const chips = [],
    falling = [];
  // The cell actually hit must come out, including shallow hits on a cut edge.
  const radius = Math.max(0.14, 0.315 * Math.sqrt(amount / 20));
  const exhaust = amount >= state.hp;
  let nearest = -1,
    best = Infinity;
  for (let k = 0; k < cells.length; ++k) {
    if (!cells[k]) continue;
    const x = box.minX + ((k % nx) + 0.5) * dx;
    const y = box.minY + (Math.floor(k / nx) + 0.5) * dy;
    const dist2 = (x - hit.x) ** 2 + (y - hit.y) ** 2;
    if (dist2 < best) {
      best = dist2;
      nearest = k;
    }
    // Deterministic variation at the fracture boundary.
    if (dist2 < radius * radius * (1 + 0.29 * Math.sin(k * 13.73))) chips.push(k);
  }
  if (!chips.length && nearest >= 0) chips.push(nearest);
  for (const k of chips) cells[k] = 0;
  const visited = new Uint8Array(cells.length);
  for (let k = 0; k < cells.length; ++k) {
    if (!cells[k] || visited[k]) continue;
    const group = [k];
    visited[k] = 1;
    function add(i) {
      if (cells[i] && !visited[i]) {
        visited[i] = 1;
        group.push(i);
      }
    }
    for (let j = 0; j < group.length; ++j) {
      const i = group[j];
      if (i % nx) add(i - 1);
      if (i % nx < nx - 1) add(i + 1);
      add(i - nx);
      add(i + nx);
    }
    // Scan order makes the seed the lowest cell in this component.
    if (!exhaust && k < nx) continue;
    for (const i of group) cells[i] = 0;
    if (group.length < 4) chips.push(...group);
    else falling.push(group);
  }
  rebuildBounds(grid);
  state.hp = box.enabled ? Math.max(0, state.hp - amount) : 0;
  return { chips, falling };
}
