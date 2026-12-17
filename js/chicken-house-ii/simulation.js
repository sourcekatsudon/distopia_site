export const CAMERA_MODE = 'first-person';

export const MIN_HEIGHT = 0.30;
export const START_HEIGHT = 1.40;
export const MAX_HEIGHT = 14.0;

export const INVULN_DURATION = 0.65;
export const UNDER_FURNITURE_HEIGHT = 0.82;
export const FURNITURE_BREAK_HEIGHT = 2.20;
export const WALL_BREAK_HEIGHT = 3.00;
export const ROOF_BREAK_HEIGHT = 3.10;
export const BOSS_HEIGHT = 12.2;
export const ARENA_HALF = 66;

export const DINER_BOUNDS = Object.freeze({
  minX: -11,
  maxX: 11,
  minZ: -10,
  maxZ: 10,
  roofY: 3.80,
});

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function seededRandom(seed = 2026) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function heightTier(height) {
  if (height < UNDER_FURNITURE_HEIGHT) {
    return { id: 'MINI', label: 'MINI / 家具下侵入可', weaponLevel: 1, color: '#5ef2ff' };
  }
  if (height < FURNITURE_BREAK_HEIGHT) {
    return { id: 'HUMAN', label: 'HUMAN / 室内戦', weaponLevel: 2, color: '#7dffb2' };
  }
  if (height < 4.8) {
    return { id: 'BREAKER', label: 'BREAKER / 壁・屋根破壊可', weaponLevel: 3, color: '#ffd166' };
  }
  if (height < 9.5) {
    return { id: 'GIANT', label: 'GIANT / 屋外巨大戦', weaponLevel: 4, color: '#ff8a4c' };
  }
  return { id: 'TITAN', label: 'TITAN / 巨大ロボ同目線', weaponLevel: 5, color: '#ff4d8d' };
}

export function metricsForHeight(rawHeight) {
  const height = clamp(Number.isFinite(rawHeight) ? rawHeight : START_HEIGHT, MIN_HEIGHT, MAX_HEIGHT);
  const ratio = (height - MIN_HEIGHT) / (MAX_HEIGHT - MIN_HEIGHT);
  const eyeHeight = height * 0.88;
  const radius = clamp(height * 0.22, 0.11, 2.05);
  const moveSpeed = 3.2 + 12.8 * Math.pow(ratio, 0.72);
  const jumpVelocity = 4.4 + 6.2 * Math.pow(ratio, 0.65);
  const firepowerMultiplier = 0.42 + 7.58 * Math.pow(ratio, 0.88);
  const shotDamage = Math.round(32 * firepowerMultiplier);
  const chargedDamage = Math.round(shotDamage * 2.25);
  const shotCooldown = clamp(0.19 + ratio * 0.11, 0.19, 0.30);
  const beamRadius = clamp(0.028 + height * 0.032, 0.028, 0.48);
  const cameraNear = clamp(height * 0.035, 0.015, 0.42);
  const cameraFar = Math.max(260, height * 42);
  const tier = heightTier(height);
  return {
    height,
    eyeHeight,
    radius,
    moveSpeed,
    jumpVelocity,
    firepowerMultiplier,
    shotDamage,
    chargedDamage,
    shotCooldown,
    beamRadius,
    cameraNear,
    cameraFar,
    tier,
  };
}

