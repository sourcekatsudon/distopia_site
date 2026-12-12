// Mobile Chromium with touch and isMobile enabled.
const assert = require('node:assert/strict');
async function run(page, { base = 'http://127.0.0.1:8765', captureDir = '' } = {}) {
  const errors = [];
  page.on('pageerror', (x) => errors.push(x.message));
  await page.addInitScript(() => {
    window.CHICKEN_DEVELOPMENT = true;
    localStorage.setItem('chicken-protocol-auto', 'off');
  });
  await page.goto(base + '/?protocol=quick&fpsdebug=1');
  await page.waitForFunction(() => window.CHICKEN_FPS?.newRun);
  await page.evaluate(async () => {
    const a = CHICKEN_FPS;
    a.newRun(731);
    await a.resume();
    a.advance(0.05);
  });
  const tap = async (key) => {
    await page.locator('[data-action="Key' + key + '"]').tap();
    return page.evaluate(() => {
      const a = CHICKEN_FPS;
      a.simulate(0.05);
      return a.stats().mission;
    });
  };
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [667, 375],
    [360, 740],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(250);
    const blocked = await page.evaluate(() =>
      [...document.querySelectorAll('.gp-tools button,.gp-touch button,.gp-stick')]
        .filter((b) => {
          const r = b.getBoundingClientRect(),
            el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return !b.contains(el) || r.x < 0 || r.y < 0 || r.right > innerWidth || r.bottom > innerHeight;
        })
        .map((e) => e.outerHTML.slice(0, 85)),
    );
    assert.deepEqual(blocked, [], width + 'px touch controls');
    if (captureDir) await page.screenshot({ path: captureDir + '/touch-' + width + '.png' });
  }
  assert((await tap('G')).gear.bomb);
  assert(!(await tap('G')).gear.bomb);
  assert((await tap('T')).gear.sentry.life > 0);
  assert((await tap('C')).gear.cloak > 0);
  await page.evaluate(async () => {
    const a = CHICKEN_FPS;
    a.hurt(1000);
    if (a.stats().mode !== 'dead') throw Error('expected death');
    a.retry();
    await a.resume();
    a.advance(0.05);
  });
  const m = await page.evaluate(() => CHICKEN_FPS.stats().mission);
  assert(!m.gear.sentry && !m.gear.bomb && !m.gear.cloak);
  assert.equal(m.sentries, 0);
  assert.equal(m.bombs, 1);
  assert.equal(m.cloak, 0);
  assert.deepEqual(errors, []);
  return '4 mobile layouts, tap, trigger, deploy, cloak, death and retry passed';
}
module.exports = { run };
