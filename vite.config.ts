import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import cascadeLayers from '@csstools/postcss-cascade-layers';
import logical from 'postcss-logical';
import { miniappManifest } from '@heybox/hb-sdk/vite';

const heyboxTarget = { adapter: 'heybox', outDir: 'dist', heyboxManifest: true };
const webTarget = { adapter: 'web', outDir: 'dist-web', heyboxManifest: false };
const targets = new Map([
  ['heybox', heyboxTarget],
  ['web', webTarget],
  ['test', webTarget],
]);

export default defineConfig(({ mode }) => {
  const target = targets.get(mode) ?? heyboxTarget;
  return {
    base: './',
    plugins: [react(), tailwindcss(), ...(target.heyboxManifest ? [miniappManifest()] : [])],
    css: { postcss: { plugins: [logical(), cascadeLayers()] } },
    resolve: { alias: {
      // The same alias resolves the adapter (.ts) and its side-effect-free /config entry.
      '@game-platform': fileURLToPath(new URL(`./src/platform/${target.adapter}`, import.meta.url)),
    } },
    build: {
      target: ['chrome64', 'safari12'],
      cssTarget: ['chrome64', 'safari12'],
      outDir: target.outDir,
      // Older WebViews can load ES modules directly. The fetch-based preload polyfill is
      // unnecessary inside the Heybox sandbox, which disallows fetch for module warming.
      modulePreload: { polyfill: !target.heyboxManifest },
      rolldownOptions: {
        output: {
          assetFileNames: 'assets/[hash][extname]',
        },
      },
    },
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
      // Node 22+ exposes the machine locale. Exercise the browserless default in Node tests.
      execArgv: ['--no-experimental-global-navigator'],
    },
  };
});
