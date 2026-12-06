import { createHash } from 'node:crypto';
import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = path.join(root, 'src/assets/pack-covers');
const manifest = path.join(out, 'revision.json');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

async function inputs(dir, extension) {
  return (await readdir(path.join(root, dir), { withFileTypes: true }))
    .filter(entry => entry.isFile() && entry.name.endsWith(extension)).map(entry => dir + '/' + entry.name);
}
const paths = [
  'scripts/packCoverRenderer.ts', 'src/render/celestial.frag.glsl', 'src/render/shaderRenderer.ts',
  'src/render/renderFrame.ts', 'src/types/celestial.ts', ...await inputs('src/core', '.ts'),
  ...await inputs('src/data', '.ts'), ...await inputs('src/data/fictional', '.ts'), ...await inputs('public/textures/solar', '.webp'),
].sort();
const fingerprints = await Promise.all(paths.map(async name => {
  const bytes = await readFile(path.join(root, name));
  const source = name.endsWith('.webp') ? bytes : bytes.toString('utf8').replace(/\r\n/g, '\n');
  return name + ':' + hash(source);
}));
const revision = hash(fingerprints.join('\n'));
let previous;
try { previous = JSON.parse(await readFile(manifest, 'utf8')); } catch { /* First build. */ }
if (!process.argv.includes('--force') && previous?.revision === revision &&
    Object.keys(previous.files).length === 23 &&
    (await Promise.all(Object.entries(previous.files).map(async ([name, digest]) => {
      try { return hash(await readFile(path.join(out, name))) === digest; } catch { return false; }
    }))).every(Boolean)) {
  console.log('Verified ' + Object.keys(previous.files).length + ' baked pack covers');
} else {
  const { createServer } = await import('vite');
  const { launchChromium } = await import('./chromium.mjs');
  const server = await createServer({ root, configFile: false, optimizeDeps: { entries: ['scripts/packCoverRenderer.ts'] }, server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  let browser;
  try {
    await server.listen();
    const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
    browser = await launchChromium();
    const page = await browser.newPage();
    await page.route(origin + '/__bake', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Pack covers</title>' }));
    await page.goto(origin + '/__bake');
    const images = await page.evaluate(async () => (await import('/scripts/packCoverRenderer.ts')).bakeCovers());
    await mkdir(out, { recursive: true });
    const files = {};
    for (const [name, data] of Object.entries(images)) {
      const bytes = Buffer.from(data, 'base64');
      await writeFile(path.join(out, name), bytes);
      files[name] = hash(bytes);
    }
    await writeFile(manifest, JSON.stringify({ revision, files }, null, 2) + '\n');
    console.log('Baked ' + Object.keys(files).length + ' pack covers');
  } finally {
    await browser?.close();
    await server.close();
  }
}
