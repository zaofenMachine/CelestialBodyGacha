import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { preview } from 'vite';
import { launchChromium } from './chromium.mjs';

const earthCode = '30000-00000-00004-00000-0084K';
const pagesBase = '/CelestialBodyGacha/';

async function checkCovers(locator, assetRoot) {
  await locator.first().waitFor({ state: 'attached' });
  const covers = await locator.evaluateAll(images => Promise.all(images.map(async img => {
    await img.decode();
    return { src: img.currentSrc, width: img.naturalWidth };
  })));
  for (const cover of covers) assert.ok(cover.width > 0 && cover.src.startsWith(assetRoot), cover.src);
  return covers.length;
}

async function checkMount(browser, base, { embedded = false, blockWorkers = false, policy } = {}) {
  const server = await preview({
    configFile: false, base, appType: 'mpa', build: { outDir: 'dist-web' },
    preview: { host: '127.0.0.1', port: 0 },
  });
  const port = server.httpServer.address().port;
  const origin = `http://127.0.0.1:${port}`;
  const gameUrl = `${origin}${base}?code=${earthCode}`;
  const failures = [];
  const textures = new Set();
  // The HTTP server also sees requests made by dedicated workers and the browser itself.
  server.httpServer.prependListener('request', (req, res) => {
    const { pathname } = new URL(req.url, origin);
    res.on('finish', () => {
      if (res.statusCode >= 400) failures.push(`HTTP ${res.statusCode} ${pathname}`);
      if (res.statusCode === 200 && res.getHeader('Content-Type')?.startsWith('image/webp')) textures.add(pathname);
    });
  });

  let page, parent;
  try {
    page = await browser.newPage({ locale: 'en-US' });
    page.setDefaultTimeout(90_000);
    page.on('pageerror', error => failures.push(error.message));
    page.on('console', message => { if (message.type() === 'error') failures.push(message.text()); });
    page.on('requestfailed', req => failures.push(`${req.url()} ${req.failure()?.errorText}`));
    await page.addInitScript(() => {
      window.renderProbe = { attempts: 0, complete: false };
      window.Worker = class extends Worker {
        constructor(...args) {
          window.renderProbe.attempts++;
          super(...args);
          this.addEventListener('message', ({ data }) => {
            if (data.complete && data.bitmap) window.renderProbe.complete = true;
          });
        }
      };
    });
    if (policy) {
      await page.route(gameUrl, async route => {
        const response = await route.fetch();
        const policies = ["img-src 'self' data:", policy];
        const metas = policies.map(policy => `<meta http-equiv="Content-Security-Policy" content="${policy}">`);
        await route.fulfill({ response, body: (await response.text()).replace('<head>', '<head>' + metas.join('')) });
      });
    }
    if (embedded) {
      // Serve the parent on a second port for a real cross-origin loopback navigation.
      parent = createServer((_req, res) => {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`<!doctype html><link rel="icon" href="data:,"><iframe name="game" width="960" height="640" src="${gameUrl}"></iframe>`);
      });
      await new Promise(resolve => parent.listen(0, '127.0.0.1', resolve));
      await page.goto(`http://127.0.0.1:${parent.address().port}/`);
    } else {
      await page.goto(gameUrl);
    }
    const game = embedded ? page.frame({ name: 'game' }) : page.mainFrame();
    assert.ok(game);
    const dossier = game.getByRole('dialog', { name: '3D Dossier' });
    await dossier.getByRole('heading', { name: 'Earth', exact: true }).waitFor();
    await game.locator('html[lang="en"]').waitFor({ state: 'attached' });
    const reward = game.getByRole('button', { name: 'Continue Survey', exact: true });
    if (await reward.isVisible()) await reward.click();
    const assetRoot = origin + base + 'assets/';
    assert.ok(await checkCovers(game.locator('main img'), assetRoot) > 0);
    if (blockWorkers) {
      // Wait for a painted main-thread frame before checking that no worker was even attempted.
      await game.waitForFunction(() => {
        const canvas = document.querySelector('[role="dialog"] canvas.touch-none');
        if (!canvas) return false;
        const pixel = canvas.getContext('2d').getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data;
        return Math.max(...pixel.slice(0, 3)) > 15;
      });
    } else {
      await game.waitForFunction(() => window.renderProbe.complete);
    }
    assert.equal(await game.evaluate(() => window.renderProbe.attempts), blockWorkers ? 0 : 1);
    assert.equal(page.workers().length, blockWorkers ? 0 : 1);
    for (const name of ['earth.webp', 'earth_night.webp', 'earth_aux.webp']) {
      assert.ok(textures.has(base + 'textures/solar/' + name), `missing texture ${base}${name}`);
    }
    await dossier.getByRole('button', { name: 'Close', exact: true }).click();
    await game.getByRole('button', { name: 'Market', exact: true }).click();
    assert.equal(await checkCovers(game.locator('main article img'), assetRoot), 6);
    assert.deepEqual(failures, []);
    console.log(`Verified en-US, pack covers and Earth textures at ${base} (${embedded ? 'iframe' : 'top level'}, workers=${page.workers().length}).`);
  } catch (error) {
    throw new Error(`Web check failed at ${gameUrl} (iframe=${embedded}, CSP block=${blockWorkers}).\n${failures.join('\n')}`, { cause: error });
  } finally {
    await page?.close();
    if (parent) await new Promise(resolve => parent.close(resolve));
    await server.close();
  }
}

const browser = await launchChromium();
try {
  await checkMount(browser, '/');
  await checkMount(browser, pagesBase);
  await checkMount(browser, pagesBase, { embedded: true, policy: "child-src 'none'; worker-src 'self'" });
  await checkMount(browser, pagesBase, { embedded: true, blockWorkers: true, policy: "worker-src 'none'" });
  await checkMount(browser, pagesBase, { embedded: true, blockWorkers: true, policy: "child-src 'none'" });
} finally {
  await browser.close();
}
