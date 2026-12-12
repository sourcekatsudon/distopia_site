const assert = require('node:assert/strict');
(async () => {
  const { createCombatRobot } = await import('../js/fps/combat-robots.js');
  const { COMBATANTS } = await import('../js/fps/combat.js');
  const { Vector3, Raycaster } = await import('../vendor/three.module.js');
  let count = 0;
  for (const quality of ['low', 'high'])
    for (const type of Object.keys(COMBATANTS)) {
      const model = createCombatRobot(type, { quality, seed: 731 });
      const { root, hitMeshes } = model;
      const resources = new Set();
      const y =
        { director: 2.65, guard: 1.79, hound: 1.13, spitter: 1.46, drone: 1.65, heavy: 3.1, turret: 1.49 }[
          type
        ] ?? 2.1;
      root.updateMatrixWorld(true);
      root.traverse((o) => {
        if (!o.geometry) return;
        resources.add(o.geometry);
        resources.add(o.material);
        for (const attr of Object.values(o.geometry.attributes))
          assert(attr.array.every(Number.isFinite), type);
        assert(o.geometry.index.array.every((x) => x < o.geometry.attributes.position.count));
      });
      assert(hitMeshes.every((m) => m.userData.part && m.userData.multiplier > 0));
      const ray = new Raycaster(new Vector3(0, y, 6), new Vector3(0, 0, -1));
      assert(ray.intersectObjects(hitMeshes, false).length, type + ' ' + quality + ' must remain hittable');
      const shield = hitMeshes.filter((m) => m.userData.part === 'shield');
      if (type === 'guardian') assert(shield.length >= 2);
      const armor = hitMeshes.find((m) => m.userData.part === 'armor');
      if (armor) armor.visible = false;
      for (let i = 0; i < 60; i++) {
        model.update(1 / 60, i / 60, {
          moving: true,
          telegraph: i < 30 ? 0.5 : 0,
          strike: i === 30,
          stagger: i === 43 ? 0.15 : 0,
          firing: i === 50,
          hacked: i > 50,
          shieldHP: 0,
        });
        root.updateMatrixWorld(true);
        root.traverse((o) => assert(o.matrixWorld.elements.every(Number.isFinite)));
        assert(shield.every((m) => !m.visible));
        if (armor) assert(!armor.visible);
      }
      model.reset();
      assert(hitMeshes.every((m) => m.visible));
      let released = 0;
      for (const r of resources) r.addEventListener('dispose', () => released++);
      model.dispose();
      model.dispose();
      assert.equal(released, resources.size, type);
      count++;
    }
  console.log(count + ' enemy/preset combinations: hit regions, poses, pool reset and disposal passed');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