export function createArenaColliders() {
  const boxes = [];
  const add = (box) => {
    boxes.push({
      intact: true,
      destructible: false,
      breakHeight: Infinity,
      hp: Infinity,
      maxHp: Infinity,
      materialKind: 'concrete',
      ...box,
    });
  };

  // 1. Diner Tables (4 tables): tabletop at y=0.82..0.94 with 4 corner legs so mini player (<0.82m) passes underneath.
  const tableCenters = [
    { id: 'table-nw', x: -5.4, z: -4.6 },
    { id: 'table-ne', x: 5.4, z: -4.6 },
    { id: 'table-sw', x: -5.4, z: 4.6 },
    { id: 'table-se', x: 5.4, z: 4.6 },
  ];
  for (const t of tableCenters) {
    const halfW = 1.45;
    const halfD = 0.95;
    add({
      id: `${t.id}-top`,
      group: t.id,
      kind: 'furniture-top',
      label: 'テーブル天板',
      minX: t.x - halfW,
      maxX: t.x + halfW,
      minY: UNDER_FURNITURE_HEIGHT,
      maxY: 0.94,
      minZ: t.z - halfD,
      maxZ: t.z + halfD,
      destructible: true,
      breakHeight: FURNITURE_BREAK_HEIGHT,
      hp: 65,
      maxHp: 65,
      materialKind: 'wood',
    });
    const legOffsets = [
      [-halfW + 0.12, -halfD + 0.12],
      [halfW - 0.12, -halfD + 0.12],
      [-halfW + 0.12, halfD - 0.12],
      [halfW - 0.12, halfD - 0.12],
    ];
    legOffsets.forEach(([ox, oz], idx) => {
      add({
        id: `${t.id}-leg-${idx}`,
        group: t.id,
        kind: 'furniture-leg',
        label: 'テーブル脚',
        minX: t.x + ox - 0.07,
        maxX: t.x + ox + 0.07,
        minY: 0,
        maxY: UNDER_FURNITURE_HEIGHT,
        minZ: t.z + oz - 0.07,
        maxZ: t.z + oz + 0.07,
        destructible: true,
        breakHeight: FURNITURE_BREAK_HEIGHT,
        hp: 45,
        maxHp: 45,
        materialKind: 'metal',
      });
    });
  }

  // 2. Service Counter on the West Side (raised shelf minY=0.92 so mini players can slide under!)
  add({
    id: 'counter-west-top',
    group: 'counter-west',
    kind: 'furniture-top',
    label: 'キッチンカウンター',
    minX: -9.6,
    maxX: -7.4,
    minY: 0.92,
    maxY: 1.08,
    minZ: -2.2,
    maxZ: 2.2,
    destructible: true,
    breakHeight: FURNITURE_BREAK_HEIGHT,
    hp: 90,
    maxHp: 90,
    materialKind: 'counter',
  });
  for (const [idx, cz] of [
    [0, -2.05],
    [1, 2.05],
  ]) {
    add({
      id: `counter-west-leg-${idx}`,
      group: 'counter-west',
      kind: 'furniture-leg',
      label: 'カウンター支柱',
      minX: -9.55,
      maxX: -7.45,
      minY: 0,
      maxY: 0.92,
      minZ: cz - 0.12,
      maxZ: cz + 0.12,
      destructible: true,
      breakHeight: FURNITURE_BREAK_HEIGHT,
      hp: 65,
      maxHp: 65,
      materialKind: 'metal',
    });
  }

  // 3. Diner Outer Walls (destructible when player reaches WALL_BREAK_HEIGHT or blasts through)
  const wallThick = 0.5;
  const roofY = DINER_BOUNDS.roofY;
  // North glass storefront (4 segments facing the outdoor Giant Boss!)
  for (let i = 0; i < 4; i++) {
    const x0 = -11 + i * 5.5;
    add({
      id: `diner-wall-north-${i}`,
      kind: 'diner-wall',
      label: '正面ガラス壁',
      minX: x0,
      maxX: x0 + 5.5,
      minY: 0,
      maxY: roofY,
      minZ: DINER_BOUNDS.minZ - wallThick * 0.5,
      maxZ: DINER_BOUNDS.minZ + wallThick * 0.5,
      destructible: true,
      breakHeight: WALL_BREAK_HEIGHT,
      hp: 110,
      maxHp: 110,
      materialKind: 'glass-wall',
    });
  }
  // South wall (4 segments)
  for (let i = 0; i < 4; i++) {
    const x0 = -11 + i * 5.5;
    add({
      id: `diner-wall-south-${i}`,
      kind: 'diner-wall',
      label: '南側外壁',
      minX: x0,
      maxX: x0 + 5.5,
      minY: 0,
      maxY: roofY,
      minZ: DINER_BOUNDS.maxZ - wallThick * 0.5,
      maxZ: DINER_BOUNDS.maxZ + wallThick * 0.5,
      destructible: true,
      breakHeight: WALL_BREAK_HEIGHT,
      hp: 130,
      maxHp: 130,
      materialKind: 'diner-wall',
    });
  }
  // West & East walls (4 segments each)
  for (const [side, wx] of [
    ['west', DINER_BOUNDS.minX],
    ['east', DINER_BOUNDS.maxX],
  ]) {
    for (let i = 0; i < 4; i++) {
      const z0 = -10 + i * 5.0;
      add({
        id: `diner-wall-${side}-${i}`,
        kind: 'diner-wall',
        label: side === 'west' ? '西側外壁' : '東側外壁',
        minX: wx - wallThick * 0.5,
        maxX: wx + wallThick * 0.5,
        minY: 0,
        maxY: roofY,
        minZ: z0,
        maxZ: z0 + 5.0,
        destructible: true,
        breakHeight: WALL_BREAK_HEIGHT,
        hp: 130,
        maxHp: 130,
        materialKind: 'diner-wall',
      });
    }
  }

  // 4. Diner Roof Panels (4x4 grid, y=3.80..4.25, shatters on growth >= ROOF_BREAK_HEIGHT or contact)
  for (let gx = 0; gx < 4; gx++) {
    for (let gz = 0; gz < 4; gz++) {
      add({
        id: `diner-roof-${gx}-${gz}`,
        kind: 'diner-roof',
        label: '店舗屋根パネル',
        minX: -11.3 + gx * 5.65,
        maxX: -11.3 + (gx + 1) * 5.65,
        minY: roofY,
        maxY: roofY + 0.45,
        minZ: -10.3 + gz * 5.15,
        maxZ: -10.3 + (gz + 1) * 5.15,
        destructible: true,
        breakHeight: ROOF_BREAK_HEIGHT,
        hp: 120,
        maxHp: 120,
        materialKind: 'roof',
      });
    }
  }

  // 5. Outdoor Plaza Cover Structures (elevated canopies & containers for mid-scale cover, breakable by giants)
  const outdoorCovers = [
    { id: 'plaza-canopy-nw', x: -20, z: -24, w: 6.5, d: 4.5, clearY: 2.1, topY: 2.6, breakH: 6.2 },
    { id: 'plaza-canopy-ne', x: 20, z: -24, w: 6.5, d: 4.5, clearY: 2.1, topY: 2.6, breakH: 6.2 },
    { id: 'plaza-crate-w', x: -28, z: -8, w: 5.0, d: 7.0, clearY: 0, topY: 3.6, breakH: 7.5 },
    { id: 'plaza-crate-e', x: 28, z: -8, w: 5.0, d: 7.0, clearY: 0, topY: 3.6, breakH: 7.5 },
    { id: 'plaza-crate-n1', x: -16, z: -38, w: 5.2, d: 4.2, clearY: 0, topY: 4.4, breakH: 8.5 },
    { id: 'plaza-crate-n2', x: 16, z: -38, w: 5.2, d: 4.2, clearY: 0, topY: 4.4, breakH: 8.5 },
  ];
  for (const c of outdoorCovers) {
    if (c.clearY > 0) {
      add({
        id: `${c.id}-top`,
        group: c.id,
        kind: 'outdoor-canopy',
        label: '屋外キャノピー',
        minX: c.x - c.w / 2,
        maxX: c.x + c.w / 2,
        minY: c.clearY,
        maxY: c.topY,
        minZ: c.z - c.d / 2,
        maxZ: c.z + c.d / 2,
        destructible: true,
        breakHeight: c.breakH,
        hp: 260,
        maxHp: 260,
        materialKind: 'canopy',
      });
      for (const [idx, ox, oz] of [
        [0, -c.w / 2 + 0.25, -c.d / 2 + 0.25],
        [1, c.w / 2 - 0.25, -c.d / 2 + 0.25],
        [2, -c.w / 2 + 0.25, c.d / 2 - 0.25],
        [3, c.w / 2 - 0.25, c.d / 2 - 0.25],
      ]) {
        add({
          id: `${c.id}-post-${idx}`,
          group: c.id,
          kind: 'outdoor-post',
          label: 'キャノピー柱',
          minX: c.x + ox - 0.18,
          maxX: c.x + ox + 0.18,
          minY: 0,
          maxY: c.clearY,
          minZ: c.z + oz - 0.18,
          maxZ: c.z + oz + 0.18,
          destructible: true,
          breakHeight: c.breakH,
          hp: 180,
          maxHp: 180,
          materialKind: 'metal',
        });
      }
    } else {
      add({
        id: c.id,
        kind: 'outdoor-cover',
        label: '輸送コンテナ',
        minX: c.x - c.w / 2,
        maxX: c.x + c.w / 2,
        minY: 0,
        maxY: c.topY,
        minZ: c.z - c.d / 2,
        maxZ: c.z + c.d / 2,
        destructible: true,
        breakHeight: c.breakH,
        hp: 340,
        maxHp: 340,
        materialKind: 'container',
      });
    }
  }

  // 6. Non-destructible Outer City Perimeter Walls
  const wallH = 34;
  const B = ARENA_HALF;
  add({ id: 'boundary-north', kind: 'boundary', label: '外周ビル壁(北)', minX: -B - 4, maxX: B + 4, minY: 0, maxY: wallH, minZ: -B - 4, maxZ: -B, destructible: false, materialKind: 'boundary' });
  add({ id: 'boundary-south', kind: 'boundary', label: '外周ビル壁(南)', minX: -B - 4, maxX: B + 4, minY: 0, maxY: wallH, minZ: B, maxZ: B + 4, destructible: false, materialKind: 'boundary' });
  add({ id: 'boundary-west', kind: 'boundary', label: '外周ビル壁(西)', minX: -B - 4, maxX: -B, minY: 0, maxY: wallH, minZ: -B, maxZ: B, destructible: false, materialKind: 'boundary' });
  add({ id: 'boundary-east', kind: 'boundary', label: '外周ビル壁(東)', minX: B, maxX: B + 4, minY: 0, maxY: wallH, minZ: -B, maxZ: B, destructible: false, materialKind: 'boundary' });

  return boxes;
}

