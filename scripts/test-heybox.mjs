import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parse } from 'acorn';
import { createServer, preview } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { launchChromium } from './chromium.mjs';

const code = '2G000-00000-000BM-00000-017QB'; // existing DS-1 share code
const origin = server => 'http://127.0.0.1:' + server.httpServer.address().port;

async function checkBundle(outDir) {
  for (const file of await readdir(outDir + '/assets')) {
    if (!file.endsWith('.js')) continue;
    const source = await readFile(outDir + '/assets/' + file, 'utf8');
    // Acorn's ES2020 grammar includes the module loader syntax these WebViews support.
    const nodes = [parse(source, { ecmaVersion: 2020, sourceType: 'module' })];
    while (nodes.length) {
      const node = nodes.pop();
      assert.ok(node.type !== 'Literal' || node.bigint === undefined, file + ' uses native bigint literal syntax');
      assert.ok(node.type !== 'ChainExpression' && node.operator !== '??', file + ' uses optional chaining or nullish coalescing');
      assert.ok(node.type !== 'CatchClause' || node.param, file + ' uses an optional catch binding');
      for (const prop of Object.values(node)) {
        if (Array.isArray(prop)) {
          for (const child of prop) if (child?.type) nodes.push(child);
        } else if (prop?.type) nodes.push(prop);
      }
    }
  }
}

async function checkHostUI(server, browser) {
  const game = await server.ssrLoadModule('/src/store/gameStore.ts');
  game.useGameStore.getState().performPull('deep_basic', 10);
  const saved = game.getGameSnapshot().serialized;
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, locale: 'zh-CN' });
  const errors = [], downloads = [], workers = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('worker', worker => workers.push(worker.url()));
  page.on('download', d => downloads.push(d.suggestedFilename()));
  page.setDefaultTimeout(60000);
  await page.addInitScript(({ saved, code }) => {
    window.heyboxFixture = { saved, code, writes: 0, sources: new Set(), frames: 0, workerAttempts: 0 };
    window.Worker = class extends Worker {
      constructor(...args) {
        window.heyboxFixture.workerAttempts++;
        super(...args);
      }
    };
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (source, ...args) {
      if (this.canvas.matches('canvas.touch-none') && source instanceof HTMLCanvasElement) {
        window.heyboxFixture.sources.add(source);
        window.heyboxFixture.frames++;
      }
      return draw.call(this, source, ...args);
    };
  }, { saved, code });
  await page.goto(origin(server) + '/?code=' + code);
  await page.waitForFunction(() => typeof window.heyboxFixture.finishRead === 'function');
  assert.equal(await page.getByRole('button', { name: '十连巡天', exact: true }).count(), 0);
  assert.equal(await page.evaluate(() => window.heyboxFixture.writes), 0);
  await page.evaluate(() => window.heyboxFixture.finishRead());
  const detail = page.getByRole('dialog', { name: '3D 档案' });
  await detail.waitFor();
  const continueSurvey = page.getByRole('button', { name: '继续深空观测', exact: true });
  if (await continueSurvey.isVisible()) await continueSurvey.click();
  await page.waitForFunction(() => {
    const s = JSON.parse(window.heyboxFixture.saved);
    return s.totalPulls === 10 && s.stats.shareOrImportCount === 1 && s.cards.some(c => c.uid.startsWith('F-'));
  });
  await page.waitForFunction(() => window.heyboxFixture.frames > 3);
  await page.evaluate(() => { window.heyboxFixture.sources.clear(); window.heyboxFixture.frames = 0; });
  await page.waitForFunction(() => window.heyboxFixture.frames >= 20);
  assert.equal(await page.evaluate(() => window.heyboxFixture.sources.size), 1, 'live surface churn');
  assert.equal(page.workers().length, 0);
  await detail.getByTitle('分享天体').click();
  const share = page.getByRole('dialog', { name: '分享天体' });
  const capture = share.getByRole('button', { name: '存图/分享卡面' });
  await page.waitForFunction(() => Array.from(document.querySelectorAll('button')).some(b => !b.disabled && b.textContent.includes('存图/分享卡面')));
  const original = await share.locator('canvas').evaluate(c => c.toDataURL());
  for (const [width, height] of [[320, 568], [375, 667], [700, 460]]) {
    await page.setViewportSize({ width, height });
    await share.locator(':scope > div').evaluate(el => { el.scrollTop = el.scrollHeight; });
    await capture.click();
    await page.waitForFunction(() => !!window.heyboxFixture.capture);
    const element = await page.evaluateHandle(() => window.heyboxFixture.capture.element);
    const actual = await element.evaluate(el => {
      const r = el.getBoundingClientRect();
      const f = window.heyboxFixture.capture;
      const img = el.querySelector('img');
      if (!img?.complete || !img.naturalWidth || el.querySelector('canvas')) {
        throw new Error('Expected a decoded PNG as the only card surface');
      }
      return { x:r.x, y:r.y, right:r.right, bottom:r.bottom, pad:parseFloat(getComputedStyle(el).paddingBottom),
        theme:f.watermarkTheme, album:f.saveToAlbum, pixels:img.src };
    });
    assert.ok(actual.x >= 0 && actual.y >= 0 && actual.right <= width && actual.bottom <= height);
    assert.ok(actual.pad >= 57); assert.equal(actual.theme, 'dark'); assert.equal(actual.album, true);
    assert.ok(actual.pixels === original, 'captured PNG must contain the complete specimen');
    const png = await element.asElement().screenshot({ scale: 'css' });
    assert.ok(png.readUInt32BE(16) > 0 && png.readUInt32BE(20) > actual.pad);
    await page.evaluate(() => { const f=window.heyboxFixture; f.capture=undefined; f.finishCapture(); });
    await element.dispose();
  }
  await page.evaluate(() => { window.heyboxFixture.rejectCapture = true; });
  await capture.click(); await share.getByRole('alert').waitFor();
  await share.getByRole('button', { name: '关闭', exact: true }).click();
  await detail.getByRole('button', { name: '关闭', exact: true }).click();
  await page.getByRole('button', { name: '天体图鉴', exact: true }).click();
  const input = page.getByPlaceholder(/25 位分享码/);
  assert.equal(await input.evaluate(el => el.form), null);
  await input.fill('2G000-00000-000KR-00000-016F6');
  await input.press('Enter');
  await detail.getByRole('heading', { name: '塔罗斯主星', exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.heyboxFixture.workerAttempts), 0);
  assert.deepEqual(downloads, []);
  assert.deepEqual(workers, [], 'the Heybox adapter must never start a worker');
  assert.deepEqual(errors, []);
  await page.close();
}

