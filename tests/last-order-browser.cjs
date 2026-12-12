// Run on an empty Playwright page. No teleport, damage overrides, level grants
// or forced boarding. Drive real input with a fixed-step clock and assisted aim.
async function run(page, { base = 'http://127.0.0.1:8765', seed = 731 } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.CHICKEN_DEVELOPMENT = true;
    localStorage.setItem('chicken-protocol-auto', 'off');
  });
  await page.goto(base + '/?protocol=quick&fpsdebug=1');
  await page.waitForFunction(() => window.CHICKEN_FPS?.newRun);
  await page.locator('.gp-mute').check();
  const result = await page.evaluate(async (seed) => {
    const a = CHICKEN_FPS,
      { hasSight } = await import('/js/fps/simulation.js'),
      { createCampaignLayout } = await import('/js/fps/campaign-layout.js'),
      { floorPlan, distance } = await import('/js/fps/last-order.js');
    const map = createCampaignLayout(seed),
      keys = new Set(),
      visits = [];
    function key(code, on) {
      if (on === keys.has(code)) return;
      if (on) keys.add(code);
      else keys.delete(code);
      document.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code }));
    }
    const tap = (code) => {
      key(code, true);
      key(code, false);
    };
    a.newRun(seed);
    a.seed(seed);
    await a.resume();
    const canvas = document.querySelector('.gp-stage canvas');
    function trigger(on) {
      (on ? canvas : document).dispatchEvent(
        new MouseEvent(on ? 'mousedown' : 'mouseup', { button: 0, bubbles: true }),
      );
    }
    let floor = -1,
      plan,
      start = 0,
      started = false,
      stuck = 0,
      prev,
      age = 0;
    for (let n = 0; n < 4400; n++) {
      const s = a.stats(),
        p = s.player,
        m = s.mission,
        f = m.floor;
      if (s.mode === 'flight') break;
      if (s.mode === 'dead' || stuck > 50 || age > 80)
        throw Error(JSON.stringify({ mode: s.mode, p, f, m, visits, es: a.enemies().slice(0, 4) }));
      if (m.lift) {
        keys.clear();
        trigger(false);
        a.simulate(1.85);
        continue;
      }
      if (floor !== f) {
        floor = f;
        plan = floorPlan(map, f);
        start = plan.start;
        started = false;
        age = 0;
        visits.push([f, +s.progress.elapsed.toFixed(1), s.progress.level, s.progress.kills]);
        console.log('Floor ' + visits.at(-1));
      }
      age += 0.1;
      const depth = start - p.z,
        boxes = a.world().colliders;
      const es = a
          .enemies()
          .filter((e) => e.arrival <= 0 && hasSight(p, e, boxes))
          .sort((a, b) => distance(a, p) - distance(b, p)),
        e = es[0];
      const task = f === 3 && m.step === 1 && !m.evidence ? m.evidencePoint : m.goal;
      let goal = plan.at(Math.min(start - task.z, depth + 2.1)),
        wait = false;
      if (plan.spec.room && f === 3) {
        if (!m.step) goal = depth < 12 ? plan.at(13) : plan.at(13, -4);
        else if (!m.evidence)
          goal = p.x < -1 && depth < 23 ? plan.at(13) : depth < 28 ? plan.at(29) : plan.at(29, -5);
        else if (m.step === 1) goal = plan.at(29, 4);
        else goal = p.x > 1.2 ? plan.at(29) : plan.at(43);
      }
      if (distance(task, p) < 2.75 && hasSight(p, task, boxes)) tap('KeyE');
      if (m.hold > 0 || (f === 4 && !m.step && depth > 10)) wait = true;
      if (f === 2 && m.hold > 0 && !started) {
        tap('KeyT');
        tap('KeyC');
        started = true;
      }
      if (f === 4 && !started && depth > 9) {
        tap('KeyT');
        started = true;
      }
      if (e && distance(e, p) < 2.35) tap('KeyF');
      if (e && f !== 4 && age < 12 && depth > 12 && depth < 38) wait = true;
      if (e && p.shield < 25 && m.emp) tap('KeyQ');
      const tx = e?.x ?? goal.x,
        tz = e?.z ?? goal.z;
      const ty =
        { director: 2.65, guard: 1.79, hound: 1.13, spitter: 1.46, drone: 1.65, heavy: 3.1, turret: 1.49 }[
          e?.type
        ] ?? 2.1;
      a.aimAt(tx, ty, tz);
      trigger(!!e);
      const yaw = Math.atan2(-(tx - p.x), -(tz - p.z)),
        vx = goal.x - p.x,
        vz = goal.z - p.z,
        l = Math.hypot(vx, vz) || 1,
        fw = (-Math.sin(yaw) * vx - Math.cos(yaw) * vz) / l,
        side = (Math.cos(yaw) * vx - Math.sin(yaw) * vz) / l;
      key('KeyW', !wait && fw > 0.36);
      key('KeyS', !wait && fw < -0.36);
      key('KeyD', !wait && side > 0.36);
      key('KeyA', !wait && side < -0.36);
      stuck = !wait && prev && distance(prev, p) < 0.01 ? stuck + 1 : 0;
      prev = p;
      a.simulate(0.1);
    }
    trigger(false);
    if (a.stats().mode !== 'flight') throw Error('Boarding failed');
    for (let n = 0; n < 700 && a.stats().mode === 'flight'; n++) {
      const t = n * 0.05;
      a.flightInput({ x: 0.7 * Math.sin(t * 1.25), y: 0.75 * Math.cos(t * 1.45), fire: true });
      a.simulate(0.05);
    }
    const s = a.stats();
    if (s.mode !== 'won' || visits.length !== 7 || !s.mission.evidence) throw Error('Incomplete ' + s.mode);
    return {
      visits,
      kills: s.progress.kills,
      seconds: s.progress.elapsed,
      deaths: s.progress.deaths,
      modules: s.progress.modules,
    };
  }, seed);
  await page.waitForFunction(
    () =>
      !window.CHICKEN_FPS && document.querySelector('#last-order') && !document.querySelector('.gp-stage'),
    null,
    { timeout: 30000 },
  );
  if (errors.length) throw Error(errors.join(','));
  return result;
}
module.exports = { run };