export function createInitialEnemies() {
  const defs = [
    // Indoor Squad (5): fast early growth to shatter diner roof & walls
    {
      id: 'in-drone-1',
      type: 'drone',
      name: 'MINI SCOUT DRONE',
      x: -2.6,
      z: -6.4,
      height: 0.95,
      radius: 0.42,
      hp: 50,
      speed: 2.8,
      damage: 10,
      shrinkAmount: 0.42,
      growReward: 0.65,
      fireInterval: 1.45,
      range: 24,
      idealRange: 8.5,
      bulletSpeed: 18,
      outdoor: false,
      isBoss: false,
    },
    {
      id: 'in-drone-2',
      type: 'drone',
      name: 'MINI SCOUT DRONE',
      x: 3.1,
      z: -5.8,
      height: 0.95,
      radius: 0.42,
      hp: 50,
      speed: 2.8,
      damage: 10,
      shrinkAmount: 0.42,
      growReward: 0.65,
      fireInterval: 1.55,
      range: 24,
      idealRange: 8.5,
      bulletSpeed: 18,
      outdoor: false,
      isBoss: false,
    },
    {
      id: 'in-guard-1',
      type: 'guard',
      name: 'DINER SECURITY',
      x: -6.8,
      z: -1.4,
      height: 1.48,
      radius: 0.48,
      hp: 76,
      speed: 2.3,
      damage: 12,
      shrinkAmount: 0.48,
      growReward: 0.78,
      fireInterval: 1.35,
      range: 26,
      idealRange: 9.5,
      bulletSpeed: 20,
      outdoor: false,
      isBoss: false,
    },
    {
      id: 'in-guard-2',
      type: 'guard',
      name: 'DINER SECURITY',
      x: 7.2,
      z: -1.2,
      height: 1.48,
      radius: 0.48,
      hp: 76,
      speed: 2.3,
      damage: 12,
      shrinkAmount: 0.48,
      growReward: 0.78,
      fireInterval: 1.40,
      range: 26,
      idealRange: 9.5,
      bulletSpeed: 20,
      outdoor: false,
      isBoss: false,
    },
    {
      id: 'in-soldier-1',
      type: 'soldier',
      name: 'KITCHEN ENFORCER',
      x: 0.0,
      z: -7.8,
      height: 1.72,
      radius: 0.52,
      hp: 96,
      speed: 2.1,
      damage: 14,
      shrinkAmount: 0.52,
      growReward: 0.90,
      fireInterval: 1.30,
      range: 28,
      idealRange: 10.5,
      bulletSpeed: 21,
      outdoor: false,
      isBoss: false,
    },

    // Outdoor Mid-Scale Squad (4): grows player from ~4m to ~12.5m Titan scale!
    {
      id: 'out-guardian-1',
      type: 'guardian',
      name: 'PLAZA WARDEN',
      x: -14,
      z: -21,
      height: 3.8,
      radius: 1.15,
      hp: 250,
      speed: 3.4,
      damage: 15,
      shrinkAmount: 0.85,
      growReward: 1.90,
      fireInterval: 1.45,
      range: 54,
      idealRange: 20,
      bulletSpeed: 28,
      outdoor: true,
      isBoss: false,
    },
    {
      id: 'out-guardian-2',
      type: 'guardian',
      name: 'PLAZA WARDEN',
      x: 14,
      z: -21,
      height: 3.8,
      radius: 1.15,
      hp: 250,
      speed: 3.4,
      damage: 15,
      shrinkAmount: 0.85,
      growReward: 1.90,
      fireInterval: 1.50,
      range: 54,
      idealRange: 20,
      bulletSpeed: 28,
      outdoor: true,
      isBoss: false,
    },
    {
      id: 'out-heavy-1',
      type: 'heavy',
      name: 'SIEGE WALKER',
      x: -22,
      z: -33,
      height: 5.8,
      radius: 1.65,
      hp: 420,
      speed: 2.8,
      damage: 17,
      shrinkAmount: 1.15,
      growReward: 2.35,
      fireInterval: 1.55,
      range: 64,
      idealRange: 26,
      bulletSpeed: 30,
      outdoor: true,
      isBoss: false,
    },
    {
      id: 'out-heavy-2',
      type: 'heavy',
      name: 'SIEGE WALKER',
      x: 22,
      z: -33,
      height: 5.8,
      radius: 1.65,
      hp: 420,
      speed: 2.8,
      damage: 17,
      shrinkAmount: 1.15,
      growReward: 2.35,
      fireInterval: 1.60,
      range: 64,
      idealRange: 26,
      bulletSpeed: 30,
      outdoor: true,
      isBoss: false,
    },

    // Giant Outdoor Boss: 12.2m Colossus for eye-to-eye giant shootout!
    {
      id: 'boss-colossus',
      type: 'director',
      name: 'COLOSSUS DIRECTOR MK-II',
      x: 0,
      z: -48,
      height: BOSS_HEIGHT,
      radius: 3.2,
      hp: 1850,
      speed: 3.6,
      damage: 20,
      shrinkAmount: 1.35,
      growReward: 2.2,
      fireInterval: 1.55,
      range: 92,
      idealRange: 34,
      bulletSpeed: 34,
      outdoor: true,
      isBoss: true,
    },
  ];

  return defs.map((d, index) => ({
    ...d,
    y: 0,
    maxHp: d.hp,
    alive: true,
    facing: 0,
    moving: false,
    fireCooldown: 0.7 + (index % 3) * 0.35,
    telegraph: 0,
    stagger: 0,
    firing: 0,
    hitFlash: 0,
    phase: index * 1.17,
    eyeHeight: d.height * 0.88,
  }));
}

export function isInsideDiner(x, z, margin = 0) {
  return (
    x >= DINER_BOUNDS.minX - margin &&
    x <= DINER_BOUNDS.maxX + margin &&
    z >= DINER_BOUNDS.minZ - margin &&
    z <= DINER_BOUNDS.maxZ + margin
  );
}

export function cylinderIntersectsBox(x, z, footY, height, radius, box, pad = 0) {
  if (!box.intact) return false;
  const topY = footY + height;
  if (topY <= box.minY + 0.01 || footY >= box.maxY - 0.01) return false;
  const cx = clamp(x, box.minX, box.maxX);
  const cz = clamp(z, box.minZ, box.maxZ);
  const r = radius + pad;
  return (x - cx) * (x - cx) + (z - cz) * (z - cz) < r * r;
}

export function pointInsideBox(x, y, z, box, margin = 0.04) {
  if (!box.intact) return false;
  return (
    x >= box.minX - margin &&
    x <= box.maxX + margin &&
    y >= box.minY - margin &&
    y <= box.maxY + margin &&
    z >= box.minZ - margin &&
    z <= box.maxZ + margin
  );
}

export function isCylinderBlocked(x, z, footY, height, radius, colliders) {
  for (const box of colliders) {
    if (cylinderIntersectsBox(x, z, footY, height, radius, box)) return true;
  }
  return false;
}

export function isEyeObstructed(state) {
  const { player, colliders } = state;
  const eyeY = player.footY + player.eyeHeight;
  for (const box of colliders) {
    if (pointInsideBox(player.x, eyeY, player.z, box, 0.04)) return true;
  }
  return false;
}

