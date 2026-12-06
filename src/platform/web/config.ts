import type { PlatformConfig } from '../types';

export const platformConfig: PlatformConfig = {
  id: 'web',
  capabilities: {
    allowRenderWorker: true,
    nativeShare: false,
    nativeScreenshot: false,
    hostStorage: false,
    safeArea: false,
  },
  featureFlags: { thirdPartyFictionalPack: true },
  createRenderWorker: () => new Worker(new URL('../../render/celestial.worker.ts', import.meta.url), { type: 'module' }),
  getDefaultLanguage() {
    return typeof navigator === 'undefined' || /^zh/i.test(navigator.language) ? 'zh' : 'en';
  },
};
