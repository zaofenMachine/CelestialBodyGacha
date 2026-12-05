import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FOREGROUND_FLUSH_MS,
  GameTelemetryClient,
  HttpBeaconTelemetryTransport,
  TELEMETRY_LOCAL_STORAGE_KEY,
  TELEMETRY_QUEUE_STORAGE_KEY,
  VISITOR_STORAGE_KEY,
  detectAcquisition,
  isValidUuid,
  loadOrCreateVisitorIdentity,
  type TelemetryBatchPayload,
  type TelemetryTransport,
} from '../index';

describe('visitor identity and local-first telemetry SDK', () => {
  const storage = new Map<string, string>();
  const sessStorage = new Map<string, string>();

  beforeEach(() => {
    storage.clear();
    sessStorage.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
      removeItem: (k: string) => storage.delete(k),
    });
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => sessStorage.get(k) ?? null,
      setItem: (k: string, v: string) => sessStorage.set(k, v),
      removeItem: (k: string) => sessStorage.delete(k),
    });
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T12:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('persists a valid anonymous RFC4122 v4 visitor UUID and parses share/UTM attribution', () => {
    const first = loadOrCreateVisitorIdentity();
    expect(isValidUuid(first.visitorId)).toBe(true);
    expect(first.telemetryEnabled).toBe(true);
    expect(loadOrCreateVisitorIdentity().visitorId).toBe(first.visitorId);
    expect(storage.has(VISITOR_STORAGE_KEY)).toBe(true);

    expect(detectAcquisition('?code=2G000-00000-0002M-00000-01EMT', '')).toEqual({
      source: 'share_link',
      referralCode: '2G000-00000-0002M-00000-01EMT',
    });
    expect(detectAcquisition('?utm_source=BiliBili&ref=endfield', '')).toEqual({
      source: 'bilibili',
      referralCode: 'endfield',
    });
    expect(detectAcquisition('', 'https://space.bilibili.com/12345')).toEqual({
      source: 'referrer:space.bilibili.com',
    });
  });

  it('aggregates pulls without sending per-pull requests, flushes once per batch, and exports JSON/CSV', async () => {
    const sent: TelemetryBatchPayload[] = [];
    const mockTransport: TelemetryTransport = {
      mode: 'remote',
      async send(batch) {
        sent.push(batch);
        return true;
      },
    };
    const client = new GameTelemetryClient(mockTransport);
    client.init({ language: 'zh', enabled: true });

    // 10 pulls + dossier + share + feedback must NOT trigger immediate network sends.
    for (let i = 0; i < 10; i++) {
      client.trackPulls('fictional_multiverse', [{
        category: 'terrestrial',
        rarity: i === 0 ? 'UR' : 'SSR',
        isReal: false,
        isFictional: true,
        fictionalCatalogId: 21 + i,
        lifeComplexity: 'technological',
        solvent: 'liquid_water',
      }], 'manual');
    }
    client.trackDossierOpen(true);
    client.trackFavorite(true);
    client.trackShare('png');
    client.trackShaderCompile(18.4);
    client.trackFpsSample(59.5);
    client.trackIdleInterest('very_interested');
    expect(sent).toHaveLength(0);

    vi.advanceTimersByTime(FOREGROUND_FLUSH_MS);
    await client.flush();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      schemaVersion: 1,
      language: 'zh',
      pulls: {
        total: 10,
        manualCount: 10,
        autoCount: 0,
        byPool: { procedural: 0, real: 0, fictional: 10 },
        byRarity: { N: 0, R: 0, SR: 0, SSR: 9, UR: 1 },
      },
      interactions: {
        dossierViews: 1,
        lifeDossierViews: 1,
        favoritesAdded: 1,
        pngExports: 1,
        fictionalPacksOpened: 10,
      },
      feedback: { idleEditionInterest: 'very_interested' },
    });
    expect(isValidUuid(sent[0].batchId)).toBe(true);
    expect(storage.has(TELEMETRY_LOCAL_STORAGE_KEY)).toBe(true);

    const summary = client.getLocalSummary();
    expect(summary.totalPulls).toBe(10);
    expect(summary.idleEditionInterest).toBe('very_interested');
    const csv = client.exportLocalCsv();
    expect(csv).toContain('day_utc,visitor_id');
    expect(csv).toContain(summary.visitorId);
    client.destroy();
  });

  it('respects telemetry opt-out and isolates all remote network failures with bounded retry queue', async () => {
    const client = new GameTelemetryClient();
    expect(client.getMode()).toBe('local');
    client.setEnabled(false);
    expect(client.getMode()).toBe('disabled');
    client.trackPulls('deep_basic', [{
      category: 'star',
      rarity: 'N',
      isReal: false,
      lifeComplexity: 'none',
      solvent: 'none',
    }]);
    await client.flush({ force: true });
    expect(client.getLocalSummary().totalPulls).toBe(0);

    // Remote transport with failing network never throws and caps retry queue at 24.
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network down / quota exceeded')));
    const transport = new HttpBeaconTelemetryTransport('https://example.invalid/v1/telemetry/batch');
    for (let i = 0; i < 30; i++) {
      const ok = await transport.send({
        schemaVersion: 1,
        batchId: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
        sentAt: Date.now(),
        dayUtc: '2026-12-05',
        visitorId: client.getIdentity().visitorId,
        sessionId: client.getSessionId(),
        appVersion: '1.0.0',
        language: 'zh',
        deviceClass: 'desktop',
        acquisitionSource: 'direct',
        durations: { activeForegroundMs: 1000, backgroundIdleMs: 0 },
        pulls: { total: 1, manualCount: 1, autoCount: 0, byPack: {}, byPool: { procedural: 1, real: 0, fictional: 0 }, byRarity: { N: 1, R: 0, SR: 0, SSR: 0, UR: 0 } },
        discoveries: { byCategory: {}, byLifeComplexity: {}, bySolvent: {}, fictionalCollectedIds: [] },
        interactions: { dossierViews: 0, lifeDossierViews: 0, timelineInteractions: 0, favoritesAdded: 0, favoritesRemoved: 0, shares: 0, pngExports: 0, shareImports: 0, marketClaims: 0, chestsClaimed: 0, fictionalPacksAcquired: 0, fictionalPacksOpened: 0 },
        performance: { shaderCompileMsSamples: [], fpsSamples: [], renderErrors: 0, webglContextLost: 0 },
      });
      expect(ok).toBe(false);
    }
    const persistedQueue = JSON.parse(storage.get(TELEMETRY_QUEUE_STORAGE_KEY) || '[]');
    expect(persistedQueue.length).toBeLessThanOrEqual(24);
  });
});