export function rayBoxDistance3D(origin, direction, box, maxDist = 250) {
  if (!box.intact) return Infinity;
  let lo = 0;
  let hi = maxDist;
  const axes = [
    ['x', 'minX', 'maxX'],
    ['y', 'minY', 'maxY'],
    ['z', 'minZ', 'maxZ'],
  ];
  for (const [axis, minK, maxK] of axes) {
    const o = origin[axis];
    const d = direction[axis];
    const lower = box[minK];
    const upper = box[maxK];
    if (Math.abs(d) < 1e-8) {
      if (o < lower || o > upper) return Infinity;
    } else {
      let t1 = (lower - o) / d;
      let t2 = (upper - o) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      lo = Math.max(lo, t1);
      hi = Math.min(hi, t2);
      if (lo > hi) return Infinity;
    }
  }
  return lo >= 0 ? lo : Infinity;
}

export function hasLineOfSight3D(from, to, colliders) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-5) return true;
  const dir = { x: dx / dist, y: dy / dist, z: dz / dist };
  for (const box of colliders) {
    const hit = rayBoxDistance3D(from, dir, box, dist);
    if (hit < dist - 0.12) return false;
  }
  return true;
}

export function rayCylinderDistance(origin, direction, cx, cz, minY, maxY, radius, maxDist = 250) {
  const ox = origin.x - cx;
  const oz = origin.z - cz;
  const dx = direction.x;
  const dz = direction.z;
  const a = dx * dx + dz * dz;
  let best = Infinity;

  if (a > 1e-8) {
    const b = 2 * (ox * dx + oz * dz);
    const c = ox * ox + oz * oz - radius * radius;
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      for (const t of [(-b - sq) / (2 * a), (-b + sq) / (2 * a)]) {
        if (t >= 0 && t <= maxDist) {
          const hy = origin.y + direction.y * t;
          if (hy >= minY && hy <= maxY && t < best) best = t;
        }
      }
    }
  }
  // Check top/bottom caps when looking steeply up or down
  if (Math.abs(direction.y) > 1e-6) {
    for (const capY of [minY, maxY]) {
      const t = (capY - origin.y) / direction.y;
      if (t >= 0 && t <= maxDist && t < best) {
        const hx = origin.x + direction.x * t - cx;
        const hz = origin.z + direction.z * t - cz;
        if (hx * hx + hz * hz <= radius * radius) best = t;
      }
    }
  }
  return best;
}

export function createSimulation({ seed = 2026 } = {}) {
  const m = metricsForHeight(START_HEIGHT);
  const state = {
    seed,
    rng: seededRandom(seed),
    time: 0,
    status: 'playing', // 'playing' | 'victory' | 'defeat'
    endReason: '',
    cameraMode: CAMERA_MODE,
    weaponEquipped: true,
    player: {
      x: 0,
      z: 6.2,
      footY: 0,
      vy: 0,
      grounded: true,
      yaw: 0,
      pitch: 0,
      hp: 100,
      maxHp: 100,
      height: m.height,
      eyeHeight: m.eyeHeight,
      radius: m.radius,
      moveSpeed: m.moveSpeed,
      jumpVelocity: m.jumpVelocity,
      firepowerMultiplier: m.firepowerMultiplier,
      shotDamage: m.shotDamage,
      chargedDamage: m.chargedDamage,
      shotCooldown: m.shotCooldown,
      beamRadius: m.beamRadius,
      cameraNear: m.cameraNear,
      cameraFar: m.cameraFar,
      tier: m.tier,
      fireTimer: 0,
      invulnTimer: 0,
      hurtFlash: 0,
      growFlash: 0,
      shrinkFlash: 0,
      maxHeightReached: m.height,
      minHeightReached: m.height,
      kills: 0,
      hitsTaken: 0,
      shotsFired: 0,
      breachedOutdoors: false,
      underFurniture: false,
    },
    colliders: createArenaColliders(),
    enemies: createInitialEnemies(),
    projectiles: [],
    events: [],
    reinforcementCount: 0,
    reinforcementTimer: 4.0,
    brokenCount: 0,
    wallsBroken: 0,
    roofBroken: 0,
    furnitureBroken: 0,
  };
  return state;
}

export function resetSimulation(state, seed = state.seed) {
  const fresh = createSimulation({ seed });
  Object.assign(state, fresh);
  return state;
}

export function syncPlayerMetrics(player, nextHeight) {
  const m = metricsForHeight(nextHeight);
  player.height = m.height;
  player.eyeHeight = m.eyeHeight;
  player.radius = m.radius;
  player.moveSpeed = m.moveSpeed;
  player.jumpVelocity = m.jumpVelocity;
  player.firepowerMultiplier = m.firepowerMultiplier;
  player.shotDamage = m.shotDamage;
  player.chargedDamage = m.chargedDamage;
  player.shotCooldown = m.shotCooldown;
  player.beamRadius = m.beamRadius;
  player.cameraNear = m.cameraNear;
  player.cameraFar = m.cameraFar;
  player.tier = m.tier;
  if (m.height > player.maxHeightReached) player.maxHeightReached = m.height;
  if (m.height < player.minHeightReached) player.minHeightReached = m.height;
  return m;
}

export function shatterCollider(state, box, source = 'growth') {
  if (!box.intact || !box.destructible) return false;
  box.intact = false;
  box.hp = 0;
  state.brokenCount += 1;
  if (box.kind === 'diner-wall') state.wallsBroken += 1;
  else if (box.kind === 'diner-roof') state.roofBroken += 1;
  else if (box.kind === 'furniture-top' || box.kind === 'furniture-leg') state.furnitureBroken += 1;

  // If a furniture top shatters, collapse its legs cleanly too (no stray knee-high sticks)
  if (box.group && (box.kind === 'furniture-top' || box.kind === 'outdoor-canopy')) {
    for (const other of state.colliders) {
      if (other.intact && other.group === box.group && other !== box) {
        other.intact = false;
        other.hp = 0;
        state.brokenCount += 1;
        if (other.kind === 'furniture-leg') state.furnitureBroken += 1;
      }
    }
  }

  state.events.push({
    type: 'shatter',
    source,
    id: box.id,
    kind: box.kind,
    label: box.label,
    x: (box.minX + box.maxX) * 0.5,
    y: (box.minY + box.maxY) * 0.5,
    z: (box.minZ + box.maxZ) * 0.5,
    sx: box.maxX - box.minX,
    sy: box.maxY - box.minY,
    sz: box.maxZ - box.minZ,
  });
  return true;
}

