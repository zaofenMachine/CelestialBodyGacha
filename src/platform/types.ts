import type { Language } from '../types/celestial';

export type PlatformId = 'heybox' | 'web' | (string & {});

export interface PlatformCapabilities {
  allowRenderWorker: boolean;
  nativeShare: boolean;
  nativeScreenshot: boolean;
  hostStorage: boolean;
  safeArea: boolean;
}

export interface PlatformFeatureFlags {
  thirdPartyFictionalPack: boolean;
}

export interface PlatformConfig {
  id: PlatformId;
  capabilities: PlatformCapabilities;
  createRenderWorker?: () => Worker;
  featureFlags: PlatformFeatureFlags;
  getDefaultLanguage: () => Language;
}
