// Use a fresh Playwright page against the local server. Only the debug clock and
// deterministic starting pose are controlled; shots run through the live game.
async function run(page, { base = 'http://127.0.0.1:8765' } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + '/?protocol=quick&fpsdebug=1');
  await page.waitForFunction(() => window.CHICKEN_FPS?.newRun);
  const result = await page.evaluate(async () => {
    const a = window.CHICKEN_FPS;
    const id = 'env-0-wall-lobby',
      checks = [];
    const cover = () => a.cover().find((o) => o.id === id);
    const { hasSight } = await import('/js/fps/simulation.js');
    const clear = (x = 3.1) => hasSight({ x, y: 1.59, z: 4 }, { x, y: 1.59, z: 1 }, a.world().colliders);
    const check = (truth, msg) => {
      if (!truth) throw Error(msg + ' ' + JSON.stringify(cover()));
      checks.push(msg);
    };
    const tap = (code) => {
      document.dispatchEvent(new KeyboardEvent('keydown', { code }));
      document.dispatchEvent(new KeyboardEvent('keyup', { code }));
      a.simulate(0.05);
    };
    async function start(retry = false) {
      if (retry) {
        a.hurt(999);
        a.retry();
      } else a.newRun(731);
      await a.resume();
      a.teleport(3.1, 5.85);
      a.simulate(0.35);
    }
    await start();
    const before = a.world().streaming.navVersion;
    check(!clear(), 'initial occlusion');
    a.aimAt(3.1, 1.59, 2.46);
    a.fire(0);
    a.advance(0.1);
    check(clear() && !clear(2.2) && cover().hp === 200, 'local aperture');
    check(a.world().streaming.navVersion > before, 'partial navigation refresh');
    check(a.stats().breach.fragments > 0, 'fragments created');
    a.simulate(0.4);
    a.aimAt(3.1, 1.59, 2.46);
    a.fire(0);
    a.simulate(0.4);
    check(cover().hp === 200, 'same ray crosses aperture');
    a.teleport(0, -100);
    a.teleport(3.1, 5.85);
    check(clear() && a.stats().breach.fragments === 0, 'streamed state without stale particles');
    await start(true);
    check(clear() && cover().hp === 200, 'checkpoint preserves breach');
    for (const x of [1.94, 2.4, 2.86, 3.32, 3.78, 4.24]) {
      a.aimAt(x, 0.67, 2.46);
      a.fire(0);
      a.simulate(0.05);
      if (x !== 4.24) a.simulate(0.4);
    }
    a.render();
    check(a.stats().breach.falling >= 1 && cover().hp > 0, 'unsupported island falls early');
    a.simulate(2.6);
    const s = a.stats().breach;
    check(
      !s.falling && s.resting > 0 && s.fragments <= (a.stats().assetQuality === 'low' ? 54 : 168),
      'bounded debris comes to rest',
    );
    a.simulate(9.5);
    check(!a.stats().breach.fragments, 'debris expires');
    await start();
    check(!clear() && cover().hp === cover().max, 'reset restores wall');
    a.teleport(3.1, 4.9);
    a.aimAt(3.1, 1.7, 1);
    tap('KeyG');
    tap('KeyG');
    check(
      !cover().collider.enabled && a.stats().progress.stats.coverPlayer >= 1,
      'nearby in-game tool clears divider',
    );
    check(a.moveTo(3.1, 1.5).z < 2, 'open path');
    await start();
    a.seed(731);
    a.spawn('turret', 3.1, -0.9, 'breach-sight');
    for (let n = 0; n < 120 && cover().hp === cover().max; n++) a.simulate(0.05);
    check(
      cover().hp < cover().max && cover().collider.parts.length > 1 && a.stats().player.shield === 75,
      'first hostile impact opens a hole and is stopped',
    );
    for (let n = 0; n < 240 && a.stats().player.shield === 75; n++) a.simulate(0.05);
    check(cover().hp > 0 && a.stats().player.shield < 75, 'subsequent hostile fire crosses the hole');
    a.render();
    return { checks, quality: a.stats().quality };
  });
  if (errors.length) throw new Error(errors.join(','));
  return result;
}
module.exports = { run };