export function resolveGrowthClearance(state, source = 'growth') {
  const { player, colliders } = state;
  const shattered = [];

  // 1. Auto-shatter destructible overhead/furniture obstacles or walls/roofs once at break height.
  const headMargin = 0.22;
  const sidePad = Math.max(0.16, player.radius * 0.22);
  for (const box of colliders) {
    if (!box.intact || !box.destructible) continue;
    const isOverheadOrFurniture =
      box.kind === 'furniture-top' ||
      box.kind === 'furniture-leg' ||
      box.kind === 'outdoor-canopy' ||
      box.kind === 'diner-roof';
    const canBreakNow = isOverheadOrFurniture || player.height >= box.breakHeight;
    if (!canBreakNow) continue;

    const overlapsBody = cylinderIntersectsBox(
      player.x,
      player.z,
      player.footY,
      player.height + headMargin,
      player.radius,
      box,
      sidePad,
    );
    const blocksEye = pointInsideBox(player.x, player.footY + player.eyeHeight, player.z, box, 0.25);
    const breachesRoof =
      box.kind === 'diner-roof' &&
      player.height >= ROOF_BREAK_HEIGHT &&
      isInsideDiner(player.x, player.z, player.radius + 1.5) &&
      Math.hypot(player.x - (box.minX + box.maxX) * 0.5, player.z - (box.minZ + box.maxZ) * 0.5) <
        Math.max(9.0, player.radius * 3.8);
    if (overlapsBody || blocksEye || breachesRoof) {
      if (shatterCollider(state, box, source)) shattered.push(box.id);
    }
  }

  // 2. Push clear of remaining intact colliders (boundaries or walls below break height) so player never embeds or gets occluded.
  const pushOut = () => {
    for (let iter = 0; iter < 16; iter++) {
      let moved = false;
      for (const box of colliders) {
        if (!box.intact) continue;
        const hitBody = cylinderIntersectsBox(player.x, player.z, player.footY, player.height, player.radius, box, 0.02);
        const hitEye = pointInsideBox(player.x, player.footY + player.eyeHeight, player.z, box, 0.06);
        if (!hitBody && !hitEye) continue;

        if (box.destructible && player.height >= box.breakHeight) {
          shatterCollider(state, box, source);
          shattered.push(box.id);
          continue;
        }

        const cx = clamp(player.x, box.minX, box.maxX);
        const cz = clamp(player.z, box.minZ, box.maxZ);
        const dx = player.x - cx;
        const dz = player.z - cz;
        const dist = Math.hypot(dx, dz);
        const need = player.radius + 0.08;
        if (dist > 1e-5) {
          const push = need - dist;
          if (push > 0) {
            player.x += (dx / dist) * push;
            player.z += (dz / dist) * push;
            moved = true;
          }
        } else {
          const dLeft = Math.abs(player.x - box.minX);
          const dRight = Math.abs(box.maxX - player.x);
          const dFront = Math.abs(player.z - box.minZ);
          const dBack = Math.abs(box.maxZ - player.z);
          const m = Math.min(dLeft, dRight, dFront, dBack);
          if (m === dLeft) player.x = box.minX - need;
          else if (m === dRight) player.x = box.maxX + need;
          else if (m === dFront) player.z = box.minZ - need;
          else player.z = box.maxZ + need;
          moved = true;
        }
      }
      const bound = ARENA_HALF - player.radius - 0.1;
      player.x = clamp(player.x, -bound, bound);
      player.z = clamp(player.z, -bound, bound);
      if (!moved) break;
    }
  };
  pushOut();

  // 3. Safety fallback: if still blocked or eye occluded, shatter overlapping destructible or find nearest clear spot.
  if (
    isCylinderBlocked(player.x, player.z, player.footY, player.height, player.radius, colliders) ||
    isEyeObstructed(state)
  ) {
    for (const box of colliders) {
      if (!box.intact || !box.destructible) continue;
      if (
        cylinderIntersectsBox(player.x, player.z, player.footY, player.height, player.radius, box, 0.05) ||
        pointInsideBox(player.x, player.footY + player.eyeHeight, player.z, box, 0.08)
      ) {
        if (shatterCollider(state, box, source)) shattered.push(box.id);
      }
    }
  }
  if (
    isCylinderBlocked(player.x, player.z, player.footY, player.height, player.radius, colliders) ||
    isEyeObstructed(state)
  ) {
    const startX = player.x;
    const startZ = player.z;
    const bound = ARENA_HALF - player.radius - 0.1;
    let found = false;
    for (let ring = 1; ring <= 14 && !found; ring++) {
      const dist = ring * Math.max(0.5, player.radius * 0.65);
      for (let a = 0; a < 16; a++) {
        const angle = (a / 16) * Math.PI * 2;
        const tx = clamp(startX + Math.cos(angle) * dist, -bound, bound);
        const tz = clamp(startZ + Math.sin(angle) * dist, -bound, bound);
        if (isCylinderBlocked(tx, tz, player.footY, player.height, player.radius, colliders)) continue;
        const prevX = player.x;
        const prevZ = player.z;
        player.x = tx;
        player.z = tz;
        if (!isEyeObstructed(state)) {
          found = true;
          break;
        }
        player.x = prevX;
        player.z = prevZ;
      }
    }
  }

  updateUnderFurnitureStatus(state);
  return shattered;
}

export function setPlayerHeight(state, targetHeight, source = 'growth') {
  const prevHeight = state.player.height;
  syncPlayerMetrics(state.player, targetHeight);
  const delta = state.player.height - prevHeight;
  let shattered = [];
  if (delta > 0) {
    shattered = resolveGrowthClearance(state, source);
  } else {
    updateUnderFurnitureStatus(state);
  }
  return {
    prevHeight,
    height: state.player.height,
    delta,
    shattered,
  };
}

export function updateUnderFurnitureStatus(state) {
  const { player, colliders } = state;
  let under = false;
  for (const box of colliders) {
    if (!box.intact) continue;
    if (box.kind !== 'furniture-top' && box.kind !== 'outdoor-canopy') continue;
    if (
      player.x >= box.minX - player.radius * 0.3 &&
      player.x <= box.maxX + player.radius * 0.3 &&
      player.z >= box.minZ - player.radius * 0.3 &&
      player.z <= box.maxZ + player.radius * 0.3 &&
      player.footY + player.height <= box.minY + 0.02
    ) {
      under = true;
      break;
    }
  }
  player.underFurniture = under;
  return under;
}

export function movePlayer3D(state, dx, dz) {
  const { player, colliders } = state;
  const dist = Math.hypot(dx, dz);
  const stepLen = Math.max(0.10, player.radius * 0.45);
  const steps = Math.max(1, Math.ceil(dist / stepLen));
  const sx = dx / steps;
  const sz = dz / steps;
  const bound = ARENA_HALF - player.radius - 0.1;

  for (let i = 0; i < steps; i++) {
    // Smash destructibles that player is tall enough to break upon contact
    for (const [nx, nz] of [
      [player.x + sx, player.z],
      [player.x, player.z + sz],
    ]) {
      for (const box of colliders) {
        if (!box.intact || !box.destructible) continue;
        if (player.height >= box.breakHeight && cylinderIntersectsBox(nx, nz, player.footY, player.height, player.radius, box, 0.05)) {
          shatterCollider(state, box, 'ram');
        }
      }
    }

    const candX = clamp(player.x + sx, -bound, bound);
    if (!isCylinderBlocked(candX, player.z, player.footY, player.height, player.radius, colliders)) {
      player.x = candX;
    }
    const candZ = clamp(player.z + sz, -bound, bound);
    if (!isCylinderBlocked(player.x, candZ, player.footY, player.height, player.radius, colliders)) {
      player.z = candZ;
    }
  }

  if (!player.breachedOutdoors && !isInsideDiner(player.x, player.z, 0.2)) {
    player.breachedOutdoors = true;
    state.events.push({ type: 'outdoors', height: player.height });
  }
  updateUnderFurnitureStatus(state);
  return { x: player.x, z: player.z };
}

