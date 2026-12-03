import assert from 'node:assert/strict';
import { preview } from 'vite';
import { launchChromium } from './chromium.mjs';

const server = await preview({ configFile: false, preview: { host: '127.0.0.1', port: 0 } });
let browser;
try {
  browser = await launchChromium();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' });
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, route => route.abort());
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(120000);
  await page.addInitScript(() => {
    window.drawCounts = { mainGL: 0, stack: 0, detail: 0 };
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === 'webgl2') window.drawCounts.mainGL++;
      return getContext.call(this, type, ...args);
    };
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (...args) {
      if (this.canvas.matches('canvas.touch-none')) window.drawCounts[this.canvas.closest('main') ? 'stack' : 'detail']++;
      return draw.apply(this, args);
    };
    const random = Crypto.prototype.getRandomValues;
    let rollSeed = 1530580033;
    Crypto.prototype.getRandomValues = function (array) {
      if (array instanceof Uint32Array && array.length === 1) { array[0] = rollSeed++; return array; }
      return random.call(this, array);
    };
  });
  const button = name => page.getByRole('button', { name, exact: true });
  const dismissLevelUp = async () => {
    if (await button('继续深空观测').isVisible()) await button('继续深空观测').click();
  };
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port);
  await page.waitForFunction(() => document.querySelector('main img')?.naturalWidth === 220);
  await button('星域市场').click();
  await page.waitForFunction(() => {
    const covers = [...document.querySelectorAll('main img')];
    return covers.length > 0 && covers.every(img => img.naturalWidth === 120);
  });
  assert.equal(page.workers().length, 0);
  assert.equal(await page.evaluate(() => window.drawCounts.mainGL), 0);
  await button('观测台').click();
  for (const [i, label] of ['十连巡天', '再来十连巡天'].entries()) {
    await button(label).click();
    await page.waitForFunction(count =>
      JSON.parse(localStorage.getItem('one_in_10e24_save_v1'))?.totalPulls === count, (i + 1) * 10);
    await page.waitForFunction(() => document.querySelectorAll('.card-enter-pop canvas:not(.invisible)').length === 10);
    await dismissLevelUp();
  }
  assert.equal(page.workers().length, 1);
  await page.waitForFunction(async () => {
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open('celestial-thumbnail-cache');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      return await new Promise(resolve => {
        const count = db.transaction('thumbnails').objectStore('thumbnails').count();
        count.onsuccess = () => resolve(count.result >= 20);
      });
    } finally { db.close(); }
  });
  await page.reload();
  await button('天体图鉴').click();
  await page.waitForSelector('main canvas[role=img]:not(.invisible)');
  assert.equal(page.workers().length, 0, 'binder should reuse persisted ten-pull images');
  await button('观测台').click();
  await button('单次观测').click();
  await page.waitForSelector('main canvas.touch-none');
  await dismissLevelUp();
  await page.waitForFunction(() => window.drawCounts.stack >= 3);
  await page.getByRole('button', { name: /查看完整实时/ }).click();
  await page.waitForFunction(() => window.drawCounts.detail >= 3);
  const before = await page.evaluate(() => ({ ...window.drawCounts }));
  await page.waitForFunction(n => window.drawCounts.detail >= n + 3, before.detail);
  assert.equal(await page.evaluate(() => window.drawCounts.stack), before.stack, 'covered stack still drawing');
  await button('Close').click();
  await page.waitForFunction(n => window.drawCounts.stack >= n + 3, before.stack);
  assert.deepEqual(errors, []);
  console.log('Verified static covers, two pulls, persisted binder thumbnails and live-view pause/resume');
} finally {
  await browser?.close();
  await server.close();
}
