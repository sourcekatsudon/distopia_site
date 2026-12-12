// The lab supplies enemies only. Inputs reach the same controller as live play.
async function run(page, { base = 'http://127.0.0.1:8765' } = {}) {
  await page.addInitScript(() => {
    window.CHICKEN_DEVELOPMENT = true;
    localStorage.setItem('chicken-protocol-auto', 'off');
  });
  await page.goto(base + '/?protocol=quick&fpsdebug=1');
  await page.waitForFunction(() => window.CHICKEN_FPS?.newRun);
  return page.evaluate(async () => {
    const a = CHICKEN_FPS,
      checks = [];
    const check = (condition, what) => {
      if (!condition) throw Error(what + ' ' + JSON.stringify(a.enemies()));
      checks.push(what);
    };
    const tap = (code) => {
      for (const type of ['keydown', 'keyup']) document.dispatchEvent(new KeyboardEvent(type, { code }));
      a.simulate(0.05);
    };
    const reset = async () => {
      a.newRun(731);
      await a.resume();
      a.simulate(0.05);
    };
    await reset();
    a.spawn('guard', 0, 6, 'close');
    tap('KeyF');
    check(a.enemies()[0].hp === 49 && a.enemies()[0].state === 'STAGGER', 'melee hits and interrupts');
    tap('KeyF');
    check(a.enemies()[0].hp === 49, 'cooldown prevents a second strike');
    tap('KeyG');
    check(a.stats().mission.bombs === 1, 'bomb consumes a charge');
    tap('KeyG');
    check(!a.enemies().length && a.stats().progress.kills === 1, 'remote trigger kills once');
    await reset();
    a.spawn('guard', 0, 6.2, 'close');
    a.simulate(2.1);
    check(a.stats().player.shield < 75 && a.stats().player.z > 8, 'guard melee damages and pushes');
    await reset();
    a.spawn('guard', 0, 1, 'target');
    tap('KeyT');
    a.simulate(2);
    check(a.stats().progress.kills === 1, 'sentry acquires and damages');
    a.simulate(17);
    check(!a.stats().mission.gear.sentry, 'sentry expires');
    await reset();
    a.spawn('soldier', 0, 2, 'bot');
    a.spawn('guard', 1, 0, 'human');
    tap('KeyQ');
    check(
      a.enemies()[0].state === 'STAGGER' && a.enemies()[1].state !== 'STAGGER',
      'EMP affects machines only',
    );
    a.aimAt(0, 1.6, 2);
    tap('KeyH');
    check(a.enemies()[0].hacked > 7, 'hack takes over a machine');
    a.simulate(2);
    check(a.enemies().length === 1, 'converted unit attacks enemies');
    a.simulate(6.2);
    check(!a.enemies()[0].hacked, 'hack ends');
    await reset();
    a.teleport(0, -67.8);
    tap('KeyE');
    check(!a.stats().mission.lift, 'incomplete mission blocks lift');
    const target = a.stats().mission.goal;
    a.teleport(target.x, target.z + 1);
    tap('KeyE');
    a.hurt(999);
    a.retry();
    await a.resume();
    check(a.stats().mission.step === 1, 'checked ticket survives retry');
    return checks;
  });
}
module.exports = { run };