export function damagePlayer(state, damage, shrinkAmount = 0.45, source = 'enemy') {
  if (state.status !== 'playing') return { applied: false, reason: state.status };
  const { player } = state;
  if (player.invulnTimer > 0) {
    return { applied: false, reason: 'invulnerable', invulnRemaining: player.invulnTimer };
  }

  const actualDamage = Math.max(1, Math.round(damage));
  player.hp = Math.max(0, player.hp - actualDamage);
  player.invulnTimer = INVULN_DURATION;
  player.hurtFlash = 0.45;
  player.shrinkFlash = 0.6;
  player.hitsTaken += 1;

  const prevHeight = player.height;
  const prevPower = player.shotDamage;
  const nextHeight = clamp(player.height - Math.max(0.25, shrinkAmount), MIN_HEIGHT, MAX_HEIGHT);
  setPlayerHeight(state, nextHeight, 'shrink');

  state.events.push({
    type: 'player-hit',
    source,
    damage: actualDamage,
    prevHeight,
    height: player.height,
    deltaHeight: player.height - prevHeight,
    prevPower,
    shotDamage: player.shotDamage,
  });

  if (player.hp <= 0) {
    state.status = 'defeat';
    state.endReason = `${source} の攻撃で戦闘不能`;
    state.events.push({ type: 'defeat', reason: state.endReason });
  }

  return {
    applied: true,
    damage: actualDamage,
    prevHeight,
    height: player.height,
    deltaHeight: player.height - prevHeight,
    hp: player.hp,
    status: state.status,
  };
}

export function killEnemy(state, enemy) {
  if (!enemy || !enemy.alive) return null;
  enemy.alive = false;
  enemy.hp = 0;

  const { player } = state;
  player.kills += 1;
  player.hp = Math.min(player.maxHp, player.hp + (enemy.isBoss ? 25 : 8));
  player.growFlash = 0.7;

  const prevHeight = player.height;
  const prevPower = player.shotDamage;
  const nextHeight = clamp(player.height + enemy.growReward, MIN_HEIGHT, MAX_HEIGHT);
  const growth = setPlayerHeight(state, nextHeight, 'kill-growth');

  state.events.push({
    type: 'enemy-killed',
    id: enemy.id,
    name: enemy.name,
    isBoss: enemy.isBoss,
    x: enemy.x,
    y: enemy.height * 0.5,
    z: enemy.z,
    heightScale: enemy.height,
    prevHeight,
    height: player.height,
    deltaHeight: growth.delta,
    prevPower,
    shotDamage: player.shotDamage,
    shattered: growth.shattered,
  });

  if (enemy.isBoss) {
    state.status = 'victory';
    state.endReason = 'COLOSSUS DIRECTOR MK-II 撃破';
    state.events.push({ type: 'victory', reason: state.endReason });
  }

  return {
    enemyId: enemy.id,
    prevHeight,
    height: player.height,
    deltaHeight: growth.delta,
    shotDamage: player.shotDamage,
    shattered: growth.shattered,
    status: state.status,
  };
}

export function getCameraPose(state) {
  const { player } = state;
  // Strictly first-person only; never third-person, top-down, or vehicle camera.
  return {
    mode: CAMERA_MODE,
    weaponEquipped: true,
    x: player.x,
    y: player.footY + player.eyeHeight,
    z: player.z,
    yaw: player.yaw,
    pitch: player.pitch,
    near: player.cameraNear,
    far: player.cameraFar,
  };
}

export function aimDirection(yaw, pitch) {
  const cp = Math.cos(pitch);
  return {
    x: -Math.sin(yaw) * cp,
    y: Math.sin(pitch),
    z: -Math.cos(yaw) * cp,
  };
}

export function firePlayerShot(state, { charged = false, dir = null } = {}) {
  if (state.status !== 'playing') return { fired: false, reason: state.status };
  const { player, colliders, enemies } = state;
  if (player.fireTimer > 0) return { fired: false, reason: 'cooldown' };

  const direction = dir || aimDirection(player.yaw, player.pitch);
  const len = Math.hypot(direction.x, direction.y, direction.z) || 1;
  const ndir = { x: direction.x / len, y: direction.y / len, z: direction.z / len };
  const origin = { x: player.x, y: player.footY + player.eyeHeight, z: player.z };
  const maxDist = Math.max(120, player.height * 18);

  player.fireTimer = charged ? player.shotCooldown * 1.65 : player.shotCooldown;
  player.shotsFired += 1;

  // Closest wall/cover hit
  let bestWallDist = maxDist;
  let bestWall = null;
  for (const box of colliders) {
    const d = rayBoxDistance3D(origin, ndir, box, bestWallDist);
    if (d < bestWallDist) {
      bestWallDist = d;
      bestWall = box;
    }
  }

  // Closest enemy hit before any wall
  let bestEnemyDist = bestWallDist;
  let bestEnemy = null;
  let weakpoint = false;
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    const hitR = enemy.radius * (enemy.isBoss ? 1.12 : 1.08);
    const d = rayCylinderDistance(origin, ndir, enemy.x, enemy.z, enemy.y, enemy.y + enemy.height, hitR, bestEnemyDist);
    if (d < bestEnemyDist) {
      bestEnemyDist = d;
      bestEnemy = enemy;
      const hitY = origin.y + ndir.y * d;
      weakpoint = hitY >= enemy.y + enemy.height * 0.72;
    }
  }

  const baseDamage = charged ? player.chargedDamage : player.shotDamage;
  let hitType = 'miss';
  let hitPos = {
    x: origin.x + ndir.x * bestWallDist,
    y: origin.y + ndir.y * bestWallDist,
    z: origin.z + ndir.z * bestWallDist,
  };
  let damageDealt = 0;
  let killed = false;
  let shatteredId = null;

  if (bestEnemy) {
    hitType = weakpoint ? 'weakpoint' : 'enemy';
    hitPos = {
      x: origin.x + ndir.x * bestEnemyDist,
      y: origin.y + ndir.y * bestEnemyDist,
      z: origin.z + ndir.z * bestEnemyDist,
    };
    damageDealt = Math.round(baseDamage * (weakpoint ? 1.45 : 1.0));
    bestEnemy.hp = Math.max(0, bestEnemy.hp - damageDealt);
    bestEnemy.hitFlash = 0.2;
    bestEnemy.stagger = bestEnemy.isBoss ? 0.08 : 0.16;
    if (bestEnemy.hp <= 0) {
      killEnemy(state, bestEnemy);
      killed = true;
    }
  } else if (bestWall && bestWall.destructible) {
    hitType = 'destructible';
    damageDealt = Math.round(baseDamage * (charged ? 1.4 : 1.15));
    bestWall.hp -= damageDealt;
    if (bestWall.hp <= 0) {
      shatterCollider(state, bestWall, 'shot');
      shatteredId = bestWall.id;
    }
  } else if (bestWall) {
    hitType = 'wall';
  }

  const result = {
    fired: true,
    charged,
    origin,
    hitPos,
    hitType,
    weakpoint,
    damageDealt,
    killed,
    enemyId: bestEnemy ? bestEnemy.id : null,
    shatteredId,
    beamRadius: player.beamRadius * (charged ? 1.6 : 1.0),
  };
  state.events.push({ type: 'player-shot', ...result });
  return result;
}