const servers = [];
let browser;
try {
  for (const dir of ['dist', 'dist-web']) await checkBundle(dir);
  const manifest = JSON.parse(await readFile('dist/manifest.json', 'utf8'));
  assert.ok(manifest.sdkVersion);
  const pkg = JSON.parse(await readFile('package.json', 'utf8'));
  assert.equal(manifest.version, pkg.version);
  for (const config of [pkg.heybox, manifest]) assert.ok(!Object.hasOwn(config.permissions, 'network'));
  const files = [];
  for (const path of await readdir('dist', { recursive: true })) {
    if ((await stat(resolve('dist', path))).isFile()) files.push(path);
  }
  const longest = Math.max(...files.map(path => path.length));
  assert.ok(longest <= 40, files.filter(path => path.length > 40).join(', '));
  assert.ok(!files.some(path => /celestial\.worker-.*\.js$/.test(path)), 'Heybox shipped the Web render worker');
  const prodHost = await preview({ configFile:false, build:{outDir:'dist'}, preview:{host:'127.0.0.1',port:0} });
  servers.push(prodHost);
  browser = await launchChromium();
  const outside = await browser.newPage();
  await outside.goto(origin(prodHost));
  await outside.getByText('请在小黑盒 APP 内打开', {exact:true}).waitFor();
  assert.equal(outside.workers().length, 0);
  await outside.close();

  const web = await preview({ configFile:false, build:{outDir:'dist-web'}, preview:{host:'127.0.0.1',port:0} });
  servers.push(web);
  const legacy = await browser.newPage({ locale:'zh-CN' });
  const errors = [];
  legacy.on('pageerror', e => errors.push(e.message));
  await legacy.addInitScript(() => {
    window.BigInt = undefined;
    window.structuredClone = undefined;
    window.ResizeObserver = undefined;
    window.AbortController = undefined;
    window.AbortSignal = undefined;
    window.Worker = undefined;
    Object.hasOwn = undefined;
    Object.fromEntries = undefined;
    Array.prototype.flatMap = undefined;
    Array.prototype.at = undefined;
    CanvasRenderingContext2D.prototype.roundRect = undefined;
  });
  await legacy.goto(origin(web) + '/?code=' + code);
  const detail = legacy.getByRole('dialog', {name:'3D 档案'});
  await detail.waitFor();
  const continueSurvey = legacy.getByRole('button', { name:'继续深空观测', exact:true });
  if (await continueSurvey.isVisible()) await continueSurvey.click();
  await detail.getByTitle('分享天体').click();
  const share = legacy.getByRole('dialog', {name:'分享天体'});
  await share.getByText(code, {exact:true}).waitFor();
  const [download] = await Promise.all([legacy.waitForEvent('download'), share.getByRole('button',{name:'保存标本卡 PNG'}).click()]);
  assert.match(download.suggestedFilename(), /\.png$/);
  assert.deepEqual(errors, []);
  await legacy.close();

  // Exercise the app against the documented public API with deterministic I/O ordering.
  // The separate official production bundle above retains its SDK and access restrictions.
  const fixture = await createServer({
    configFile:false, plugins:[react(),tailwindcss()], server:{host:'127.0.0.1',port:0,hmr:false},
    cacheDir:resolve('node_modules/.vite-heybox-fixture'),
    resolve:{alias:[
      {find:'@game-platform',replacement:resolve('src/platform/heybox')},
      {find:/^@heybox\/hb-sdk$/,replacement:resolve('scripts/fixtures/heybox-sdk.mjs')},
    ]},
  });
  servers.push(fixture); await fixture.listen();
  await checkHostUI(fixture, browser);
  console.log(`Verified ${files.length} Heybox files, longest path ${longest}/40, no network permission, zero Worker attempts and form-free share import.`);
  console.log('Verified Heybox production gate, standalone Web, legacy capabilities, ordered share restore, small-screen capture and live canvas reuse.');
} finally {
  await browser?.close();
  for (const server of servers.reverse()) await server.close();
}
