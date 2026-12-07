import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { preview, runnerImport } from 'vite';
import { launchChromium } from './chromium.mjs';
import { checkHRDiagram } from './test-hr-diagram.mjs';
import { checkPlanetOrientation } from './test-planet-orientation.mjs';

const server = await preview({ configFile: false, build: { outDir: 'dist-web' }, preview: { host: '127.0.0.1', port: 0 } });
const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
let browser;
try {
  browser = await launchChromium();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' });
  page.setDefaultTimeout(90_000);
  const errors = [];
  const observeErrors = async target => {
    target.on('pageerror', error => errors.push(error.message));
    target.on('console', message => {
      if (message.type() === 'error' || /too many active WebGL contexts|WebGL.*(?:context (?:was )?lost|INVALID_)/i.test(message.text()))
        errors.push(message.text());
    });
    target.context().on('request', request => {
      const url = new URL(request.url());
      if (['http:', 'https:'].includes(url.protocol) && url.origin !== origin) errors.push('External request: ' + url);
    });
  };
  await observeErrors(page);

  // Instrument the production worker before its first frame. Count actual GL surfaces,
  // including contexts which an accidentally recreated renderer might leave behind.
  await page.context().route(/\/celestial\.worker-[^/]+\.js$/, async route => {
    const response = await route.fetch();
    const probe = `const counted = new WeakSet();
      self.glContexts = 0; self.shapeFrames = {}; self.glErrors = [];
      const context = OffscreenCanvas.prototype.getContext;
      OffscreenCanvas.prototype.getContext = function(type, ...args) {
        const result = context.call(this, type, ...args);
        if (result && type === 'webgl2' && !counted.has(this)) { counted.add(this); self.glContexts++; self.testGL = result; }
        return result;
      };
      const transfer = OffscreenCanvas.prototype.transferToImageBitmap;
      OffscreenCanvas.prototype.transferToImageBitmap = function() {
        const gl = self.testGL, program = gl.getParameter(gl.CURRENT_PROGRAM);
        const loc = program && gl.getUniformLocation(program, 'uSpecialShape');
        if (loc) {
          const shape = gl.getUniform(program, loc);
          self.shapeFrames[shape] = (self.shapeFrames[shape] || 0) + 1;
        }
        const err = gl.getError();
        if (err !== gl.NO_ERROR) self.glErrors.push(err);
        return transfer.call(this);
      };\n`;
    await route.fulfill({ response, body: probe + await response.text() });
  });
  await page.addInitScript(() => {
    window.surveyNow = 773 * 300_000;
    Date.now = () => window.surveyNow;
    const counts = window.renderProbe = { mainGL: 0, workers: 0, pending: new Set(), stack: 0, modal: 0, live: 0, pose: {} };
    const NativeWorker = window.Worker;
    window.Worker = class extends NativeWorker {
      constructor(...args) {
        super(...args);
        counts.workers++;
        this.addEventListener('message', ({ data }) => counts.pending.delete(data.id));
      }
      postMessage(message, ...args) {
        if ('cancel' in message) counts.pending.delete(message.cancel);
        if (message.frame) counts.pending.add(message.id);
        if (message.frame?.quality === 'live') {
          counts.live++;
          counts.pose = { yaw: message.frame.yaw, pitch: message.frame.pitch, zoom: message.frame.zoom };
        }
        return super.postMessage(message, ...args);
      }
    };
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      if (type === 'webgl2') counts.mainGL++;
      return getContext.call(this, type, ...args);
    };
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function(...args) {
      if (this.canvas.matches('canvas.touch-none')) counts[this.canvas.closest('main') ? 'stack' : 'modal']++;
      if (this.canvas.width === 720 && this.canvas.height === 960) {
        const source = args.length === 9 ? args.slice(3, 5) : [args[0].width, args[0].height];
        counts.specimenArt = { source, drawn: args.length === 3 ? source : args.slice(-2) };
      }
      return draw.apply(this, args);
    };
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(text, ...args) {
      if (this.canvas.width === 720 && this.canvas.height === 960 && text.startsWith('✦ ')) counts.specimenWork = text;
      return fillText.call(this, text, ...args);
    };
    const random = Crypto.prototype.getRandomValues;
    let rollSeed = 1530580038;
    Crypto.prototype.getRandomValues = function(array) {
      if (array instanceof Uint32Array && array.length === 1) { array[0] = rollSeed++; return array; }
      return random.call(this, array);
    };
  });

  const button = name => page.getByRole('button', { name, exact: true });
  const marketOffer = name => page.locator('main article').filter({ hasText: name });
  const checkCover = async (locator, pack, size) => {
    const src = await locator.evaluate(async img => { await img.decode(); return img.currentSrc; });
    const expected = await readFile(new URL(`../src/assets/pack-covers/${pack}-${size}.png`, import.meta.url));
    const response = await page.request.get(src);
    assert.ok((await response.body()).equals(expected), `wrong cover for ${pack}`);
  };
  const claimOffer = name => marketOffer(name).getByRole('button', { name: '免费领取 1 包', exact: true });
  const dialog = page.getByRole('dialog', { name: '3D 档案' });
  const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('one_in_10e24_save_v1')));
  const dismissLevelUp = async () => {
    if (await button('继续深空观测').isVisible()) await button('继续深空观测').click();
  };
  const painted = async mode => {
    const before = await page.evaluate(m => window.renderProbe[m], mode);
    await page.waitForFunction(([m, n]) => window.renderProbe[m] >= n + 2, [mode, before]);
  };
  const idleRenderer = async () => {
    await page.waitForFunction(() => window.renderProbe.pending.size === 0);
    const before = await page.evaluate(() => window.renderProbe.live);
    await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 250)));
    assert.equal(await page.evaluate(() => window.renderProbe.live), before, 'inactive dossier requested a live frame');
  };
  const sharedRenderer = async () => {
    assert.equal(page.workers().length, 1);
    assert.equal(await page.evaluate(() => window.renderProbe.workers), 1, 'renderer worker was recreated');
    assert.equal(await page.evaluate(() => window.renderProbe.mainGL), 0);
    assert.equal(await page.workers()[0].evaluate(() => self.glContexts), 1, 'worker created additional WebGL contexts');
  };
  const verifyDossier = async (root, mode) => {
    await painted(mode);
    const scroll = root.locator('.dossier-scroll');
    for (const label of ['人类空降生存测算', '逃逸速度', '大气层与气体成分']) {
      assert.equal(await scroll.getByText(label, { exact: true }).count(), 1, label);
    }
    for (const hiddenLabel of ['尺度透视对比', '演化推演预览']) {
      assert.equal(await scroll.getByText(hiddenLabel, { exact: true }).count(), 0, hiddenLabel);
    }
    assert.equal(await scroll.locator('canvas.touch-none.cursor-grab').count(), 1);
    assert.ok(await scroll.locator('canvas').evaluate(canvas => {
      const sample = document.createElement('canvas');
      sample.width = sample.height = 48;
      const ctx = sample.getContext('2d');
      ctx.drawImage(canvas, 0, 0, 48, 48);
      const { data } = ctx.getImageData(6, 6, 36, 36);
      let lit = 0;
      for (let i = 0; i < data.length; i += 4)
        if (Math.max(data[i], data[i + 1], data[i + 2]) > 45) lit++;
      return lit > 20;
    }), 'live viewport painted an empty frame');
    const layout = await scroll.evaluate(el => {
      const foil = el.querySelector('.card-holo-overlay'), canvas = el.querySelector('canvas');
      return { clipped: getComputedStyle(foil.parentElement).overflow === 'hidden',
        isolated: getComputedStyle(foil.parentElement).isolation === 'isolate',
        below: foil.getBoundingClientRect().top >= canvas.getBoundingClientRect().bottom - 1,
        scrolls: el.scrollHeight > el.clientHeight && getComputedStyle(el).overflowY === 'auto' };
    });
    assert.deepEqual(layout, { clipped: true, isolated: true, below: true, scrolls: true });
    return scroll.locator('.card-holo-overlay').evaluate(el => el.parentElement.innerText);
  };
  const waitGrid = async () => {
    await page.waitForFunction(() => document.querySelectorAll('main button.card-enter-pop canvas:not(.invisible)').length === 10);
    await dismissLevelUp();
  };
  const waitCache = async () => {
    await page.evaluate(async () => {
      const cards = JSON.parse(localStorage.getItem('one_in_10e24_save_v1')).cards;
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('celestial-thumbnail-cache');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      try {
        // Wait for committed IndexedDB writes before the reload discards pending idle work.
        const deadline = performance.now() + 90_000;
        while (true) {
          const keys = await new Promise((resolve, reject) => {
            const req = db.transaction('thumbnails').objectStore('thumbnails').getAllKeys();
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
          });
          const missing = cards.filter(c => !keys.some(k => k.endsWith(':' + c.uid + ':190:thumb')));
          if (!missing.length) return;
          if (performance.now() >= deadline) throw new Error('Thumbnails missing from IndexedDB: ' + missing.map(c => c.uid).join(', '));
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      } finally { db.close(); }
    });
  };

  await page.goto('http://127.0.0.1:' + server.httpServer.address().port);
  await page.waitForFunction(() => document.querySelector('main img')?.naturalWidth === 220);
  assert.equal(await page.getByRole('button', { name: /GM/i }).count(), 0);
  assert.equal(await page.getByText('GM 模式 · 天文观测科技树卡包').count(), 0);
  await button('星域市场').click();
  await page.waitForFunction(() => {
    const covers = [...document.querySelectorAll('main img')];
    return covers.length === 6 && covers.every(img => img.naturalWidth === 120);
  });
  assert.equal(await marketOffer('黄金宜居与奇异生命包').getByText('每包 2 张').count(), 1);
  for (const [slot, pack, name] of [[771, 'solar_nostalgia', '真实星表典藏包'], [774, 'fictional_multiverse', '幻想星界典藏包']]) {
    await page.evaluate(n => { window.surveyNow = n * 300_000; }, slot);
    await checkCover(marketOffer(name).locator('img'), pack, 120);
  }
  await page.evaluate(() => { window.surveyNow = 773 * 300_000; });
  await button('观测台').click();
  const ficTrayBtn = page.getByRole('button', { name: /幻想星界典藏包/ });
  await ficTrayBtn.hover({ force: true });
  await ficTrayBtn.click();
  await checkCover(page.getByRole('img', { name: '幻想星界典藏包', exact: true }), 'fictional_multiverse', 220);
  await button('切换回常驻卡包').click();
  assert.equal(page.workers().length, 0);
  assert.equal(await page.evaluate(() => window.renderProbe.mainGL), 0);

  await button('十连巡天 ×10').click();
  await waitGrid();
  assert.equal((await save()).packEnergy, 10);
  await page.locator('main button.card-enter-pop').first().click();
  const modalText = await verifyDossier(dialog, 'modal');
  await button('关闭').click();
  await button('逐张翻阅').click();
  const stage = page.locator('main'), scroll = stage.locator('.dossier-scroll');
  assert.equal(await verifyDossier(stage, 'stack'), modalText, 'stack and modal dossiers diverged');
  assert.equal(await button('关闭').count(), 0);
  const canvas = scroll.locator('canvas.touch-none');
  const box = await canvas.boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  // Hovering over the planet preview drives card 3D tilt & lower holo glare, and wheel zooms both ways without scrolling.
  await page.mouse.move(box.x + 24, box.y + 24);
  await page.waitForFunction(() => document.querySelector('main .card-3d-body.is-tilting') !== null);
  const tilt = await page.evaluate(() => {
    const el = document.querySelector('main .card-3d-body');
    return { rx: el?.style.getPropertyValue('--rx'), ry: el?.style.getPropertyValue('--ry') };
  });
  assert.ok(tilt.rx && tilt.rx !== '0deg' && tilt.ry && tilt.ry !== '0deg', 'hovering over planet canvas must tilt the card');
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -120);
  await page.waitForFunction(() => window.renderProbe.pose.zoom > 1.05);
  await page.mouse.wheel(0, 120);
  await page.mouse.wheel(0, 120);
  await page.waitForFunction(() => window.renderProbe.pose.zoom < 0.96);
  assert.equal(await scroll.evaluate(el => el.scrollTop), 0, 'wheel zoom-out over planet canvas must not scroll the dossier');
  await page.mouse.down();
  await page.mouse.move(x + 104, y + 156, { steps: 5 });
  await page.waitForFunction(() => window.renderProbe.pose.pitch > Math.PI / 2);
  await page.mouse.move(x - 40, y - 175, { steps: 5 });
  await page.waitForFunction(() => window.renderProbe.pose.pitch < -Math.PI / 2);
  await page.mouse.up();
  await canvas.dblclick();
  await page.waitForFunction(() => window.renderProbe.pose.yaw === 0.28 && window.renderProbe.pose.pitch === 0.26);
  assert.equal(await scroll.getByRole('button', { name: '尺度透视对比' }).count(), 0);
  assert.equal(await scroll.getByRole('button', { name: '演化推演预览' }).count(), 0);
  await scroll.evaluate(el => { el.scrollTop = 0; });
  await button('分享天体').click();
  const share = page.getByRole('dialog', { name: '分享天体' });
  await share.getByRole('button', { name: '保存标本卡 PNG' }).waitFor();
  await idleRenderer();
  const paused = await page.evaluate(() => window.renderProbe.stack);
  await share.getByRole('button', { name: '关闭' }).click();
  await dismissLevelUp();
  await page.waitForFunction(n => window.renderProbe.stack > n, paused);
  assert.equal(await stage.getByText('1 / 10', { exact: true }).count(), 1);
  // A diagonal scroll gesture stays on the same card. A deliberate horizontal flick advances.
  const title = await scroll.locator('h2').boundingBox();
  const sx = title.x + 8, sy = title.y + 8;
  for (const [dx, dy] of [[105, 135], [125, 3]]) {
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    await page.mouse.move(sx + dx, sy + dy, { steps: 6 });
    await page.mouse.up();
    await stage.getByText(dy > dx ? '1 / 10' : '2 / 10', { exact: true }).waitFor();
  }
  await button('下一张').click();
  await stage.getByText('3 / 10', { exact: true }).waitFor();
  await button('跳过动画 / 展开星阵').click();
  await button('再来十连巡天').click();
  await waitGrid();
  assert.equal((await save()).packEnergy, 0);
  assert.equal(await button('再来十连巡天').isDisabled(), true);
  await sharedRenderer();
  await waitCache();

  await page.reload();
  await button('天体图鉴').click();
  await page.waitForSelector('main canvas[role=img]:not(.invisible)');
  assert.equal(page.workers().length, 0, 'binder failed to reuse persisted thumbnails');
  await stage.locator('button').filter({ has: page.locator('canvas[role=img]') }).first().click();
  await verifyDossier(dialog, 'modal');
  await button('关闭').click();
  await idleRenderer();
  // Import a known catalog card and inspect both its catalog lore and the H-R point.
  await stage.getByPlaceholder(/25 位分享码/).fill('30000-00000-00008-00000-00B3X');
  await button('导入观测').click();
  await dismissLevelUp();
  assert.match(await verifyDossier(dialog, 'modal'), /0\.95–1\.67 AU/);
  assert.equal(await dialog.getByText('天文档案', { exact: true }).count(), 1);
  await button('关闭').click();
  // Import Pandora through the UI, export the specimen and find it by either work title.
  const addCode = stage.getByPlaceholder(/25 位分享码/);
  await addCode.fill('2G000-00000-0000G-00000-01YV0');
  await button('导入观测').click();
  await dismissLevelUp();
  await verifyDossier(dialog, 'modal');
  await dialog.getByText('✦ 虚构星界', { exact: true }).waitFor();
  await dialog.getByText('《阿凡达》', { exact: true }).waitFor();
  assert.equal(await dialog.getByText('虚构星界档案 · 出自《阿凡达》', { exact: true }).count(), 1);
  await dialog.getByRole('button', { name: '分享天体' }).click();
  await dismissLevelUp();
  assert.equal(await share.getByText('2G000-00000-0000G-00000-01YV0', { exact: true }).count(), 1);
  const [download] = await Promise.all([page.waitForEvent('download'), share.getByRole('button', { name: '保存标本卡 PNG' }).click()]);
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  const png = Buffer.concat(chunks);
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [720, 960]);
  const artwork = await page.evaluate(() => window.renderProbe.specimenArt);
  assert.deepEqual(artwork.drawn, [616, 380]);
  assert.equal(artwork.source[0] * artwork.drawn[1], artwork.source[1] * artwork.drawn[0], 'specimen stretches the planet');
  assert.equal(await page.evaluate(() => window.renderProbe.specimenWork), '✦ 《阿凡达》');
  await share.getByRole('button', { name: '关闭' }).click();
  await dialog.getByRole('button', { name: '关闭' }).click();
  await button('虚构星界').click();
  const search = stage.getByPlaceholder(/搜索天体/);
  for (const term of ['Avatar', '阿凡达', 'fictional', '虚构']) {
    await search.fill(term);
    const tile = stage.getByRole('button', { name: '潘多拉', exact: true });
    await tile.waitFor();
    assert.equal(await tile.getByText('✦', { exact: true }).count(), 1);
  }
  await search.fill('Dune');
  assert.equal(await stage.getByRole('button', { name: '潘多拉', exact: true }).count(), 0);
  await search.fill('');
  await button('天文名录').click();
  assert.equal(await button('虚构星界').getAttribute('aria-pressed'), 'false');
  assert.equal(await stage.getByRole('button', { name: '潘多拉', exact: true }).count(), 0);
  const [{ module: real }, { module: fictional }] = await Promise.all([
    runnerImport('./src/data/realCatalog.ts', { configFile: false }),
    runnerImport('./src/data/fictionalCatalog.ts', { configFile: false }),
  ]);
  const discoveredReal = new Set((await save()).cards.filter(card => card.isReal).map(card => card.realCatalogId));
  await stage.getByText(`天文名录 ${discoveredReal.size} / ${real.REAL_CATALOG.length} · 虚构星界 1 / ${fictional.FICTIONAL_CATALOG.length}`, { exact: true }).waitFor();
  // Verify Player Identity & Local Data drawer (UUID, local-only telemetry toggle, idle edition feedback).
  await button('档案与数据').click();
  const dataPanel = stage.getByRole('region', { name: '玩家档案与本地数据' });
  await dataPanel.waitFor();
  const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  await dataPanel.getByText('v' + (process.env.VITE_APP_VERSION?.trim() || version) + ' · 纯本地模式', { exact: true }).waitFor();
  const uuidText = await dataPanel.locator('code').textContent();
  assert.match(uuidText || '', /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  await dataPanel.getByRole('button', { name: '非常期待', exact: true }).click();
  assert.equal((await save()).idleEditionInterest, 'very_interested');
  await button('档案与数据').click();
  await button('赫罗图').click();
  await stage.locator('[data-star-point]').first().locator('circle').last().click();
  await verifyDossier(dialog, 'modal');
  await button('关闭').click();
  await button('宇宙之最').click();
  await stage.getByText('质量之巅', { exact: true }).click();
  await verifyDossier(dialog, 'modal');
  await button('关闭').click();
  await button('观测台').click();
  assert.equal(await button('单次观测 ×1').isDisabled(), true);
  await stage.getByText(/下次自动补给 00:10/).waitFor();
  await button('前往星域市场免费领包').click();
  await claimOffer('黄金宜居与奇异生命包').click();
  await dismissLevelUp();
  await button('立即前往观测台开启 →').click();
  await button('开启卡槽包 ×1（2 张）').click();
  await stage.getByText('1 / 2', { exact: true }).waitFor();
  await dismissLevelUp();
  await verifyDossier(stage, 'stack');
  assert.equal((await save()).packEnergy, 0);
  await button('下一张').click();
  await button('下一包').click();
  await page.evaluate(() => { window.surveyNow += 10_000; });
  await button('单次观测 ×1').click();
  await stage.getByText('1 / 1', { exact: true }).waitFor();
  await dismissLevelUp();
  await page.setViewportSize({ width: 390, height: 760 });
  await verifyDossier(stage, 'stack');
  const pill = await button('下一包').boundingBox(), nav = await page.locator('nav').boundingBox();
  assert.ok(pill.y + pill.height < nav.y, 'mobile next-pack control sits under navigation');
  const touch = await page.context().newCDPSession(page);
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  const mobileScroll = await scroll.boundingBox();
  const startX = mobileScroll.x + 50, startY = mobileScroll.y + mobileScroll.height - 45;
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: startX, y: startY }] });
  for (let step = 1; step <= 8; step++) {
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ x: startX + 13 * step, y: startY - 24 * step }],
    });
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForFunction(() => document.querySelector('main .dossier-scroll')?.scrollTop > 60);
  assert.equal(await stage.getByText('1 / 1', { exact: true }).count(), 1);
  await touch.detach();
  await button('下一包').click();
  await page.setViewportSize({ width: 1440, height: 900 });
  // Verify GM mode is completely absent even if a forged gmMode flag is injected into localStorage.
  await page.evaluate(() => {
    const key = 'one_in_10e24_save_v1';
    const raw = JSON.parse(localStorage.getItem(key) || '{}');
    localStorage.setItem(key, JSON.stringify({ ...raw, gmMode: true }));
  });
  await page.reload();
  await page.waitForFunction(() => document.querySelector('main img')?.naturalWidth === 220);
  assert.equal(await page.getByRole('button', { name: /GM/i }).count(), 0);
  assert.equal(await page.getByText('GM 模式 · 天文观测科技树卡包').count(), 0);
  assert.equal('gmMode' in (await save()), false);
  // Advance to the fictional market slot to verify stacked tray opening & SSR+ fictional floor.
  await button('星域市场').click();
  await page.evaluate(() => { window.surveyNow = 774 * 300_000; });
  await claimOffer('幻想星界典藏包').click();
  await dismissLevelUp();
  await stage.getByText('专属卡槽 (2 种 · 共 3 包)', { exact: true }).waitFor();
  await button('立即前往观测台开启 →').click();
  const stacked = stage.locator('button.tray-stacked').filter({ hasText: '幻想星界典藏包' });
  assert.equal(await stacked.getAttribute('aria-pressed'), 'true');
  await stacked.getByText('×2 包', { exact: true }).waitFor();
  await stacked.getByText('每包 1 张', { exact: true }).waitFor();
  await button('Switch language').click();
  await stage.getByText('Specialty Tray (2 types · 3 packs)', { exact: true }).waitFor();
  await button('Open ×1').waitFor();
  await button('Switch language').click();
  for (const left of [2, 1]) {
    await stage.getByText(`当前卡槽余 ${left} 包 · 本包 1 张`, { exact: true }).waitFor();
    await button(left > 1 ? '单开 1 包' : '开启卡槽包 ×1（1 张）').click();
    await stage.getByText('✦ 虚构星界', { exact: true }).waitFor();
    await dismissLevelUp();
    await verifyDossier(stage, 'stack');
    const latest = (await save()).cards[0];
    assert.ok(['SSR', 'UR'].includes(latest.rarity), 'fictional world must be SSR or UR');
    await button('下一包').click();
  }
  await button('单次观测 ×1').waitFor();
  assert.equal((await save()).tray.some(t => t.packId === 'fictional_multiverse'), false);
  // Verify one-click gift button claims ALL accumulated reward chests at once.
  const beforeChests = (await save()).pendingChests;
  const beforeOpened = (await save()).openedChests;
  const beforeTrayPacks = (await save()).tray.reduce((sum, item) => sum + item.quantity, 0);
  assert.ok(beforeChests >= 2, 'expected multiple accumulated chests before one-click claim');
  await button('观测补给箱已就绪！点击一键全部领取').click();
  assert.equal((await save()).pendingChests, 0);
  assert.equal((await save()).openedChests, beforeOpened + beforeChests);
  const afterTrayPacks = (await save()).tray.reduce((sum, item) => sum + item.quantity, 0);
  assert.equal(afterTrayPacks, beforeTrayPacks + beforeChests * 2);
  // Verify specialty tray priority ordering: fictional -> life -> real come first left-to-right.
  const trayIds = (await save()).tray.map(t => t.packId);
  const rankOf = id => ['fictional_multiverse', 'goldilocks_habitable', 'solar_nostalgia', 'legendary_gravwave', 'compact_abyss', 'deep_rare',
    'market_exoplanet', 'market_orion', 'market_local_group', 'market_ancient_giants', 'market_remnant', 'market_comet_swarm', 'deep_basic'].indexOf(id);
  for (let i = 1; i < trayIds.length; i++) {
    assert.ok(rankOf(trayIds[i - 1]) < rankOf(trayIds[i]), 'tray packs must be sorted by priority: ' + trayIds.join(','));
  }
  await idleRenderer();
  await sharedRenderer();
  // Exercise the published share codes in production, including the real Canvas 2D path.
  // At the default orbit the lower center of DS-1 is opaque and the Halo aperture shows sky.
  const verifyMegastructures = async target => {
    await target.getByRole('button', { name: '天体图鉴', exact: true }).click();
    const dossier = target.getByRole('dialog', { name: '3D 档案' });
    for (const [name, code, hollow] of [
      ['初代死星', '2G000-00000-000BM-00000-017QB', false],
      ['04 号光环', '2G000-00000-0007C-00000-002PP', true],
    ]) {
      await target.getByPlaceholder(/25 位分享码/).fill(code);
      await target.getByRole('button', { name: '导入观测', exact: true }).click();
      const levelUp = target.getByRole('button', { name: '继续深空观测', exact: true });
      if (await levelUp.isVisible()) await levelUp.click();
      await dossier.getByRole('heading', { name, exact: true }).waitFor();
      await target.waitForFunction(hollow => {
        const canvas = document.querySelector('[role="dialog"] canvas.touch-none');
        if (!canvas) return false;
        const ctx = canvas.getContext('2d'), side = Math.min(canvas.width, canvas.height);
        const w = Math.floor(side * 0.76), h = Math.floor(side * 0.76);
        const pixels = ctx.getImageData((canvas.width-w)/2, (canvas.height-h)/2, w, h).data;
        let bright = 0, middle = 0, count = 0;
        for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
          const i = (y*w+x)*4;
          const lit = (pixels[i] + pixels[i+1] + pixels[i+2]) / 3 > 65;
          if (lit) bright++;
          if (x > w*0.36 && x < w*0.49 && y > h*0.46 && y < h*0.55) {
            count++;
            if (lit) middle++;
          }
        }
        return bright > w*h*0.01 && (hollow ? middle < count*0.14 : middle > count*0.48);
      }, hollow);
      const close = dossier.getByRole('button', { name: '关闭', exact: true });
      await close.click();
    }
  };
  await verifyMegastructures(page);
  for (const [name, code] of [
    ['塔罗斯主星', '2G000-00000-000KR-00000-016F6'],
    ['圣所环世界', '2G000-00000-000PM-00000-00F4R'],
  ]) {
    await stage.getByPlaceholder(/25 位分享码/).fill(code);
    await button('导入观测').click();
    await dismissLevelUp();
    await dialog.getByRole('heading', { name, exact: true }).waitFor();
    await verifyDossier(dialog, 'modal');
    await dialog.getByRole('button', { name: '关闭', exact: true }).click();
  }
  const diagnostics = await page.workers()[0].evaluate(() => ({ frames: self.shapeFrames, errors: self.glErrors }));
  assert.ok(diagnostics.frames[1] > 0 && diagnostics.frames[2] > 0, 'both GPU materials must draw successfully');
  assert.deepEqual(diagnostics.errors, []);
  await sharedRenderer();
  const closed = new Promise(resolve => page.workers()[0].once('close', resolve));
  await page.close();
  await closed;
  const fallback = await browser.newPage({ locale: 'zh-CN' });
  fallback.setDefaultTimeout(30_000);
  await observeErrors(fallback);
  await fallback.addInitScript(() => {
    window.Worker = undefined;
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      return type === 'webgl2' ? null : get.call(this, type, ...args);
    };
  });
  await fallback.goto('http://127.0.0.1:' + server.httpServer.address().port);
  await verifyMegastructures(fallback);
  await fallback.close();
  await checkHRDiagram(browser, origin, observeErrors);
  await checkPlanetOrientation(browser, origin);
  assert.deepEqual(errors, []);
  console.log('Verified Talos and Sanctuary Ringworld through production share import and WebGL2 with no external asset requests.');
  console.log('Verified DS-1 and Installation 04 through share import, WebGL2 and forced Canvas 2D, with zero GL or console errors.');
  console.log('Verified unified stack, grid, binder, import, H-R and record dossiers, pole orbit/reset, gestures and mobile controls.');
  console.log('Verified both archive covers, stacked tray openings, fictional dossier, bilingual search, specimen PNG, one-click chest claim and GM removal.');
  console.log('Verified stock and persisted thumbnails. One worker/GL context per active document, zero main-thread WebGL contexts, idle frame requests or page errors.');
} finally {
  await browser?.close();
  await server.close();
}