function maybeSpawnComebackDrones(state, dt) {
  const { player, enemies } = state;
  const boss = enemies.find((e) => e.isBoss && e.alive);
  if (!boss) return;
  const activeMinions = enemies.filter((e) => e.alive && !e.isBoss).length;
  if (activeMinions >= 2 || state.reinforcementCount >= 12) return;
  if (!player.breachedOutdoors && state.wallsBroken === 0 && state.roofBroken === 0) return;

  state.reinforcementTimer -= dt;
  if (state.reinforcementTimer > 0) return;
  state.reinforcementTimer = player.height < 4.5 ? 5.5 : 11.0;

  const angle = state.rng() * Math.PI * 2;
  const dist = clamp(12 + player.height * 1.4, 12, 26);
  const sx = clamp(player.x + Math.cos(angle) * dist, -ARENA_HALF + 6, ARENA_HALF - 6);
  const sz = clamp(player.z + Math.sin(angle) * dist, -ARENA_HALF + 6, ARENA_HALF - 6);
  const scaleH = player.height < 2.5 ? 1.15 : 2.6;
  const id = `reinforce-drone-${++state.reinforcementCount}`;
  const drone = {
    id,
    type: 'drone',
    name: 'DROP DRONE',
    x: sx,
    y: 0,
    z: sz,
    height: scaleH,
    eyeHeight: scaleH * 0.85,
    radius: scaleH * 0.42,
    hp: player.height < 2.5 ? 45 : 140,
    maxHp: player.height < 2.5 ? 45 : 140,
    speed: 3.6,
    damage: 9,
    shrinkAmount: 0.4,
    growReward: player.height < 4.5 ? 1.25 : 1.65,
    fireInterval: 1.7,
    fireCooldown: 1.1,
    range: 46,
    idealRange: 14,
    bulletSpeed: 22,
    outdoor: true,
    isBoss: false,
    alive: true,
    facing: 0,
    moving: false,
    telegraph: 0,
    stagger: 0,
    firing: 0,
    hitFlash: 0,
    phase: state.reinforcementCount * 0.9,
  };
  enemies.push(drone);
  state.events.push({ type: 'enemy-spawn', enemy: drone });
}

