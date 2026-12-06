import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import cascadeLayers from '@csstools/postcss-cascade-layers';
import logical from 'postcss-logical';
import { miniappManifest } from '@heybox/hb-sdk/vite';

export default defineConfig(({ mode }) => {
  const web = mode === 'web' || mode === 'test';
  return {
    base: './',
    plugins: [react(), tailwindcss(), ...(!web ? [miniappManifest()] : [])],
    css: { postcss: { plugins: [logical(), cascadeLayers()] } },
    resolve: { alias: {
      '@game-platform': fileURLToPath(new URL(web ? './src/platform/web.ts' : './src/platform/heybox.ts', import.meta.url)),
    } },
    build: {
      target: ['chrome64', 'safari12'],
      cssTarget: ['chrome64', 'safari12'],
      outDir: web ? 'dist-web' : 'dist',
      // Older WebViews can load ES modules directly. The fetch-based preload polyfill is
      // unnecessary inside the Heybox sandbox, which disallows fetch for module warming.
      modulePreload: { polyfill: web },
      rolldownOptions: {
        output: {
          assetFileNames: 'assets/[hash][extname]',
        },
      },
    },
    test: { environment: 'node', include: ['src/**/*.test.ts'] },
  };
});
