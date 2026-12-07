import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { runnerImport } from 'vite';

export async function checkPlanetOrientation(browser, origin) {
  const [{ module: { generateBodyFromIdentity } }, { module: { decodeShareCode } }] = await Promise.all([
    runnerImport('./src/core/generator.ts', { configFile: false }),
    runnerImport('./src/core/shareCode.ts', { configFile: false }),
  ]);
  const fromCode = code => {
    const decoded = decodeShareCode(code);
    assert.ok(decoded.ok);
    return generateBodyFromIdentity(decoded.data);
  };
  const files = await readdir(new URL('../dist-web/assets/', import.meta.url));
  const moduleName = files.find(name => /^shaderRenderer-.*\.js$/.test(name));
  assert.ok(moduleName);
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });
  try {
    for (const code of ['20V8V-7W4AZ-GD7PK-G0000-00DKY', '21ZBV-VP415-34KSM-G0000-01Y3A',
      '20F7B-9PD0P-30QPC-G0000-00N2J', '20NVF-0E6JS-7369Q-00000-00M7A']) {
      const body = fromCode(code);
      await page.goto(origin + '/?code=' + code);
      const dossier = page.getByRole('dialog', { name: '3D 档案' });
      await dossier.getByRole('heading', { name: body.name.zh, exact: true }).waitFor();
      const text = await dossier.innerText();
      assert.ok(text.includes(body.survival.verdict.zh));
      assert.ok(text.includes(body.atmosphereDetail.summary.zh));
      if (body.biosphere.hasLife) assert.ok(text.includes(body.biosphere.ecologySummary.zh));
      if (body.atmosphereDetail.scaleHeightKm) assert.ok(text.includes('标高 ' + body.atmosphereDetail.scaleHeightKm + ' km'));
      assert.equal(text.includes('未来推演年龄'), Boolean(body.timeSlice.futureProjection));
      const fractions = await dossier.locator('div[title$="%"]').evaluateAll(items => items.map(el => {
        const label = Number(el.title.match(/([\d.]+)%$/)[1]);
        const measured = 100 * el.getBoundingClientRect().width / el.parentElement.getBoundingClientRect().width;
        return Math.abs(measured - label);
      }));
      assert.ok(fractions.every(error => error < 0.03), 'composition bar differs from its displayed percentage');
    }

    // Draw the production shader to an isolated surface with fixed time, seed, light and view.
    const rock = fromCode('21ZBV-VP415-34KSM-G0000-01Y3A').visual;
    const giant = fromCode('20JP7-PM84Z-DNGHP-00000-019S2').visual;
    const blackHole = fromCode('211B7-7CHWX-GDFYB-R0000-00F6A').visual;
    assert.equal(giant.hasRings, true);
    const differences = await page.evaluate(async ({ moduleName, rock, giant, blackHole }) => {
      const { CelestialRenderer } = await import('/assets/' + moduleName);
      const canvas = document.createElement('canvas');
      const renderer = new CelestialRenderer(canvas, location.origin + '/');
      const gl = canvas.getContext('webgl2');
      async function draw(visual) {
        const width = 320, height = 220;
        const frame = { visual, width, height, time: 1.4, yaw: 0.28, pitch: 0.26, zoom: 1, quality: 'live' };
        renderer.draw(frame, await renderer.prepare(frame));
        const pixels = new Uint8Array(width * height * 4);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        return pixels;
      }
      async function difference(original, change) {
        const a = await draw(original), b = await draw({ ...original, ...change });
        let count = 0;
        for (let i = 0; i < a.length; i += 4) {
          if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) count++;
        }
        return count;
      }
      return {
        rock: await difference({ ...rock, axialTilt: 0 }, { axialTilt: Math.PI / 2 }),
        giant: await difference({ ...giant, axialTilt: 0 }, { axialTilt: Math.PI / 2 }),
        ring: await difference({ ...giant, ringTilt: 0 }, { ringTilt: 0.52 }),
        disk: await difference({ ...blackHole, accretionIntensity: 0 }, { accretionIntensity: 1 }),
      };
    }, { moduleName, rock, giant, blackHole });
    for (const [feature, pixels] of Object.entries(differences)) assert.ok(pixels > 500, feature + ' failed to change the rendered image');
    console.log('Verified mobile life, vapor and future dossiers, axial tilt, ring plane and dormant disk in the published renderer.');
  } finally {
    await page.close();
  }
}
