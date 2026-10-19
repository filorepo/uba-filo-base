// Isolated browser only; no writes or paid calls. Run with run_browser_smoke.cjs.
async page => {
  const checks = [], errors = [], mutations = [];
  const check = (ok, message) => { if (!ok) throw Error(message); checks.push(message); };
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/**', route => {
    if (!['GET', 'HEAD'].includes(route.request().method())) {
      mutations.push(route.request().url());
      return route.abort();
    }
    return route.continue();
  });
  try {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('http://127.0.0.1:8765/#/base/__orbe__');
    await page.reload();
    await page.locator('.orbe-ball.effect-ready canvas').waitFor();
    await page.locator('.orbe-wordmark.effect-ready').waitFor();
    check(await page.getByRole('heading', { name: 'Orbe', exact: true }).count() === 1, 'Accessible Orbe heading');
    check(await page.locator('#shortcuts button.active').textContent().then(t => t.includes('ORBE')), 'Orbe shortcut active');
    check(await page.locator('.iconoir-network').evaluate(e => getComputedStyle(e).maskImage !== 'none'), 'Shortcut has a local icon');
    check(await page.evaluate(() => {
      const ball = document.querySelector('.orbe-ball').getBoundingClientRect();
      const text = document.querySelector('.orbe-wordmark').getBoundingClientRect();
      return ball.y < text.y && getComputedStyle(document.querySelector('#viewport')).backgroundColor === 'rgb(6, 7, 12)';
    }), 'Sphere above title on dark background');
    // Retain the original GPU context to verify it is released on navigation.
    await page.evaluate(() => { window.orbeTestGL = document.querySelector('.orbe-ball canvas').getContext('webgl2'); });
    await page.getByRole('button', { name: 'HOME', exact: true }).click();
    await page.locator('.home').waitFor();
    check(await page.evaluate(() => window.orbeTestGL.isContextLost() && !document.querySelector('.is-orbe')), 'Leaving Orbe releases WebGL and dark viewport');
    await page.goBack();
    await page.locator('.orbe-ball.effect-ready canvas').waitFor();
    await page.goForward();
    await page.locator('.home').waitFor();
    await page.getByRole('button', { name: 'ORBE', exact: true }).click();
    await page.locator('.orbe-ball.effect-ready canvas').waitFor();
    check(await page.locator('.orbe-ball canvas').count() === 1, 'Back, forward and reopening mount one sphere');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('.orbe-ball canvas').waitFor({ state: 'detached' });
    check(await page.locator('.orbe-word').isVisible() && await page.locator('.orbe-ball-fallback').isVisible(), 'Live reduced motion uses static title and sphere');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.locator('.orbe-ball.effect-ready canvas').waitFor();
    check(await page.locator('.orbe-ball canvas').count() === 1, 'Restoring motion mounts a single new WebGL context');
    for (const theme of ['light', 'dark']) {
      await page.evaluate(t => { document.body.dataset.theme = t; }, theme);
      check(await page.locator('.orbe-page').evaluate(e => getComputedStyle(e).color === 'rgb(243, 241, 255)'), 'Readable title in ' + theme + ' theme');
    }
    await page.setViewportSize({ width: 390, height: 844 });
    check(await page.evaluate(() => {
      const viewport = document.querySelector('#viewport');
      const title = document.querySelector('.orbe-wordmark').getBoundingClientRect();
      return viewport.scrollWidth <= viewport.clientWidth && title.left >= 0 && title.right <= innerWidth;
    }), 'Mobile layout fits without horizontal overflow');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    await page.locator('.orbe-page').waitFor();
    check(await page.locator('.orbe-ball canvas').count() === 0 && await page.locator('.orbe-word').isVisible(), 'Direct loading respects reduced motion');
    await page.goto('http://127.0.0.1:8765/#/12001');
    await page.locator('.home').waitFor();
    check(await page.getByRole('button', { name: 'ORBE', exact: true }).count() === 0, 'Orbe appears only in Carrera');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      window.orbeTestRestoreCanvas = () => { HTMLCanvasElement.prototype.getContext = original; };
      HTMLCanvasElement.prototype.getContext = function(type, ...args) {
        return type === 'webgl2' ? null : original.call(this, type, ...args);
      };
    });
    await page.evaluate(() => { location.hash = '#/base/__orbe__'; });
    await page.locator('.orbe-wordmark.effect-ready').waitFor();
    check(await page.locator('.orbe-ball-fallback').isVisible() && await page.locator('.orbe-ball canvas').count() === 0, 'Without WebGL2 the static sphere remains visible');
    await page.evaluate(() => { window.orbeTestRestoreCanvas(); });
    check(errors.length === 0, 'No browser errors: ' + errors.join('; '));
    check(mutations.length === 0, 'No API writes or paid calls');
    return { checks };
  } catch (error) {
    return { checks, failure: error.message, errors, mutations };
  } finally {
    await page.unroute('**/api/**');
  }
}
