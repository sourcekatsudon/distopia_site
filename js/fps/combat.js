import { movePlayer, hasSight, nearestNode, findPath, rayBoxDistance } from './simulation.js';
export const ENEMY_DEFS = Object.freeze({
  drone: {
    name: 'SCOUT DRONE',
    hp: 45,
    speed: 3.4,
    damage: 1.2,
    interval: 0.95,
    burst: 3,
    burstGap: 0.12,
    bulletSpeed: 22,
    spread: 1.1,
    windup: 0.4,
    range: 34,
    ideal: 17,
    radius: 0.48,
  },
  soldier: {
    name: 'EXECUTION SOLDIER',
    hp: 80,
    speed: 2.2,
    damage: 1.5,
    interval: 0.9,
    burst: 3,
    burstGap: 0.1,
    bulletSpeed: 20,
    spread: 1.15,
    windup: 0.45,
    range: 38,
    ideal: 15,
    radius: 0.46,
  },
  assassin: {
    name: 'RUSH ASSASSIN',
    hp: 65,
    speed: 6,
    damage: 19,
    interval: 1.25,
    bulletSpeed: 0,
    spread: 0,
    windup: 0.85,
    range: 2.1,
    ideal: 1.5,
    radius: 0.4,
  },
  sniper: {
    name: 'SNIPER UNIT',
    hp: 65,
    speed: 1.1,
    damage: 5,
    interval: 2.0,
    burst: 3,
    burstGap: 0.14,
    bulletSpeed: 68,
    spread: 0.1,
    windup: 1.05,
    range: 65,
    ideal: 32,
    radius: 0.46,
  },
  guardian: {
    name: 'SHIELD GUARDIAN',
    hp: 135,
    speed: 1.7,
    damage: 2,
    interval: 1.05,
    burst: 3,
    burstGap: 0.12,
    bulletSpeed: 19,
    spread: 0.95,
    windup: 0.55,
    range: 35,
    ideal: 13,
    radius: 0.65,
    shieldHP: 90,
  },
  heavy: {
    name: 'HEAVY ENFORCER',
    hp: 280,
    speed: 1.2,
    damage: 3,
    interval: 1.25,
    burstGap: 0.1,
    bulletSpeed: 16,
    spread: 1.0,
    windup: 0.7,
    range: 42,
    ideal: 19,
    radius: 0.85,
    burst: 3,
  },
  turret: {
    name: 'SUPPRESSION TURRET',
    hp: 110,
    speed: 0,
    damage: 1.5,
    interval: 0.85,
    burstGap: 0.1,
    bulletSpeed: 25,
    spread: 1.1,
    windup: 0.45,
    range: 48,
    ideal: 24,
    radius: 0.7,
    burst: 3,
  },
});
// Keep the mechanical roster separately addressable for EMP and hacking.
export const COMBATANTS = Object.freeze({
  ...ENEMY_DEFS,
  guard: {
    ...ENEMY_DEFS.soldier,
    name: 'HOUSE SECURITY',
    hp: 94,
    speed: 3.25,
    burst: 2,
    damage: 3.4,
    windup: 0.58,
  },
  hound: {
    ...ENEMY_DEFS.assassin,
    name: 'BROOD RUNNER',
    hp: 98,
    speed: 4.8,
    range: 6.8,
    windup: 0.68,
    damage: 16,
    interval: 1.45,
  },
  spitter: {
    ...ENEMY_DEFS.drone,
    name: 'BILE BLOOM',
    hp: 132,
    range: 24,
    ideal: 10,
    windup: 1.12,
    spread: 0.12,
    burst: 1,
    damage: 11,
    bulletSpeed: 10,
    interval: 1.9,
  },
  director: {
    ...ENEMY_DEFS.heavy,
    name: 'THE DIRECTOR',
    hp: 1040,
    speed: 1.55,
    damage: 6,
    burst: 1,
    interval: 1.35,
    windup: 1.05,
    spread: 0,
    ideal: 11,
  },
});
export function createCombatPlayer({ x = 0, z = 8, capacity = 12, reloadSeconds = 1.5 } = {}) {
  return {
    x,
    y: 1.7,
    z,
    vy: 0,
    hp: 100,
    shield: 75,
    energy: capacity,
    capacity,
    reloadSeconds,
    charge: 0,
    reload: 0,
    cooldown: 0,
    hurtTime: 0,
    kills: 0,
    grounded: true,
    lastSource: '',
    lastDamage: 0,
  };
}
export function takeCombatDamage(p, amount, source = 'UNKNOWN') {
  amount = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const before = p.hp + p.shield,
    absorbed = Math.min(p.shield, amount);
  p.shield -= absorbed;
  p.hp = Math.max(0, p.hp - (amount - absorbed));
  p.hurtTime = 5;
  p.lastSource = source;
  p.lastDamage = amount;
  return before - p.hp - p.shield;
}
export function tickVitals(p, dt) {
  const wait = p.hurtTime || 0;
  p.hurtTime = Math.max(0, wait - dt);
  p.shield = Math.min(75, p.shield + Math.max(0, dt - wait) * 12);
}
export function createEnemyState(type, { id, x = 0, z = -10, encounter = 0, arrival = 0 } = {}) {
  const d = COMBATANTS[type] || ENEMY_DEFS.soldier;
  return {
    id,
    type,
    x,
    z,
    y: 1.7,
    hp: d.hp,
    maxHP: d.hp,
    shieldHP: d.shieldHP || 0,
    encounter,
    arrival,
    state: 'ALERT',
    phase: encounter * 0.43,
    age: 0,
    cooldown: 1.3,
    burstLeft: 0,
    burstClock: 0,
    burstIndex: 0,
    telegraph: 0,
    stagger: 0,
    deadAt: 0,
    facing: 0,
    moving: false,
    aimX: x,
    aimY: 1.7,
    aimZ: z + 10,
  };
}
export function guardianAbsorption(e, origin, damage, armorMultiplier = 1) {
  if (e.type !== 'guardian' || e.shieldHP <= 0) return { absorbed: 0, shieldDamage: 0 };
  const dx = origin.x - e.x,
    dz = origin.z - e.z,
    l = Math.hypot(dx, dz) || 1,
    dot = (dx / l) * Math.sin(e.facing || 0) + (dz / l) * Math.cos(e.facing || 0);
  if (dot < 0.38) return { absorbed: 0, shieldDamage: 0 };
  const shieldDamage = Math.min(e.shieldHP, damage * armorMultiplier);
  return { shieldDamage, absorbed: Math.min(damage, shieldDamage / Math.max(1, armorMultiplier)) };
}
// Distance to the first sphere entry along a normalized ray, including inside starts.
export function raySphereEntry(origin, direction, center, radius) {
  const x = origin.x - center.x,
    y = origin.y - center.y,
    z = origin.z - center.z,
    c = x * x + y * y + z * z - radius * radius;
  if (c <= 0) return 0;
  const b = x * direction.x + y * direction.y + z * direction.z,
    d = b * b - c;
  if (d < 0) return Infinity;
  const t = -b - Math.sqrt(d);
  return t >= 0 ? t : Infinity;
}
export function stepCombatEnemy(e, p, dt, { colliders = [], nodes = [], time = 0 } = {}) {
  const d = COMBATANTS[e.type] || ENEMY_DEFS.soldier,
    out = [];
  e.age += dt;
  e.cooldown = Math.max(0, e.cooldown - dt);
  e.stagger = Math.max(0, (e.stagger || 0) - dt);
  e.moving = false;
  if (e.hp <= 0) {
    e.state = 'DESTROYED';
    return out;
  }
  if (e.arrival > 0) return out;
  if (e.stagger > 0) {
    e.state = 'STAGGER';
    e.dash = 0;
    e.burstLeft = 0;
    e.burstClock = 0;
    e.telegraph = 0;
    e.cooldown = Math.max(e.cooldown, 0.2);
    return out;
  }
  const dx = p.x - e.x,
    dz = p.z - e.z,
    dist = Math.hypot(dx, dz);
  e.facing = Math.atan2(dx, dz);
  const visible = hasSight(e, p, colliders);
  if (p.cloaked) {
    e.telegraph = e.burstLeft = e.dash = 0;
    e.state = 'SEARCH';
    e.cooldown = Math.max(0.35, e.cooldown);
    return out;
  }
  if (e.dash > 0) {
    const step = Math.min(e.dash, dt);
    e.dash -= step;
    const next = movePlayer(e, e.runX * step, e.runZ * step, colliders, d.radius);
    e.x = next.x;
    e.z = next.z;
    e.state = 'LUNGE';
    e.moving = true;
    if (Math.hypot(p.x - e.x, p.z - e.z) < 1.65 && hasSight(e, p, colliders)) {
      out.push({ type: 'melee', damage: d.damage });
      e.dash = 0;
    }
    if (e.dash <= 0) e.cooldown = d.interval;
    return out;
  }
  if (e.type === 'guard' && !e.retired && e.hp < e.maxHP * 0.6 && dist > 3) {
    e.retired = true;
    e.retreat = 1.6;
    e.burstLeft = e.telegraph = 0;
    let best = Infinity;
    for (const n of nodes) {
      const gap = Math.hypot(n.x - e.x, n.z - e.z);
      if (gap < best && gap < 7 && hasSight(e, n, colliders) && !hasSight(n, p, colliders)) {
        e.shelter = n;
        best = gap;
      }
    }
  }
  if (e.retreat > 0 && dist > 3) {
    e.retreat -= dt;
    e.state = 'RETREAT';
    const x = e.shelter ? e.shelter.x - e.x : -dx,
      z = e.shelter ? e.shelter.z - e.z : -dz;
    const scale = Math.min(1, (d.speed * dt) / (Math.hypot(x, z) || 1)),
      pos = movePlayer(e, x * scale, z * scale, colliders, d.radius);
    e.x = pos.x;
    e.z = pos.z;
    e.moving = true;
    return out;
  }
  const shot = () => ({ type: 'shoot', aimX: e.aimX, aimY: e.aimY, aimZ: e.aimZ, round: e.burstIndex++ });
  if (e.burstLeft > 0) {
    e.state = 'ATTACK';
    e.burstClock -= dt;
    if (e.burstClock <= 1e-7) {
      out.push(shot());
      e.burstLeft--;
      if (e.burstLeft > 0) e.burstClock += d.burstGap;
      else e.cooldown = d.interval;
    }
    return out;
  }
  if (e.telegraph > 0) {
    e.state = 'TELEGRAPH';
    e.telegraph = Math.max(0, e.telegraph - dt);
    if (e.telegraph === 0) {
      if (e.type === 'hound') {
        const dx = e.aimX - e.x,
          dz = e.aimZ - e.z,
          len = Math.hypot(dx, dz) || 1;
        e.runX = (dx / len) * 15;
        e.runZ = (dz / len) * 15;
        e.dash = Math.min(0.5, (len + 0.5) / 15);
      } else if (e.punch || e.type === 'assassin') {
        if (visible && dist < 2.2)
          out.push({
            type: 'melee',
            damage: e.punch ? 13 : d.damage,
            aimX: e.aimX,
            aimY: e.aimY,
            aimZ: e.aimZ,
          });
        e.cooldown = d.interval;
      } else {
        e.burstIndex = 0;
        if (e.type === 'spitter' || e.type === 'director') {
          const fan = e.type === 'spitter' ? 1 : e.hp < e.maxHP * 0.5 ? 4 : 2;
          for (let n = -fan; n <= fan; n++) out.push({ ...shot(), angle: n * 0.14 });
          e.cooldown = fan === 4 ? 0.8 : d.interval;
        } else {
          out.push(shot());
          e.burstLeft = d.burst - 1;
          e.burstClock = d.burstGap;
        }
        e.state = 'ATTACK';
      }
    }
    return out;
  }
  const sight = hasSight({ x: e.x, z: e.z, y: 1.65 }, { x: p.x, z: p.z, y: p.y }, colliders);
  let cover = false;
  if (!sight && dist < d.range && e.type !== 'assassin' && e.type !== 'hound') {
    const origin = { x: e.x, y: 1.65, z: e.z },
      direction = { x: dx / (dist || 1), y: 0, z: dz / (dist || 1) };
    let nearest = dist,
      first = null;
    for (const b of colliders) {
      const t = rayBoxDistance(origin, direction, b, dist);
      if (t < nearest) {
        nearest = t;
        first = b;
      }
    }
    cover = !!first?.destructibleId;
  }
  // A close counter has its own recovery. A ranged reload should not make
  // guards retreat all the way to their preferred range before trying one.
  const counter = visible && dist < 2.05 && e.age >= (e.nextPunch || 0) &&
    ['soldier', 'guard', 'heavy', 'guardian', 'director'].includes(e.type);
  if (counter || (dist <= d.range && (sight || cover) && e.cooldown <= 0)) {
    e.punch = counter;
    if (counter) e.nextPunch = e.age + 1.65;
    e.telegraph = e.punch ? 0.46 : d.windup;
    e.aimX = p.x;
    e.aimY = p.y;
    e.aimZ = p.z;
    e.state = 'TELEGRAPH';
    out.push({ type: 'warn' });
    return out;
  }
  let vx = 0,
    vz = 0;
  if (d.speed > 0) {
    if (!sight || dist > d.ideal + 3 || e.type === 'assassin' || (e.type === 'hound' && e.cooldown <= 0)) {
      let tx = p.x,
        tz = p.z;
      if (!sight && nodes.length) {
        e.pathTimer = (e.pathTimer || 0) - dt;
        if (e.pathTimer <= 0) {
          e.path = findPath(nodes, nearestNode(nodes, e), nearestNode(nodes, p));
          e.pathTimer = 0.65;
        }
        const node = nodes[e.path?.[1]];
        if (node) {
          tx = node.x;
          tz = node.z;
        }
      }
      const l = Math.hypot(tx - e.x, tz - e.z) || 1;
      vx = ((tx - e.x) / l) * d.speed;
      vz = ((tz - e.z) / l) * d.speed;
      e.state = 'CHASE';
    } else {
      const sign = Math.sin(time * 0.52 + e.phase) > 0 ? 1 : -1;
      vx = (-dz / (dist || 1)) * d.speed * 0.55 * sign;
      vz = (dx / (dist || 1)) * d.speed * 0.55 * sign;
      if (dist < d.ideal - 4) {
        vx -= (dx / (dist || 1)) * d.speed * 0.65;
        vz -= (dz / (dist || 1)) * d.speed * 0.65;
      }
      e.state = 'STRAFE';
    }
    const m = movePlayer({ x: e.x, y: 1.7, z: e.z }, vx * dt, vz * dt, colliders, d.radius);
    e.moving = Math.hypot(m.x - e.x, m.z - e.z) > 0.002;
    e.x = m.x;
    e.z = m.z;
  } else e.state = 'TRACK';
  return out;
}
