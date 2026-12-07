import { version } from '../../package.json';
import type { DeviceClass, VisitorIdentity } from './types';

export const VISITOR_STORAGE_KEY = 'one_in_10e24_visitor_v1';
export const SESSION_STORAGE_KEY = 'one_in_10e24_session_v1';
export const APP_VERSION: string =
  (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_APP_VERSION?.trim() || version;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export function generateUuid(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
  } catch {
    // Fall through to deterministic-free Math.random RFC4122 v4 fallback.
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function sanitizeSource(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._:/-]/g, '_')
    .slice(0, 64) || 'direct';
}

export function detectDeviceClass(): DeviceClass {
  try {
    if (typeof window === 'undefined') return 'desktop';
    const width = Math.min(window.innerWidth || 1280, window.screen?.width || 1280);
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    if (/ipad|tablet|playbook|silk/i.test(ua) || (coarse && width >= 640 && width <= 1100)) {
      return 'tablet';
    }
    if (/mobi|android|iphone|ipod/i.test(ua) || (coarse && width < 640) || width < 600) {
      return 'mobile';
    }
  } catch {
    // Safe default
  }
  return 'desktop';
}

export function detectAcquisition(search?: string, referrer?: string): { source: string; referralCode?: string } {
  try {
    const query = search ?? (typeof window !== 'undefined' ? window.location.search : '');
    const params = new URLSearchParams(query);
    const utm = params.get('utm_source') || params.get('from') || params.get('channel');
    const ref = params.get('ref');
    const shareCode = params.get('code') || params.get('share');
    if (shareCode && shareCode.trim().length >= 8) {
      return {
        source: utm ? sanitizeSource(utm) : 'share_link',
        referralCode: shareCode.trim().slice(0, 32),
      };
    }
    if (utm) {
      return { source: sanitizeSource(utm), ...(ref ? { referralCode: ref.trim().slice(0, 32) } : {}) };
    }
    if (ref) {
      return { source: sanitizeSource(`ref:${ref}`), referralCode: ref.trim().slice(0, 32) };
    }
    const rawRef = referrer ?? (typeof document !== 'undefined' ? document.referrer : '');
    if (rawRef) {
      try {
        const host = new URL(rawRef).hostname;
        const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
        if (host && host !== currentHost) {
          return { source: sanitizeSource(`referrer:${host}`) };
        }
      } catch {
        // Ignore malformed referrer
      }
    }
  } catch {
    // Safe fallback
  }
  return { source: 'direct' };
}

export function loadOrCreateVisitorIdentity(): VisitorIdentity {
  const detected = detectAcquisition();
  const now = Date.now();
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(VISITOR_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<VisitorIdentity>;
        if (parsed && isValidUuid(parsed.visitorId)) {
          const identity: VisitorIdentity = {
            visitorId: parsed.visitorId,
            firstSeenAt: Number.isFinite(parsed.firstSeenAt) ? parsed.firstSeenAt! : now,
            acquisitionSource: typeof parsed.acquisitionSource === 'string' && parsed.acquisitionSource
              ? sanitizeSource(parsed.acquisitionSource)
              : detected.source,
            ...(parsed.referralCode || detected.referralCode
              ? { referralCode: (parsed.referralCode || detected.referralCode)!.slice(0, 32) }
              : {}),
            telemetryEnabled: parsed.telemetryEnabled !== false,
          };
          saveVisitorIdentity(identity);
          return identity;
        }
      }
    }
  } catch {
    // Fall through and create a fresh anonymous identity
  }
  const created: VisitorIdentity = {
    visitorId: generateUuid(),
    firstSeenAt: now,
    acquisitionSource: detected.source,
    ...(detected.referralCode ? { referralCode: detected.referralCode } : {}),
    telemetryEnabled: true,
  };
  saveVisitorIdentity(created);
  return created;
}

export function saveVisitorIdentity(identity: VisitorIdentity): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(VISITOR_STORAGE_KEY, JSON.stringify(identity));
    }
  } catch {
    // Never interrupt gameplay on storage quota or privacy-mode errors
  }
}

export function loadOrCreateSessionId(now = Date.now()): string {
  const MAX_IDLE_MS = 30 * 60 * 1000;
  try {
    if (typeof sessionStorage !== 'undefined') {
      const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { id?: string; touchedAt?: number };
        if (parsed && isValidUuid(parsed.id) && Number.isFinite(parsed.touchedAt) && now - parsed.touchedAt! < MAX_IDLE_MS) {
          sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ id: parsed.id, touchedAt: now }));
          return parsed.id;
        }
      }
      const fresh = generateUuid();
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ id: fresh, touchedAt: now }));
      return fresh;
    }
  } catch {
    // Session storage disabled in sandbox/private contexts
  }
  return generateUuid();
}

export function touchSessionId(sessionId: string, now = Date.now()): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ id: sessionId, touchedAt: now }));
    }
  } catch {
    // Ignore
  }
}
