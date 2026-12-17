const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const loadModule = require('./load-module.cjs');

const ROOT = path.resolve(__dirname, '..');

function assertFirstPerson(sim, getCameraPose, label) {
  const pose = getCameraPose(sim);
  assert.equal(sim.cameraMode, 'first-person', `${label}: sim.cameraMode must remain first-person`);
  assert.equal(sim.weaponEquipped, true, `${label}: weapon must stay equipped`);
  assert.equal(pose.mode, 'first-person', `${label}: camera pose must remain first-person`);
  assert.equal(pose.weaponEquipped, true, `${label}: camera pose must keep weapon equipped`);
}

(async () => {
  const simMod = await loadModule(path.join(ROOT, 'js/chicken-house-ii/simulation.js'));
  const {
    CAMERA_MODE,
    MIN_HEIGHT,
    START_HEIGHT,
    MAX_HEIGHT,
    INVULN_DURATION,
    UNDER_FURNITURE_HEIGHT,
    ROOF_BREAK_HEIGHT,
    WALL_BREAK_HEIGHT,
    BOSS_HEIGHT,
    ARENA_HALF,
    metricsForHeight,
    createSimulation,
    resetSimulation,
    stepSimulation,
    movePlayer3D,
    damagePlayer,
    killEnemy,
    firePlayerShot,
    setPlayerHeight,
    isCylinderBlocked,
    isEyeObstructed,
    hasLineOfSight3D,
    getCameraPose,
    getMissionSummary,
  } = simMod;

  // 0. Perspective invariant & absence of third-person / top-down / boarding modes
  assert.equal(CAMERA_MODE, 'first-person');
  assert.equal(simMod.setCameraMode, undefined, 'No camera mode switcher API should exist');
  assert.equal(simMod.boardVehicle, undefined, 'No vehicle boarding API should exist');

  // 1. Metrics scaling: eye height, radius, move speed, and firepower scale monotonically with real height
  const mMin = metricsForHeight(MIN_HEIGHT);
  const mStart = metricsForHeight(START_HEIGHT);
  const mBreak = metricsForHeight(4.0);
  const mMax = metricsForHeight(MAX_HEIGHT);
  assert.equal(mMin.height, MIN_HEIGHT);
  assert.equal(mMax.height, MAX_HEIGHT);
  assert.ok(mMin.eyeHeight < mStart.eyeHeight && mStart.eyeHeight < mBreak.eyeHeight && mBreak.eyeHeight < mMax.eyeHeight, 'eyeHeight scales with height');
  assert.ok(mMin.radius < mStart.radius && mStart.radius < mBreak.radius && mBreak.radius < mMax.radius, 'radius scales with height');
  assert.ok(mMin.moveSpeed < mStart.moveSpeed && mStart.moveSpeed < mBreak.moveSpeed && mBreak.moveSpeed < mMax.moveSpeed, 'moveSpeed scales with height');
  assert.ok(mMin.shotDamage > 0, 'Mini player can still deal damage to fight back');
  assert.ok(mMin.shotDamage < mStart.shotDamage && mStart.shotDamage < mBreak.shotDamage && mBreak.shotDamage < mMax.shotDamage, 'firepower scales monotonically');
  assert.ok(mMax.chargedDamage > mMax.shotDamage * 2, 'charged shot scales further above standard shot');

  // 2. Kill growth, hit shrink, consecutive-hit invulnerability, and strict min/max height clamps
  const sim = createSimulation({ seed: 2026 });
  assertFirstPerson(sim, getCameraPose, 'initial');
  assert.equal(sim.player.height, START_HEIGHT);

  const firstDrone = sim.enemies.find((e) => e.id === 'in-drone-1');
  const hBeforeKill = sim.player.height;
  const dmgBeforeKill = sim.player.shotDamage;
  const killRes = killEnemy(sim, firstDrone);
  assert.ok(killRes.height > hBeforeKill, 'killing enemy grows player height');
  assert.ok(sim.player.shotDamage > dmgBeforeKill, 'killing enemy increases firepower');
  assert.equal(sim.player.kills, 1);
  assertFirstPerson(sim, getCameraPose, 'after-kill');

  // Hit shrinks player & triggers invulnerability window protecting against consecutive hits
  const hBeforeHit = sim.player.height;
  const dmgBeforeHit = sim.player.shotDamage;
  const hpBeforeHit = sim.player.hp;
  const hit1 = damagePlayer(sim, 15, 0.55, 'TEST BOT');
  assert.equal(hit1.applied, true);
  assert.ok(sim.player.height < hBeforeHit, 'taking damage shrinks player');
  assert.ok(sim.player.shotDamage < dmgBeforeHit, 'taking damage weakens firepower');
  assert.equal(sim.player.hp, hpBeforeHit - 15);
  assert.ok(sim.player.invulnTimer > 0, 'invulnerability timer activates on hit');

  // Immediate consecutive hit must be blocked
  const hAfterHit1 = sim.player.height;
  const hpAfterHit1 = sim.player.hp;
  const hitBlocked = damagePlayer(sim, 25, 0.9, 'RAPID BURST');
  assert.equal(hitBlocked.applied, false);
  assert.equal(hitBlocked.reason, 'invulnerable');
  assert.equal(sim.player.height, hAfterHit1, 'consecutive hit does not double-shrink');
  assert.equal(sim.player.hp, hpAfterHit1, 'consecutive hit does not double-damage');

  // After invulnerability expires, hit applies again; repeated hits clamp cleanly at MIN_HEIGHT
  sim.player.hp = 1000;
  for (let i = 0; i < 12; i++) {
    sim.player.invulnTimer = 0;
    damagePlayer(sim, 5, 0.8, 'SHRINKER');
  }
  assert.equal(sim.player.height, MIN_HEIGHT, 'height clamps at MIN_HEIGHT');
  assert.ok(sim.player.shotDamage >= mMin.shotDamage, 'firepower stays above minimum floor');

  // Repeated huge growth clamps cleanly at MAX_HEIGHT
  setPlayerHeight(sim, MAX_HEIGHT + 50, 'overflow-test');
  assert.equal(sim.player.height, MAX_HEIGHT, 'height clamps at MAX_HEIGHT');
  assert.equal(isEyeObstructed(sim), false, 'eye never obstructed at max height');

  // 3. Under-furniture passage, cover, shooting back from under furniture, and growth anti-embed/anti-occlusion
  const furnSim = createSimulation({ seed: 2026 });
  const tableTop = furnSim.colliders.find((c) => c.id === 'table-nw-top');
  assert.ok(tableTop && tableTop.minY === UNDER_FURNITURE_HEIGHT, 'diner table has elevated tabletop');
  const tableCenterX = (tableTop.minX + tableTop.maxX) * 0.5;
  const tableCenterZ = (tableTop.minZ + tableTop.maxZ) * 0.5;

  // At standard height (1.4m), player is blocked by the tabletop
  assert.equal(
    isCylinderBlocked(tableCenterX, tableCenterZ, 0, furnSim.player.height, furnSim.player.radius, furnSim.colliders),
    true,
    'standard height player cannot stand under 0.82m tabletop',
  );

  // Shrink player below 0.82m via hits and walk underneath the table
  damagePlayer(furnSim, 10, 0.5, 'GUARD');
  furnSim.player.invulnTimer = 0;
  damagePlayer(furnSim, 10, 0.5, 'GUARD');
  assert.ok(furnSim.player.height < UNDER_FURNITURE_HEIGHT, 'player shrunk below furniture clearance');

  // Move from table edge smoothly under the center of the table
  furnSim.player.x = tableCenterX;
  furnSim.player.z = tableTop.maxZ + 0.5;
  movePlayer3D(furnSim, 0, tableCenterZ - furnSim.player.z);
  assert.ok(Math.abs(furnSim.player.z - tableCenterZ) < 0.15, 'mini player passes underneath table');
  assert.equal(furnSim.player.underFurniture, true, 'underFurniture flag activates under table');
  assert.equal(isEyeObstructed(furnSim), false, 'eye is unobstructed under table');
  assertFirstPerson(furnSim, getCameraPose, 'under-furniture');

  // Tabletop blocks overhead enemy fire while mini player can still shoot out horizontally underneath
  const overheadMuzzle = { x: tableCenterX, y: 2.8, z: tableCenterZ + 0.6 };
  const underPlayerCenter = { x: furnSim.player.x, y: furnSim.player.height * 0.5, z: furnSim.player.z };
  assert.equal(
    hasLineOfSight3D(overheadMuzzle, underPlayerCenter, furnSim.colliders),
    false,
    'tabletop shields mini player from overhead fire',
  );

  // Mini player under the table can shoot back and kill an enemy standing outside the table
  const targetEnemy = furnSim.enemies.find((e) => e.id === 'in-guard-1');
  targetEnemy.x = tableCenterX;
  targetEnemy.z = tableTop.maxZ + 2.5;
  targetEnemy.hp = 10;
  const eyeOrigin = { x: furnSim.player.x, y: furnSim.player.eyeHeight, z: furnSim.player.z };
  const enemyLowPoint = { x: targetEnemy.x, y: 0.45, z: targetEnemy.z };
  assert.equal(hasLineOfSight3D(eyeOrigin, enemyLowPoint, furnSim.colliders), true, 'line of sight clear from under table to enemy outside');

  const aimVec = {
    x: enemyLowPoint.x - eyeOrigin.x,
    y: enemyLowPoint.y - eyeOrigin.y,
    z: enemyLowPoint.z - eyeOrigin.z,
  };
  const shotFromCover = firePlayerShot(furnSim, { dir: aimVec });
  assert.equal(shotFromCover.fired, true);
  assert.equal(shotFromCover.enemyId, targetEnemy.id, 'mini player hits enemy from under furniture');
  assert.equal(shotFromCover.killed, true, 'mini player kills enemy from under furniture');
  // Growing while under the table auto-shatters the tabletop so the player never embeds or loses sight!
  assert.equal(tableTop.intact, false, 'tabletop shatters cleanly on growth underneath it');
  assert.equal(isCylinderBlocked(furnSim.player.x, furnSim.player.z, 0, furnSim.player.height, furnSim.player.radius, furnSim.colliders), false, 'no embedding after growth under furniture');
  assert.equal(isEyeObstructed(furnSim), false, 'no eye occlusion after growth under furniture');

  // 4. Indoor growth -> roof & wall shattering -> breaching outdoors -> growth next to boundary anti-embed
  const breachSim = createSimulation({ seed: 2026 });
  // Kill indoor enemies to grow past roof/wall break height
  for (const e of breachSim.enemies.filter((x) => !x.outdoor)) {
    killEnemy(breachSim, e);
  }
  assert.ok(breachSim.player.height >= ROOF_BREAK_HEIGHT && breachSim.player.height >= WALL_BREAK_HEIGHT, 'indoor kills grow player past wall/roof break threshold');
  assert.ok(breachSim.roofBroken > 0, 'growing inside diner shatters overhead roof panels');
  assert.equal(isEyeObstructed(breachSim), false, 'eye unobstructed after roof shatter');

  // Charge northward straight through the north glass wall into the outdoor plaza
  movePlayer3D(breachSim, 0, -24);
  assert.ok(breachSim.wallsBroken > 0, 'charging through north diner wall shatters wall panels');
  assert.equal(breachSim.player.breachedOutdoors, true, 'player successfully breaches outdoors');
  assert.ok(breachSim.player.z < -12, 'player is now outside in the plaza');
  assertFirstPerson(breachSim, getCameraPose, 'outdoors-breach');

  // Non-destructible perimeter boundary growth anti-embed test
  breachSim.player.x = ARENA_HALF - breachSim.player.radius - 0.12;
  breachSim.player.z = -30;
  setPlayerHeight(breachSim, MAX_HEIGHT, 'boundary-growth-test');
  assert.equal(
    isCylinderBlocked(breachSim.player.x, breachSim.player.z, 0, breachSim.player.height, breachSim.player.radius, breachSim.colliders),
    false,
    'growth next to non-destructible perimeter pushes player safely inward without embedding',
  );
  assert.equal(isEyeObstructed(breachSim), false, 'eye unobstructed after boundary growth push-out');

  // 5. Outdoor Giant Boss fight: eye-level growth, boss attacks, boss kill -> Victory
  const bossSim = createSimulation({ seed: 2026 });
  for (const e of bossSim.enemies.filter((x) => !x.isBoss)) {
    killEnemy(bossSim, e);
  }
  const boss = bossSim.enemies.find((e) => e.isBoss);
  assert.ok(boss && boss.alive, 'giant outdoor boss exists and is alive');
  assert.equal(boss.height, BOSS_HEIGHT);
  assert.ok(
    Math.abs(bossSim.player.height - boss.height) <= 2.2,
    `player grows to eye-level band of giant boss (player=${bossSim.player.height.toFixed(2)}m, boss=${boss.height}m)`,
  );
  assert.ok(
    Math.abs(bossSim.player.eyeHeight - boss.eyeHeight) <= 2.2,
    'player eye height matches giant boss eye height for eye-to-eye shootout',
  );

  // Move outdoors in front of boss, verify boss fires projectiles, and shoot boss to death
  movePlayer3D(bossSim, 0, -32);
  boss.fireCooldown = 0;
  stepSimulation(bossSim, 0.05, {});
  assert.ok(bossSim.projectiles.some((p) => p.isBoss), 'boss fires plasma barrage at player');
  assertFirstPerson(bossSim, getCameraPose, 'boss-fight');

  const bossStartHp = boss.hp;
  let shots = 0;
  while (boss.alive && shots < 30) {
    bossSim.player.fireTimer = 0;
    const pose = getCameraPose(bossSim);
    const dir = {
      x: boss.x - pose.x,
      y: boss.height * 0.8 - pose.y,
      z: boss.z - pose.z,
    };
    const res = firePlayerShot(bossSim, { charged: shots % 2 === 0, dir });
    assert.equal(res.fired, true);
    assert.equal(res.enemyId, boss.id, 'giant-scale shot hits boss');
    shots++;
  }
  assert.ok(shots > 1 && shots < 20, `boss takes an engaging number of shots to defeat (${shots})`);
  assert.ok(boss.hp < bossStartHp && !boss.alive, 'boss defeated by gunfire');
  assert.equal(bossSim.status, 'victory', 'defeating boss transitions to victory');
  assert.equal(getMissionSummary(bossSim).phase, 'VICTORY');
  assertFirstPerson(bossSim, getCameraPose, 'victory');

  // 6. Defeat state & instant full retry (resetSimulation)
  const defeatSim = createSimulation({ seed: 2026 });
  for (let i = 0; i < 10 && defeatSim.status === 'playing'; i++) {
    defeatSim.player.invulnTimer = 0;
    damagePlayer(defeatSim, 25, 0.4, 'ENEMY FIRE');
  }
  assert.equal(defeatSim.status, 'defeat', 'HP reaching 0 transitions to defeat');
  assert.equal(getMissionSummary(defeatSim).phase, 'DEFEAT');
  assertFirstPerson(defeatSim, getCameraPose, 'defeat');

  // Instant retry resets everything cleanly (from victory too)
  resetSimulation(bossSim, 2026);
  assert.equal(bossSim.status, 'playing', 'retry restores playing state');
  assert.equal(bossSim.player.height, START_HEIGHT, 'retry restores starting height');
  assert.equal(bossSim.player.hp, 100, 'retry restores full HP');
  assert.equal(bossSim.player.kills, 0, 'retry resets kills');
  assert.equal(bossSim.brokenCount, 0, 'retry restores intact furniture, walls and roof');
  assert.equal(bossSim.colliders.every((c) => c.intact), true, 'all colliders intact after retry');
  assert.equal(bossSim.enemies.every((e) => e.alive), true, 'all enemies including boss restored after retry');
  assert.equal(bossSim.player.breachedOutdoors, false, 'retry returns player indoors');
  assertFirstPerson(bossSim, getCameraPose, 'after-retry');

  // 7. Entry HTML, CSS, dedicated modules & original-game isolation checks
  const htmlPath = path.join(ROOT, 'chicken-house-ii.html');
  const cssPath = path.join(ROOT, 'css/chicken-house-ii.css');
  const arenaPath = path.join(ROOT, 'js/chicken-house-ii/arena.js');
  const gamePath = path.join(ROOT, 'js/chicken-house-ii/game.js');
  const runtimePath = path.join(ROOT, 'js/chicken-house-ii/runtime.js');

  for (const file of [htmlPath, cssPath, arenaPath, gamePath, runtimePath]) {
    assert.ok(fs.existsSync(file), `required file exists: ${path.relative(ROOT, file)}`);
  }

  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('css/chicken-house-ii.css'), 'entry HTML loads dedicated CSS');
  assert.ok(html.includes('js/chicken-house-ii/runtime.js'), 'entry HTML loads dedicated runtime module');
  assert.ok(html.includes('data-hud="height"'), 'HUD includes height readout');
  assert.ok(html.includes('data-hud="power"'), 'HUD includes firepower readout');
  assert.ok(html.includes('data-action="retry"'), 'UI includes instant retry button');
  assert.ok(!html.includes('chicken-protocol-'), 'HTML does not touch original save keys');

  const runtimeSrc = fs.readFileSync(runtimePath, 'utf8');
  assert.ok(!runtimeSrc.includes('chicken-protocol-'), 'runtime does not read or write original localStorage keys');
  const gameSrc = fs.readFileSync(gamePath, 'utf8');
  assert.ok(gameSrc.includes('../fps/armory.js'), 'reuses existing armory weapon models');
  assert.ok(gameSrc.includes('../fps/combat-robots.js'), 'reuses existing combat robot rigs');
  assert.ok(gameSrc.includes('../fps/effects.js'), 'reuses existing combat VFX');

  // Verify every relative ES module import resolves AND the entire Three.js/FPS module graph parses & exports cleanly
  for (const modFile of [arenaPath, gamePath, runtimePath, path.join(ROOT, 'js/chicken-house-ii/simulation.js')]) {
    const src = fs.readFileSync(modFile, 'utf8');
    const matches = [...src.matchAll(/from\s+['"](\.\.?\/[^'"]+)['"]/g)];
    for (const m of matches) {
      const resolved = path.resolve(path.dirname(modFile), m[1]);
      assert.ok(fs.existsSync(resolved), `import ${m[1]} in ${path.basename(modFile)} must exist`);
    }
  }

  const arenaMod = await loadModule(arenaPath);
  const gameMod = await loadModule(gamePath);
  const runtimeMod = await loadModule(runtimePath);
  assert.equal(typeof arenaMod.createArenaScene, 'function', 'arena.js exports createArenaScene');
  assert.equal(typeof gameMod.createChickenHouseIIGame, 'function', 'game.js exports createChickenHouseIIGame');
  assert.equal(typeof runtimeMod.mountChickenHouseII, 'function', 'runtime.js exports mountChickenHouseII');

  // Comeback reinforcement anti-softlock check: shrinking outdoors spawns drop drones to re-grow
  const comebackSim = createSimulation({ seed: 2026 });
  for (const e of comebackSim.enemies.filter((x) => !x.isBoss)) killEnemy(comebackSim, e);
  movePlayer3D(comebackSim, 0, -24);
  setPlayerHeight(comebackSim, 1.5, 'shrink-comeback');
  comebackSim.reinforcementTimer = 0.01;
  stepSimulation(comebackSim, 0.05, {});
  assert.ok(
    comebackSim.enemies.some((e) => e.id.startsWith('reinforce-drone-') && e.alive),
    'comeback drone spawns outdoors so a shrunken player can regrow against the boss',
  );

  console.log(
    'Chicken House II tests passed: kill growth, hit shrink, invulnerability, height clamps, firepower scaling, furniture under-pass & counterfire, roof/wall breach, anti-embed/occlusion, giant boss eye-level battle, comeback drones, victory/defeat/retry, strict first-person view, module graph, and original isolation.',
  );
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
