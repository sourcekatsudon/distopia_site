const assert = require('node:assert/strict'),
  load = require('./load-module.cjs');
(async () => {
  const api = (name) => load(__dirname + '/../js/fps/' + name + '.js');
  const {
    startOrder,
    floorPlan,
    objective,
    advanceTask,
    defend,
    ride,
    floorMap,
    inReach,
    dropPoint,
    targets,
  } = await api('last-order');
  const { createCampaignLayout } = await api('campaign-layout');
  const { circleBlocked } = await api('simulation');
  const { weaponDefinition, shotFor } = await api('weapon-defs');
  const { COMBATANTS, createCombatPlayer, createEnemyState, stepCombatEnemy } = await api('combat');
  for (let seed = 0; seed < 100; seed++) {
    let order = startOrder();
    const map = createCampaignLayout(seed);
    for (let f = 0; f < 7; f++) {
      const plan = floorPlan(map, f),
        view = floorMap(map, plan),
        i = plan.spec.sector,
        layout = view.segmentLayout(i);
      const boxes = layout.staticBoxes.concat(layout.destructibles.map((d) => d.collider));
      for (let depth = f ? 2 : 0; depth < plan.end - 1; depth += 0.25) {
        const { x, z } = plan.at(depth);
        assert(!circleBlocked(x, z, 1.7, boxes, 0.4), 'route ' + [seed, f, x, z]);
      }
      if (f < 6) assert(circleBlocked(0, plan.start - plan.end, 2.65, boxes), 'locked exit blocks jump');
      assert.equal(ride(order), null);
      for (const task of plan.tasks) {
        assert.equal(objective(order, plan), task);
        const d = plan.start - task.z,
          walk = plan.at(d, plan.spec.room ? task.x : 0);
        if (f !== 4)
          assert(
            !circleBlocked(walk.x, walk.z, 1.7, boxes) && inReach(walk, task, boxes),
            'reachable ' + [seed, f, task.label],
          );
        if (f === 3) {
          const q = plan.evidence;
          assert(!circleBlocked(q.x, q.z, 1.7, boxes));
          order.evidence = true;
        }
        advanceTask(order, plan);
        if (f === 2) {
          assert.equal(defend(order, plan, plan.at(0), 11), false);
          assert.equal(order.hold, 10);
          assert.equal(defend(order, plan, task, 9), false);
          assert.equal(defend(order, plan, task, 1), true);
        }
      }
      assert.equal(objective(order, plan), plan.exit);
      assert(!circleBlocked(plan.exit.x, plan.exit.z, 1.7, boxes));
      order.bombs = 0;
      order = ride(order);
      if (f < 6) {
        assert.equal(order.bombs, 2);
        assert.equal(order.evidence, f >= 3);
      }
    }
    assert.equal(order, null);
  }
  const player = createCombatPlayer({ x: 0, z: 0 });
  const wall = [{ minX: -2, maxX: 2, minY: 0, maxY: 4, minZ: -1.1, maxZ: -0.8 }];
  const e = createEnemyState('guard', { id: 'g', z: -2 });
  assert.equal(targets(player, [e], wall, 8).length, 0);
  assert.equal(targets(player, [e], [], 3, 0).length, 1);
  assert.equal(targets(player, [e], [], 3, Math.PI).length, 0);
  assert.equal(dropPoint(player, 0, wall), null);
  e.hp = 40;
  e.z = -8;
  stepCombatEnemy(e, player, 0.05);
  assert.equal(e.state, 'RETREAT');
  for (const [type, count] of [
    ['director', 5],
    ['spitter', 3],
    ['hound', 1],
    ['guard', 1],
  ]) {
    const actor = createEnemyState(type, { id: type, z: type === 'guard' ? -1.8 : -5 });
    actor.cooldown = 0;
    const events = [];
    for (let n = 0; n < 27; n++) events.push(...stepCombatEnemy(actor, player, 0.05));
    assert.equal(events.filter((v) => v.type === 'shoot' || v.type === 'melee').length, count, type);
  }
  assert.equal(Object.keys(COMBATANTS).length, 11);
  const dps = [];
  for (let lv = 1; lv <= 5; lv++) {
    const w = weaponDefinition(lv);
    dps.push(w.damage / w.cooldown);
    if (lv > 1) assert(dps.at(-1) > dps.at(-2) && dps.at(-1) < 1.4 * dps.at(-2));
    assert.equal(shotFor(lv, 0).chain, 0);
    assert(shotFor(lv, 1).pierce <= 3);
  }
  console.log(
    '100 seeds x 7 floors, tasks, lift locks, defense, evidence, tools, attacks and DPS',
    dps.map(Math.round),
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
