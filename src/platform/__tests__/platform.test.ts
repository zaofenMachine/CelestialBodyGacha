import { afterEach, describe, expect, it, vi } from 'vitest';
import { platformConfig as active } from '@game-platform';
import { platformConfig as heybox } from '../heybox';
import { platformConfig as web } from '../web';

// The production SDK starts a Host handshake as soon as its module loads.
vi.mock('@heybox/hb-sdk', () => ({
  default: { getHandshakeState: () => ({ status: 'pending' }) },
}));

afterEach(() => vi.unstubAllGlobals());

describe('platform contracts', () => {
  it('selects the standalone adapter for tests', () => {
    expect(active).toBe(web);
  });

  it('declares the Heybox host capabilities', () => {
    expect(heybox.id).toBe('heybox');
    expect(heybox.capabilities).toEqual({
      allowRenderWorker: false, nativeShare: true, nativeScreenshot: true, hostStorage: true, safeArea: true,
    });
    expect(heybox.featureFlags).toEqual({ thirdPartyFictionalPack: true });
    expect(heybox.createRenderWorker).toBeUndefined();
  });

  it('declares the standalone Web capabilities', () => {
    expect(web.id).toBe('web');
    expect(web.capabilities).toEqual({
      allowRenderWorker: true, nativeShare: false, nativeScreenshot: false, hostStorage: false, safeArea: false,
    });
    expect(web.featureFlags).toEqual({ thirdPartyFictionalPack: true });
    expect(web.createRenderWorker).toBeTypeOf('function');
  });
});

describe('first-launch language', () => {
  it.each([
    ['zh-CN', 'zh'], ['zh-TW', 'zh'], ['ZH-Hant', 'zh'], ['en-US', 'en'], ['ja-JP', 'en'],
  ])('resolves Web locale %s to %s', (locale, language) => {
    vi.stubGlobal('navigator', { language: locale });
    expect(web.getDefaultLanguage()).toBe(language);
  });

  it('defaults to Chinese without a navigator', () => {
    vi.stubGlobal('navigator', undefined);
    expect(web.getDefaultLanguage()).toBe('zh');
  });

  it('defaults to Chinese in an English-language Heybox host', () => {
    vi.stubGlobal('navigator', { language: 'en-US' });
    expect(heybox.getDefaultLanguage()).toBe('zh');
  });
});
