import type { PlatformConfig } from '../types';

export const platformConfig: PlatformConfig = {
  id: 'heybox',
  capabilities: {
    allowRenderWorker: false,
    nativeShare: true,
    nativeScreenshot: true,
    hostStorage: true,
    safeArea: true,
  },
  featureFlags: { thirdPartyFictionalPack: true },
  getDefaultLanguage: () => 'zh',
};
