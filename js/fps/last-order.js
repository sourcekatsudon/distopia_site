import { SEGMENTS, HANGAR_Z } from './campaign-layout.js';
import { hasSight, circleBlocked } from './simulation.js';

// The three interior rooms reuse a local coordinate frame, never their state.
// 'sector' indexes the original navigation mesh. 'floor' indexes the story.
export const FLOORS = [
  {
    code: 'B5',
    name: '市民登録局',
    title: 'CITIZEN RECORDS',
    sector: 0,
    color: 0xffae55,
    fog: 0x402438,
    tasks: [['伝票を照合', 24, 1, '伝票 #071  /  ご注文者と食材の登録番号が一致しました。']],
  },
  {
    code: 'B4',
    name: '冷凍物流庫',
    title: 'COLD FREIGHT',
    sector: 1,
    color: 0x67daff,
    fog: 0x123a52,
    tasks: [
      ['冷却を解除', 20, -1, '解凍完了。搬送ラインの行き先を変更してください。'],
      ['搬送先を変更', 52, 1, '配送先を「調理室」から「廃棄」に変更しました。'],
    ],
  },
  {
    code: 'B3',
    name: '培養炉',
    title: 'INCUBATION',
    sector: 2,
    color: 0x45ffbb,
    fog: 0x073835,
    tasks: [['停止処理を開始', 36, -1, '停止まで装置の半径 8 m 以内を確保してください。']],
  },
  {
    code: 'B2',
    name: '社員居住区',
    title: 'CREW QUARTERS',
    sector: 2,
    color: 0xffc281,
    fog: 0x512838,
    room: 'quarters',
    end: 44,
    tasks: [
      ['社員証を回収', 13, -5, '夜勤者 071。日報「客が来ない。なのに毎日、注文だけが増える。」'],
      ['記録を復号', 31, 5, '最後の出勤記録は 83 年前。支配者だけが営業を続けています。'],
    ],
  },
  {
    code: 'B1',
    name: '中央管理室',
    title: 'THE DIRECTOR',
    sector: 2,
    color: 0xff476d,
    fog: 0x390d29,
    room: 'director',
    end: 48,
    tasks: [['支配者を停止', 30, 0, '支配者の接続が切断されました。地上階を開放。']],
  },
  {
    code: '1F',
    name: 'チキンハウス',
    title: 'CHICKEN HOUSE',
    sector: 2,
    color: 0xffce76,
    fog: 0x643422,
    room: 'diner',
    end: 36,
    tasks: [['最後の注文を確認', 22, 0, '「お客様」の欄は空白だった。食材の欄にだけ、自分の名前がある。']],
  },
  {
    code: 'RF',
    name: '軌道艇格納庫',
    title: 'ORBITAL DOCK',
    sector: 3,
    color: 0x958aff,
    fog: 0x1d2350,
    tasks: [['発進ロックを解除', 44, 1, '離陸許可。搭乗して追撃機を振り切れ。']],
  },
];
export const FLOOR_ROSTERS = [
  ['soldier', 'drone', 'guard', 'turret', 'guard', 'drone'],
  ['guard', 'assassin', 'sniper', 'drone', 'turret', 'guard', 'hound'],
  ['hound', 'guardian', 'guard', 'spitter', 'heavy', 'hound', 'turret'],
  ['guard', 'hound', 'guard', 'spitter', 'assassin', 'sniper'],
  ['drone', 'guardian', 'hound', 'guard'],
  [],
  ['guardian', 'heavy', 'hound', 'sniper', 'turret', 'guard', 'spitter', 'drone'],
];
export function startOrder(floor = 0, evidence = false) {
  return { floor, step: 0, evidence, hold: 0, bombs: 2, sentries: 1, emp: 1, cloak: 1 };
}
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function floorPlan(map, floor) {
  const spec = FLOORS[floor],
    i = spec.sector,
    s = SEGMENTS[i],
    start = s.startZ,
    end = spec.end || 77;
  const at = (depth, x = 0) => ({ x: (spec.room ? 0 : map.centerAt(i, depth)) + x, z: start - depth });
  const place = (d, x) => at(d, spec.room ? x : x * 1.65);
  const tasks = spec.tasks.map(([label, d, x, message]) => ({ ...place(d, x), label, message }));
  const exit =
    i === 3
      ? { x: 0, z: HANGAR_Z + 3, label: '宇宙艇に搭乗' }
      : { ...at(end - 1), label: 'リフトで ' + FLOORS[floor + 1].code + ' へ' };
  const evidence = floor === 3 ? { ...at(29, -6), label: '極秘の納品書を保存' } : null;
  return { floor, spec, start, end, tasks, exit, evidence, at };
}
export function objective(order, plan) {
  return plan.tasks[order.step] || plan.exit;
}
export function inReach(player, target, boxes) {
  return distance(player, target) < 3.25 && hasSight({ ...player, y: 1.35 }, target, boxes);
}
export function advanceTask(order, plan) {
  const task = plan.tasks[order.step];
  if (!task || plan.floor !== order.floor) return '';
  if (order.floor === 2) {
    if (!order.hold) order.hold = 10;
  } else order.step++;
  return task.message;
}
export function defend(order, plan, p, dt) {
  if (order.hold <= 0 || distance(p, plan.tasks[0]) > 8) return false;
  order.hold = Math.max(0, order.hold - dt);
  if (order.hold > 0) return false;
  order.step++;
  return true;
}
export function ride(order) {
  if (order.step !== FLOORS[order.floor].tasks.length || order.floor === FLOORS.length - 1) return null;
  return startOrder(order.floor + 1, order.evidence);
}
export function floorMap(map, plan) {
  const original = map.segmentLayout,
    { spec, at, start, end } = plan;
  // A closed bulkhead, including the space above the door, prevents jumping floors.
  const data = original(spec.sector);
  const boxes = spec.room ? [] : data.staticBoxes.slice();
  function wall(tag, x, z, w, d, h = 12) {
    boxes.push({
      id: spec.code + '-' + tag,
      segment: spec.sector,
      tag,
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      minY: 0,
      maxY: h,
      height: h,
      enabled: true,
      protected: true,
    });
  }
  if (spec.sector !== 0) wall('rear', 0, start + 0.05, 44, 0.22, 18);
  if (spec.sector !== 3) wall('lift', 0, start - end - 0.25, 44, 0.48, 18);
  let local = { ...data, staticBoxes: boxes, s: { ...data.s, name: spec.title } };
  const partitions = [];
  function partition(id, x, z, w, h, depth, style) {
    const collider = {
      id,
      tag: 'wall',
      destructibleId: id,
      segment: spec.sector,
      minX: x - w / 2,
      maxX: x + w / 2,
      minY: 0,
      maxY: h,
      minZ: z - depth / 2,
      maxZ: z + depth / 2,
      enabled: true,
    };
    partitions.push({
      id,
      collider,
      segment: spec.sector,
      type: 'wall',
      style,
      position: { x, y: h / 2, z },
      size: { x: w, y: h, z: depth },
    });
  }
  if (plan.floor === 0) {
    partition('env-0-wall-lobby', 3.1, 2.3, 2.65, 2.62, 0.32, 'records');
    for (const side of [-1, 1])
      partition('env-0-archive-' + side, 5.6 * side, start - 7.4, 3.6, 3.3, 0.72, 'archive');
  }
  if (plan.floor === 2) {
    for (let d = 16; d < 65; d += 8)
      for (const side of [-1, 1]) {
        const point = at(d, side * (Math.min(8, map.widthAt(2, d)) - 1.2));
        wall('vessel' + d + '-' + side, point.x, point.z, 1.56, 1.56, 5);
      }
  }
  if (spec.room) {
    for (const side of [-1, 1]) {
      wall('outer' + side, side * 10.5, start - 40, 1, 80);
      if (spec.room === 'director') {
        for (const d of [14, 32]) wall('server' + side + d, side * 5, start - d, 2.2, 3, 4.8);
      } else
        for (let d = 9; d < end - 5; d += 8) {
          wall('booth' + side + d, side * 5, start - d, 4, 2, spec.room === 'diner' ? 1.1 : 2.65);
        }
    }
    local = {
      ...local,
      s: { ...local.s, kind: spec.room, halfWidth: 10 },
      destructibles: [],
      entries: [14, 25, 36].map((d, n) => ({
        ...at(d, n % 2 ? -2 : 2),
        portalX: n % 2 ? -10 : 10,
        segment: 2,
        side: n % 2 ? -1 : 1,
      })),
      guide: Array.from({ length: Math.floor(end / 4) }, (_, j) => ({ ...at(2 + j * 4), width: 10 })),
    };
  }
  if (spec.room) {
    // Breakable dividers off the main aisle. Never attach them to mission gates.
    for (const side of [-1, 1])
      partition(
        'divider-' + spec.code + '-' + side,
        5.3 * side,
        start - (plan.floor === 4 ? 21 : 13.8),
        4.1,
        plan.floor === 5 ? 2 : 2.7,
        0.22,
        plan.floor === 5 ? 'diner' : 'records',
      );
  }
  local.destructibles = [...local.destructibles, ...partitions];
  const view = { ...map, segmentLayout: (i) => (i === spec.sector ? local : original(i)) };
  if (spec.room) {
    view.centerAt = (i, d) => (i === 2 ? 0 : map.centerAt(i, d));
    view.widthAt = (i, d) => (i === 2 ? 10 : map.widthAt(i, d));
  }
  return view;
}
export function dropPoint(player, yaw, boxes) {
  for (const length of [1.6, 1.05, 0.6]) {
    const spot = { x: player.x - Math.sin(yaw) * length, z: player.z - Math.cos(yaw) * length, y: 0.35 };
    if (!circleBlocked(spot.x, spot.z, 1.7, boxes, 0.33) && hasSight(spot, player, boxes)) return spot;
  }
  return null;
}
export function targets(origin, enemies, boxes, range, yaw = null) {
  const visible = enemies.filter((e) => {
    if (e.hp <= 0 || e.arrival > 0 || distance(origin, e) > range) return false;
    if (
      yaw != null &&
      -(e.x - origin.x) * Math.sin(yaw) - (e.z - origin.z) * Math.cos(yaw) < distance(origin, e) * 0.42
    )
      return false;
    return hasSight(origin, e, boxes);
  });
  return visible.sort((a, b) => distance(origin, a) - distance(origin, b));
}
