import assert from 'node:assert/strict';
import { runnerImport } from 'vite';

export async function checkHRDiagram(browser, origin, observeErrors) {
  const { module: { SUBTYPES } } = await runnerImport('./src/data/taxonomy.ts', { configFile: false });
  const starSeeds = SUBTYPES.map((s, index) => s.category === 'star' ? index : -1).filter(i => i >= 0);
  // Open a v1 save through the normal migration path. Put the shared Sun last so it
  // remains clickable even when another observation has nearly identical coordinates.
  const cards = [
    ...Array.from({ length: 512 }, (_, i) => ({
      isReal: false, seedHi: starSeeds[i % starSeeds.length], seedLo: i + 1,
      timeSliceIndex: i % 16, source: 'pack', obtainedAt: i + 1,
    })),
    ...Array.from({ length: 80 }, (_, i) => ({
      isReal: false, isFictional: true, seedHi: 0, seedLo: 121 + i,
      timeSliceIndex: 0, source: 'shared', obtainedAt: i + 513,
    })),
    { isReal: true, seedHi: 0, seedLo: 2, timeSliceIndex: 0, source: 'shared', obtainedAt: 593 },
  ];
  for (const mobile of [false, true]) {
    for (const legacy of [false, true]) {
      const viewport = mobile ? { width: 320, height: 568 } : { width: 1440, height: 900 };
      const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile, locale: 'en-US' });
      try {
        await observeErrors(page);
        if (legacy) await page.addInitScript(() => { window.PointerEvent = undefined; });
        const tab = page.getByRole('button', { name: 'H-R Map', exact: true });
        const chart = page.locator('main svg').filter({ has: page.locator('#mainSeqBand') });
        const reset = page.getByRole('button', { name: '100%', exact: true });
        await page.goto(origin);
        await tab.click();
        await page.getByText('Draw any star to permanently illuminate it on the H-R Diagram').waitFor();
        assert.equal(await chart.locator('[data-star-point]').count(), 0);
        await page.evaluate(cards => localStorage.setItem('one_in_10e24_save_v1', JSON.stringify({
          version: 1, level: 1, totalPulls: 512, xp: 0, cards,
        })), cards);
        await page.reload();
        await tab.click();
        await page.getByText('513 Stars', { exact: true }).waitFor();
        assert.equal(await chart.locator('[data-star-point]').count(), 513);
        const original = await chart.getAttribute('viewBox');
        const initialView = page.locator(`main svg[viewBox="${original}"]`);
        const box = await chart.boundingBox();
        const dock = await page.locator('nav').boundingBox();
        assert.ok(box.x >= 0 && box.x + box.width <= viewport.width && box.y + box.height <= dock.y);
        const layout = await page.evaluate(() => {
          const rects = Array.from(document.querySelectorAll('button'), el => el.getBoundingClientRect())
            .filter(r => r.width && r.height);
          const overlap = rects.some((a, i) => rects.slice(i + 1).some(b =>
            a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top));
          return { overlap, overflow: document.documentElement.scrollWidth > innerWidth };
        });
        assert.deepEqual(layout, { overlap: false, overflow: false });
        await page.getByTitle('Zoom in').click();
        await initialView.waitFor({ state: 'hidden' });
        assert.ok((await chart.evaluate(el => el.viewBox.baseVal.width)) < Number(original.split(' ')[2]));
        await page.getByTitle('Zoom out').click();
        await initialView.waitFor();

        const sun = chart.getByRole('button', { name: 'Sun', exact: true });
        const core = sun.locator('circle').last();
        const center = await core.evaluate(el => {
          const r = el.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        });
        if (mobile) {
          const session = await page.context().newCDPSession(page);
          const fingers = distance => [-1, 1].map((side, id) => ({
            id, x: center.x + side * distance, y: center.y,
          }));
          await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(18) });
          await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(36) });
          await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await initialView.waitFor({ state: 'hidden' });
          assert.ok((await chart.evaluate(el => el.viewBox.baseVal.width)) < Number(original.split(' ')[2]) * 0.6);
          await reset.click();
          await initialView.waitFor();
          await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [center] });
          await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: center.x + 40, y: center.y + 12 }] });
          await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await session.detach();
        } else {
          await page.mouse.move(center.x, center.y);
          await page.mouse.down();
          await page.mouse.move(center.x + 48, center.y - 24, { steps: 6 });
          await page.mouse.up();
        }
        await initialView.waitFor({ state: 'hidden' });
        assert.equal(await page.getByRole('dialog').count(), 0, 'gesture opened a star');
        await reset.click();
        await initialView.waitFor();
        if (mobile) await core.tap();
        else await sun.press('Enter');
        const dossier = page.getByRole('dialog', { name: '3D Dossier' });
        await dossier.getByRole('heading', { name: 'Sun', exact: true }).waitFor();
        await dossier.getByText('SHARED', { exact: true }).waitFor();
      } finally { await page.close(); }
    }
  }
  console.log('Verified H-R at 1440x900 and 320x568, empty and 593-card saves (513 stars), pointer and legacy gestures, reset and shared-star inspection.');
}
