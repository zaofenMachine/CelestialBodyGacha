import { copyWebText } from './clipboard';
import hbSDK, { on } from '@heybox/hb-sdk';
import { useEffect, useState } from 'react';
import { deferHostComparison, getSaveMutation, useSaveHealth } from '../store/gameStore';
import { connectHostStorage } from './hostStorage';
import { captureVisibleCard } from './captureCard';
import type { PlatformSession, StartupPrompts } from './session';
export { platformConfig } from './heybox/config';

const HEYBOX_SAVE_KEY = 'game_save_v1';
const noop = () => {};
let handshakeReady = hbSDK.getHandshakeState().status === 'ready';

function applyWindowSafeInsets(info: {
  windowWidth: number;
  windowHeight: number;
  statusBarHeight: number;
  safeArea: { top: number; right: number; bottom: number; left: number };
}): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const safeTop = Math.max(0, Number.isFinite(info.safeArea?.top) ? info.safeArea.top : 0);
  const statusBar = Math.max(0, Number.isFinite(info.statusBarHeight) ? info.statusBarHeight : 0);
  const safeRight = Math.max(0, info.windowWidth - (info.safeArea?.right ?? info.windowWidth));
  const safeBottom = Math.max(0, info.windowHeight - (info.safeArea?.bottom ?? info.windowHeight));
  const safeLeft = Math.max(0, Number.isFinite(info.safeArea?.left) ? info.safeArea.left : 0);

  // On Heybox mobile, safeArea.top and statusBarHeight both represent the full top chrome
  // (system status bar + top-right capsule bar, e.g. ~80px Android / ~99px iPhone).
  // Place our 32px-tall top-left utility buttons inside the bottom 36px of that band so they
  // align horizontally with the top-right capsule instead of consuming a second header row.
  const topChrome = Math.max(safeTop, statusBar);
  const hasCapsuleInTopChrome = topChrome >= 60;
  const contentTop = hasCapsuleInTopChrome ? topChrome + 4 : topChrome + 44;
  const utilityTop = hasCapsuleInTopChrome ? Math.max(8, topChrome - 36) : topChrome + 8;

  root.style.setProperty('--safe-area-top', `${topChrome}px`);
  root.style.setProperty('--safe-area-right', `${safeRight}px`);
  root.style.setProperty('--safe-area-bottom', `${safeBottom}px`);
  root.style.setProperty('--safe-area-left', `${safeLeft}px`);
  root.style.setProperty('--hb-status-bar-height', `${statusBar}px`);
  root.style.setProperty('--hb-utility-top', `${utilityTop}px`);
  root.style.setProperty('--hb-content-top', `${contentTop}px`);
  root.style.setProperty('--hb-safe-bottom', `${safeBottom}px`);
}

async function syncViewport(): Promise<void> {
  if (!handshakeReady) return;
  try {
    await hbSDK.viewport.setNavigationBarStyle({ foregroundStyle: 'light' });
  } catch {
    // Ignore unsupported host capability
  }
  try {
    const info = await hbSDK.viewport.getWindowInfo();
    applyWindowSafeInsets(info);
  } catch {
    // Ignore unsupported host capability
  }
}

async function waitForHandshake(): Promise<void> {
  let unsubscribe: () => void = noop;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      timeout = setTimeout(() => reject(new Error('Host handshake timed out')), 10000);
      unsubscribe = hbSDK.onHandshakeStateChange(state => {
        if (state.status === 'ready') resolve();
        if (state.status === 'failed') reject(state.error);
      });
    });
  } finally {
    clearTimeout(timeout);
    unsubscribe();
  }
}

export async function initializePlatform(prompts: StartupPrompts): Promise<PlatformSession> {
  const generation = getSaveMutation();
  try {
    await waitForHandshake();
    handshakeReady = true;
  } catch {
    useSaveHealth.setState({ hostFailed: true });
    if (await prompts.unavailable('handshake') === 'local') {
      deferHostComparison();
      return { dispose: noop };
    }
    // A failed handshake is terminal for this SDK instance.
    window.location.reload();
    return new Promise<PlatformSession>(() => {});
  }
  document.documentElement.dataset.heybox = 'true';
  void syncViewport();
  const connection = await connectHostStorage({
    async read() { return (await hbSDK.storage.getStorage({ key: HEYBOX_SAVE_KEY })).data; },
    async write(serialized) { await hbSDK.storage.setStorage({ key: HEYBOX_SAVE_KEY, data: serialized }); },
  }, prompts, generation);

  const flush = () => { void connection?.flush(); };
  const visibility = () => { if (document.visibilityState === 'hidden') flush(); };
  const offHide = on('hide', flush);
  const offShow = on('show', flush);
  window.addEventListener('resize', syncViewport);
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', visibility);
  let incomingCode: string | undefined;
  try {
    const extra = hbSDK.share.getExtra();
    if (extra && typeof extra === 'object') {
      const data = extra as Record<string, unknown>;
      const code = data.code ?? data.share;
      if (typeof code === 'string') incomingCode = code;
    }
  } catch { /* Opening the stage also works without share metadata. */ }
  return {
    incomingCode,
    dispose() {
      offHide();
      offShow();
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', visibility);
      connection?.dispose();
    },
  };
}

export function isHeyboxReady(): boolean {
  return handshakeReady;
}

export function useHeyboxReady(): boolean {
  const [ready, setReady] = useState<boolean>(() => hbSDK.getHandshakeState().status === 'ready');
  useEffect(() => {
    return hbSDK.onHandshakeStateChange((state) => {
      handshakeReady = state.status === 'ready';
      setReady(handshakeReady);
    });
  }, []);
  return ready;
}

export async function copyTextReliable(text: string): Promise<boolean> {
  if (handshakeReady) {
    try {
      await hbSDK.device.setClipboard({ text });
      return true;
    } catch {
      // Fall through to Web Clipboard API
    }
  }
  return copyWebText(text);
}

export async function shareCardToHeybox(options: {
  title: string;
  desc: string;
  shareCode: string;
}): Promise<boolean> {
  if (!handshakeReady) return false;
  try {
    await hbSDK.share.showShareMenu({
      title: options.title,
      desc: options.desc,
      extra: { code: options.shareCode },
    });
    return true;
  } catch {
    return false;
  }
}

export async function screenshotElementToHeybox(canvas: HTMLCanvasElement): Promise<boolean> {
  if (!handshakeReady) return false;
  try {
    await captureVisibleCard(canvas, element => hbSDK.share.screenshotElement({
      element, watermarkTheme: 'dark', saveToAlbum: true, delay: 80,
    }));
    return true;
  } catch {
    return false;
  }
}