export function stepSimulation(state, dt, controls = {}) {
  const stepDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
  // Enforce first-person invariant every step
  state.cameraMode = CAMERA_MODE;
  state.weaponEquipped = true;
  if (state.status !== 'playing' || stepDt <= 0) return state;

  state.time += stepDt;
  const { player, colliders, enemies, projectiles } = state;

  player.fireTimer = Math.max(0, player.fireTimer - stepDt);
  player.invulnTimer = Math.max(0, player.invulnTimer - stepDt);
  player.hurtFlash = Math.max(0, player.hurtFlash - stepDt);
  player.growFlash = Math.max(0, player.growFlash - stepDt);
  player.shrinkFlash = Math.max(0, player.shrinkFlash - stepDt);

  if (Number.isFinite(controls.yaw)) player.yaw = controls.yaw;
  if (Number.isFinite(controls.pitch)) player.pitch = clamp(controls.pitch, -1.42, 1.42);

  // Player horizontal movement
  const forward = clamp(controls.forward || 0, -1, 1);
  const strafe = clamp(controls.strafe || 0, -1, 1);
  const moveLen = Math.hypot(forward, strafe);
  if (moveLen > 0.01) {
    const nf = forward / Math.max(1, moveLen);
    const ns = strafe / Math.max(1, moveLen);
    const speed = player.moveSpeed * (controls.sprint ? 1.32 : 1.0);
    const sinY = Math.sin(player.yaw);
    const cosY = Math.cos(player.yaw);
    const dx = (-sinY * nf + cosY * ns) * speed * stepDt;
    const dz = (-cosY * nf - sinY * ns) * speed * stepDt;
    movePlayer3D(state, dx, dz);
  }

  // Player vertical physics (jump & gravity scaled slightly by size)
  const gravity = 15 + player.height * 1.4;
  if (controls.jump && player.grounded) {
    player.vy = player.jumpVelocity;
    player.grounded = false;
  }
  if (!player.grounded || player.vy !== 0) {
    const nextY = player.footY + player.vy * stepDt;
    player.vy -= gravity * stepDt;
    if (nextY <= 0) {
      player.footY = 0;
      player.vy = 0;
      player.grounded = true;
    } else {
      // Prevent jumping through intact solid roof/tabletop unless tall enough to smash it
      let blockedAbove = false;
      for (const box of colliders) {
        if (!box.intact) continue;
        if (cylinderIntersectsBox(player.x, player.z, nextY, player.height, player.radius, box)) {
          if (box.destructible && player.height >= box.breakHeight) {
            shatterCollider(state, box, 'jump-ram');
          } else {
            blockedAbove = true;
            player.vy = Math.min(0, player.vy);
            break;
          }
        }
      }
      if (!blockedAbove) player.footY = nextY;
    }
  }

  // Firing
  if (controls.fire) {
    firePlayerShot(state, { charged: false });
  } else if (controls.chargedFire) {
    firePlayerShot(state, { charged: true });
  }

  // Enemy AI & firing
  const playerEye = { x: player.x, y: player.footY + player.eyeHeight, z: player.z };
  const playerCenter = { x: player.x, y: player.footY + player.height * 0.55, z: player.z };
  const outdoorActive = player.breachedOutdoors || state.wallsBroken > 0 || state.roofBroken > 0;

  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    enemy.hitFlash = Math.max(0, enemy.hitFlash - stepDt);
    enemy.stagger = Math.max(0, enemy.stagger - stepDt);
    enemy.firing = Math.max(0, enemy.firing - stepDt);
    enemy.fireCooldown = Math.max(0, enemy.fireCooldown - stepDt);

    // Outdoor enemies stay patrolling until player breaks out or shoots them
    if (enemy.outdoor && !outdoorActive && enemy.hp === enemy.maxHp) {
      enemy.facing = Math.atan2(player.x - enemy.x, player.z - enemy.z);
      enemy.moving = false;
      continue;
    }

    const dx = player.x - enemy.x;
    const dz = player.z - enemy.z;
    const dist = Math.hypot(dx, dz) || 1;
    enemy.facing = Math.atan2(dx, dz);

    const enemyMuzzle = { x: enemy.x, y: enemy.y + enemy.height * 0.68, z: enemy.z };
    const canSee = dist <= enemy.range && hasLineOfSight3D(enemyMuzzle, playerCenter, colliders);

    // Movement
    let mvx = 0;
    let mvz = 0;
    if (enemy.stagger <= 0) {
      const strafeDir = Math.sin(state.time * 0.75 + enemy.phase) >= 0 ? 1 : -1;
      if (!canSee || dist > enemy.idealRange + 3) {
        mvx = (dx / dist) * enemy.speed;
        mvz = (dz / dist) * enemy.speed;
      } else if (dist < enemy.idealRange * 0.62) {
        mvx = (-dx / dist) * enemy.speed * 0.55 + (-dz / dist) * enemy.speed * 0.45 * strafeDir;
        mvz = (-dz / dist) * enemy.speed * 0.55 + (dx / dist) * enemy.speed * 0.45 * strafeDir;
      } else {
        mvx = (-dz / dist) * enemy.speed * 0.65 * strafeDir;
        mvz = (dx / dist) * enemy.speed * 0.65 * strafeDir;
      }
      const nextEx = clamp(enemy.x + mvx * stepDt, -ARENA_HALF + enemy.radius + 1, ARENA_HALF - enemy.radius - 1);
      const nextEz = clamp(enemy.z + mvz * stepDt, -ARENA_HALF + enemy.radius + 1, ARENA_HALF - enemy.radius - 1);
      if (!isCylinderBlocked(nextEx, enemy.z, enemy.y, enemy.height, enemy.radius, colliders)) enemy.x = nextEx;
      if (!isCylinderBlocked(enemy.x, nextEz, enemy.y, enemy.height, enemy.radius, colliders)) enemy.z = nextEz;
      enemy.moving = Math.hypot(mvx, mvz) > 0.25;
    } else {
      enemy.moving = false;
    }

    // Telegraph & fire
    enemy.telegraph = canSee && enemy.fireCooldown < 0.38 ? 1 : 0;
    if (canSee && enemy.fireCooldown <= 0) {
      enemy.fireCooldown = enemy.fireInterval;
      enemy.firing = 0.2;
      const aimY = player.underFurniture ? player.footY + player.height * 0.6 : playerEye.y * 0.9;
      const tx = player.x - enemyMuzzle.x;
      const ty = aimY - enemyMuzzle.y;
      const tz = player.z - enemyMuzzle.z;
      const tLen = Math.hypot(tx, ty, tz) || 1;
      const shots = enemy.isBoss ? 3 : 1;
      for (let s = 0; s < shots; s++) {
        const spreadAngle = shots === 1 ? 0 : (s - 1) * 0.11;
        const cosA = Math.cos(spreadAngle);
        const sinA = Math.sin(spreadAngle);
        const bx = (tx / tLen) * cosA - (tz / tLen) * sinA;
        const bz = (tx / tLen) * sinA + (tz / tLen) * cosA;
        const by = ty / tLen;
        projectiles.push({
          x: enemyMuzzle.x,
          y: enemyMuzzle.y,
          z: enemyMuzzle.z,
          vx: bx * enemy.bulletSpeed,
          vy: by * enemy.bulletSpeed,
          vz: bz * enemy.bulletSpeed,
          radius: enemy.isBoss ? 0.55 : enemy.height > 3 ? 0.28 : 0.14,
          damage: enemy.damage,
          shrinkAmount: enemy.shrinkAmount,
          source: enemy.name,
          isBoss: enemy.isBoss,
          life: 4.5,
        });
      }
      state.events.push({ type: 'enemy-shoot', enemyId: enemy.id, isBoss: enemy.isBoss, x: enemyMuzzle.x, y: enemyMuzzle.y, z: enemyMuzzle.z });
    }
  }

  // Step enemy projectiles
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= stepDt;
    if (p.life <= 0) {
      projectiles.splice(i, 1);
      continue;
    }
    const moveX = p.vx * stepDt;
    const moveY = p.vy * stepDt;
    const moveZ = p.vz * stepDt;
    const stepD = Math.hypot(moveX, moveY, moveZ) || 1e-5;
    const ndir = { x: moveX / stepD, y: moveY / stepD, z: moveZ / stepD };

    // Blocked by any intact collider (including tabletops shielding a mini player!)
    let hitCollider = false;
    for (const box of colliders) {
      if (rayBoxDistance3D(p, ndir, box, stepD + p.radius) <= stepD + p.radius) {
        hitCollider = true;
        break;
      }
    }
    if (hitCollider) {
      projectiles.splice(i, 1);
      continue;
    }

    // Check player hit (cylinder scaled to player's REAL height and radius!)
    const hitDist = rayCylinderDistance(
      p,
      ndir,
      player.x,
      player.z,
      player.footY,
      player.footY + player.height,
      player.radius + p.radius,
      stepD,
    );
    if (hitDist <= stepD) {
      damagePlayer(state, p.damage, p.shrinkAmount, p.source);
      projectiles.splice(i, 1);
      continue;
    }

    p.x += moveX;
    p.y += moveY;
    p.z += moveZ;
    if (p.y <= 0 || Math.abs(p.x) > ARENA_HALF || Math.abs(p.z) > ARENA_HALF) {
      projectiles.splice(i, 1);
    }
  }

  maybeSpawnComebackDrones(state, stepDt);
  return state;
}

export function getMissionSummary(state) {
  const boss = state.enemies.find((e) => e.isBoss);
  const indoorAlive = state.enemies.filter((e) => e.alive && !e.outdoor).length;
  const outdoorMidAlive = state.enemies.filter((e) => e.alive && e.outdoor && !e.isBoss).length;

  if (state.status === 'victory') {
    return {
      phase: 'VICTORY',
      title: 'COLOSSUS DESTROYED',
      objective: '巨大ロボを撃破！ R キーまたはボタンで即リトライ',
    };
  }
  if (state.status === 'defeat') {
    return {
      phase: 'DEFEAT',
      title: 'SIGNAL LOST',
      objective: '戦闘不能 — R キーまたはボタンで即リトライ',
    };
  }
  if (state.player.underFurniture) {
    return {
      phase: 'COVER',
      title: '家具下で回避中',
      objective: '安全地帯から撃ち返して倒し、再成長せよ！',
    };
  }
  if (!state.player.breachedOutdoors && state.wallsBroken === 0 && state.roofBroken === 0) {
    if (state.player.height >= WALL_BREAK_HEIGHT) {
      return {
        phase: 'BREACH',
        title: '壁・屋根破壊サイズ到達！',
        objective: '正面ガラス壁へ突進・射撃して屋外へ突破せよ！',
      };
    }
    return {
      phase: 'INDOOR',
      title: `店内交戦 (残 ${indoorAlive})`,
      objective: '敵を倒して巨大化せよ！ 被弾縮小時はテーブル下へ退避',
    };
  }
  if (state.player.height < 9.5 && outdoorMidAlive > 0) {
    return {
      phase: 'GROW',
      title: `屋外成長戦 (中型残 ${outdoorMidAlive})`,
      objective: `中型ロボを撃破して巨人化せよ (目標 10m+ / 現在 ${state.player.height.toFixed(1)}m)`,
    };
  }
  return {
    phase: 'BOSS',
    title: '巨大ロボ決戦',
    objective: boss
      ? `${boss.name} と同じ目線で撃ち合え！ (HP ${Math.ceil(boss.hp)}/${boss.maxHp})`
      : '巨大ロボを撃破せよ！',
  };
}
