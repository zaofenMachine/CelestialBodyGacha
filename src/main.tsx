// Older WebViews need these built-ins before evaluating the SDK, catalogs or save store.
async function bootstrap() {
  if (typeof globalThis === 'undefined' || typeof structuredClone !== 'function' || typeof AbortController !== 'function' ||
      !Object.hasOwn || !Object.fromEntries || !Array.prototype.flatMap || !Array.prototype.at) {
    await import('./platform/compat');
  }
  await import('./startGame');
}
void bootstrap();
