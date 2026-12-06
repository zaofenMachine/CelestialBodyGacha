import type { Language, PackId } from '../types/celestial';
import {
  APP_VERSION,
  detectDeviceClass,
  generateUuid,
  isValidUuid,
  loadOrCreateSessionId,
  loadOrCreateVisitorIdentity,
  saveVisitorIdentity,
  touchSessionId,
} from './identity';
import {
  applyBatchToLocalStore,
  createEmptyLocalStore,
  exportLocalTelemetryCsv,
  loadLocalTelemetryStore,
  recordSessionStart,
  saveLocalTelemetryStore,
  utcDayKey,
} from './localStore';
import {
  HttpBeaconTelemetryTransport,
  LocalTelemetryTransport,
  NoopTelemetryTransport,
} from './transport';
import type {
  IdleEditionInterest,
  LocalTelemetryStoreData,
  PullInputMode,
  PullTrackingItem,
  TelemetryBatchPayload,
  TelemetryClient,
  TelemetryMode,
  TelemetryTransport,
  VisitorIdentity,
} from './types';

export const FOREGROUND_FLUSH_MS = 60_000;
export const BACKGROUND_FLUSH_MS = 300_000;
const INTERACTION_IDLE_THRESHOLD_MS = 60_000;
const MAX_SAMPLES_PER_BATCH = 24;

function configuredEndpoint(): string | undefined {
  try {
    const env = (import.meta as { env?: Record<string, string | undefined> }).env;
    if (env?.VITE_TELEMETRY_DISABLED === 'true') return undefined;
    const raw = env?.VITE_TELEMETRY_ENDPOINT?.trim();
    return raw ? raw : undefined;
  } catch {
    return undefined;
  }
}

function createEmptyBatch(
  identity: VisitorIdentity,
  sessionId: string,
  language: Language,
  now = Date.now(),
): TelemetryBatchPayload {
  return {
    schemaVersion: 1,
    batchId: generateUuid(),
    sentAt: now,
    dayUtc: utcDayKey(now),
    visitorId: identity.visitorId,
    sessionId,
    appVersion: APP_VERSION,
    language,
    deviceClass: detectDeviceClass(),
    acquisitionSource: identity.acquisitionSource,
    ...(identity.referralCode ? { referralCode: identity.referralCode } : {}),
    durations: { activeForegroundMs: 0, backgroundIdleMs: 0 },
    pulls: {
      total: 0,
      manualCount: 0,
      autoCount: 0,
      byPack: {},
      byPool: { procedural: 0, real: 0, fictional: 0 },
      byRarity: { N: 0, R: 0, SR: 0, SSR: 0, UR: 0 },
    },
    discoveries: {
      byCategory: {},
      byLifeComplexity: {},
      bySolvent: {},
      fictionalCollectedIds: [],
    },
    interactions: {
      dossierViews: 0,
      lifeDossierViews: 0,
      timelineInteractions: 0,
      favoritesAdded: 0,
      favoritesRemoved: 0,
      shares: 0,
      pngExports: 0,
      shareImports: 0,
      marketClaims: 0,
      chestsClaimed: 0,
      fictionalPacksAcquired: 0,
      fictionalPacksOpened: 0,
    },
    performance: {
      shaderCompileMsSamples: [],
      fpsSamples: [],
      renderErrors: 0,
      webglContextLost: 0,
    },
  };
}

function hasBatchActivity(b: TelemetryBatchPayload): boolean {
  return (
    b.durations.activeForegroundMs >= 1000 ||
    b.durations.backgroundIdleMs >= 1000 ||
    b.pulls.total > 0 ||
    b.interactions.dossierViews > 0 ||
    b.interactions.timelineInteractions > 0 ||
    b.interactions.favoritesAdded > 0 ||
    b.interactions.favoritesRemoved > 0 ||
    b.interactions.shares > 0 ||
    b.interactions.pngExports > 0 ||
    b.interactions.shareImports > 0 ||
    b.interactions.marketClaims > 0 ||
    b.interactions.chestsClaimed > 0 ||
    b.interactions.fictionalPacksAcquired > 0 ||
    b.interactions.fictionalPacksOpened > 0 ||
    b.performance.ttiMs !== undefined ||
    b.performance.shaderCompileMsSamples.length > 0 ||
    b.performance.fpsSamples.length > 0 ||
    b.performance.renderErrors > 0 ||
    b.performance.webglContextLost > 0 ||
    Boolean(b.feedback)
  );
}

export class GameTelemetryClient implements TelemetryClient {
  private identity: VisitorIdentity;
  private sessionId: string;
  private language: Language = 'zh';
  private endpoint?: string;
  private readonly customTransport?: TelemetryTransport;
  private transport: TelemetryTransport;
  private localStore: LocalTelemetryStoreData;
  private batch: TelemetryBatchPayload;
  private initialized = false;
  private lastTickAt = Date.now();
  private lastActivityAt = Date.now();
  private flushTimer: number | null = null;
  private cleanupListeners: Array<() => void> = [];

  constructor(customTransport?: TelemetryTransport) {
    this.identity = loadOrCreateVisitorIdentity();
    this.sessionId = loadOrCreateSessionId();
    this.endpoint = configuredEndpoint();
    this.customTransport = customTransport;
    this.transport = this.resolveTransport();
    this.localStore = loadLocalTelemetryStore(this.identity);
    this.batch = createEmptyBatch(this.identity, this.sessionId, this.language);
  }

  private resolveTransport(): TelemetryTransport {
    if (!this.identity.telemetryEnabled) return new NoopTelemetryTransport();
    if (this.customTransport) return this.customTransport;
    if (this.endpoint) return new HttpBeaconTelemetryTransport(this.endpoint);
    return new LocalTelemetryTransport();
  }

  private scheduleFlush(): void {
    if (typeof window === 'undefined') return;
    if (this.flushTimer !== null) {
      window.clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (!this.identity.telemetryEnabled) return;
    const isHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    const delay = isHidden ? BACKGROUND_FLUSH_MS : FOREGROUND_FLUSH_MS;
    this.flushTimer = window.setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
      this.scheduleFlush();
    }, delay);
  }

  private accumulateDuration(now = Date.now()): void {
    const delta = Math.max(0, Math.min(now - this.lastTickAt, BACKGROUND_FLUSH_MS * 2));
    this.lastTickAt = now;
    if (delta <= 0 || !this.identity.telemetryEnabled) return;
    const isHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    const isForegroundActive = !isHidden && now - this.lastActivityAt <= INTERACTION_IDLE_THRESHOLD_MS;
    if (isForegroundActive) {
      this.batch.durations.activeForegroundMs += delta;
    } else {
      this.batch.durations.backgroundIdleMs += delta;
    }
  }

  private markUserActive(now = Date.now()): void {
    this.accumulateDuration(now);
    this.lastActivityAt = now;
    touchSessionId(this.sessionId, now);
  }

  init(options?: { language?: Language; enabled?: boolean; endpoint?: string }): VisitorIdentity {
    try {
      if (options?.language) this.language = options.language;
      if (options?.endpoint !== undefined) this.endpoint = options.endpoint.trim() || undefined;
      if (options?.enabled !== undefined) {
        this.identity = { ...this.identity, telemetryEnabled: options.enabled };
        saveVisitorIdentity(this.identity);
      }
      this.transport = this.resolveTransport();
      this.batch.language = this.language;
      if (this.initialized) return this.identity;
      this.initialized = true;
      const now = Date.now();
      this.lastTickAt = now;
      this.lastActivityAt = now;

      if (this.identity.telemetryEnabled) {
        this.localStore = recordSessionStart(this.localStore, utcDayKey(now));
        if (typeof performance !== 'undefined' && Number.isFinite(performance.now())) {
          this.batch.performance.ttiMs = Math.round(performance.now());
        }
      }

      if (typeof window !== 'undefined' && typeof document !== 'undefined') {
        const onActivity = () => this.markUserActive();
        const onVisibility = () => {
          this.accumulateDuration();
          if (document.visibilityState === 'hidden') {
            void this.flush({ beacon: true });
          } else {
            this.lastActivityAt = Date.now();
          }
          this.scheduleFlush();
        };
        const onPageHide = () => {
          this.accumulateDuration();
          void this.flush({ beacon: true });
        };

        window.addEventListener('pointerdown', onActivity, { passive: true });
        window.addEventListener('keydown', onActivity, { passive: true });
        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('pagehide', onPageHide);
        this.cleanupListeners.push(
          () => window.removeEventListener('pointerdown', onActivity),
          () => window.removeEventListener('keydown', onActivity),
          () => document.removeEventListener('visibilitychange', onVisibility),
          () => window.removeEventListener('pagehide', onPageHide),
        );
        this.scheduleFlush();
      }
    } catch {
      // Never break app startup
    }
    return this.identity;
  }

  destroy(): void {
    try {
      if (typeof window !== 'undefined' && this.flushTimer !== null) {
        window.clearTimeout(this.flushTimer);
        this.flushTimer = null;
      }
      for (const off of this.cleanupListeners) off();
      this.cleanupListeners = [];
      this.initialized = false;
    } catch {
      // Ignore
    }
  }

  getIdentity(): VisitorIdentity {
    return { ...this.identity };
  }

  getSessionId(): string {
    return this.sessionId;
  }

  getMode(): TelemetryMode {
    return this.transport.mode;
  }

  setEnabled(enabled: boolean): void {
    try {
      if (this.identity.telemetryEnabled === enabled) return;
      if (!enabled) {
        this.accumulateDuration();
      }
      this.identity = { ...this.identity, telemetryEnabled: enabled };
      saveVisitorIdentity(this.identity);
      this.transport = this.resolveTransport();
      if (!enabled) {
        this.batch = createEmptyBatch(this.identity, this.sessionId, this.language);
        if (typeof window !== 'undefined' && this.flushTimer !== null) {
          window.clearTimeout(this.flushTimer);
          this.flushTimer = null;
        }
      } else {
        this.lastTickAt = Date.now();
        this.lastActivityAt = Date.now();
        this.scheduleFlush();
      }
    } catch {
      // Ignore
    }
  }

  setLanguage(lang: Language): void {
    this.language = lang;
    this.batch.language = lang;
  }

  syncIdentity(patch: Partial<VisitorIdentity>): VisitorIdentity {
    try {
      const next: VisitorIdentity = {
        ...this.identity,
        ...(isValidUuid(patch.visitorId) ? { visitorId: patch.visitorId } : {}),
        ...(Number.isFinite(patch.firstSeenAt) ? { firstSeenAt: patch.firstSeenAt! } : {}),
        ...(typeof patch.acquisitionSource === 'string' && patch.acquisitionSource
          ? { acquisitionSource: patch.acquisitionSource }
          : {}),
        ...(typeof patch.referralCode === 'string' && patch.referralCode
          ? { referralCode: patch.referralCode }
          : {}),
        ...(typeof patch.telemetryEnabled === 'boolean' ? { telemetryEnabled: patch.telemetryEnabled } : {}),
      };
      this.identity = next;
      saveVisitorIdentity(next);
      this.transport = this.resolveTransport();
      this.batch.visitorId = next.visitorId;
      this.batch.acquisitionSource = next.acquisitionSource;
      this.localStore = {
        ...this.localStore,
        visitorId: next.visitorId,
        firstSeenAt: next.firstSeenAt,
        acquisitionSource: next.acquisitionSource,
      };
      saveLocalTelemetryStore(this.localStore);
    } catch {
      // Ignore
    }
    return this.getIdentity();
  }

  trackPulls(packId: PackId | 'naming_pack', items: readonly PullTrackingItem[], mode: PullInputMode = 'manual', packsOpened = 1): void {
    if (!this.identity.telemetryEnabled || items.length === 0) return;
    try {
      this.markUserActive();
      const pulls = this.batch.pulls;
      const disc = this.batch.discoveries;
      pulls.total += items.length;
      if (mode === 'auto') pulls.autoCount += items.length;
      else pulls.manualCount += items.length;
      pulls.byPack[packId] = (pulls.byPack[packId] ?? 0) + items.length;
      if (packId === 'fictional_multiverse') {
        this.batch.interactions.fictionalPacksOpened += Math.max(1, Math.floor(packsOpened));
      }

      for (const item of items) {
        const pool = item.isFictional ? 'fictional' : item.isReal ? 'real' : 'procedural';
        pulls.byPool[pool] += 1;
        pulls.byRarity[item.rarity] += 1;
        disc.byCategory[item.category] = (disc.byCategory[item.category] ?? 0) + 1;
        disc.byLifeComplexity[item.lifeComplexity] = (disc.byLifeComplexity[item.lifeComplexity] ?? 0) + 1;
        if (item.solvent !== 'none') {
          disc.bySolvent[item.solvent] = (disc.bySolvent[item.solvent] ?? 0) + 1;
        }
        if (
          item.isFictional &&
          item.fictionalCatalogId !== undefined &&
          !disc.fictionalCollectedIds.includes(item.fictionalCatalogId)
        ) {
          disc.fictionalCollectedIds.push(item.fictionalCatalogId);
        }
      }
    } catch {
      // Ignore
    }
  }

  trackDossierOpen(hasLife: boolean): void {
    if (!this.identity.telemetryEnabled) return;
    try {
      this.markUserActive();
      this.batch.interactions.dossierViews += 1;
      if (hasLife) this.batch.interactions.lifeDossierViews += 1;
    } catch {
      // Ignore
    }
  }

  trackTimelineInteract(): void {
    if (!this.identity.telemetryEnabled) return;
    try {
      this.markUserActive();
      this.batch.interactions.timelineInteractions += 1;
    } catch {
      // Ignore
    }
  }

  trackFavorite(added: boolean): void {
    if (!this.identity.telemetryEnabled) return;
    try {
      this.markUserActive();
      if (added) this.batch.interactions.favoritesAdded += 1;
      else this.batch.interactions.favoritesRemoved += 1;
    } catch {
      // Ignore
    }
  }

  trackShare(kind: 'code' | 'png' = 'code'): void {
    if (!this.identity.telemetryEnabled) return;
    try {
      this.markUserActive();
      if (kind === 'png') this.batch.interactions.pngExports += 1;
      else this.batch.interactions.shares += 1;
    } catch {
      // Ignore
    }
  }

  trackShareImport(): void {
    if (!this.identity.telemetryEnabled) return;
    try {
      this.markUserActive();
      this.batch.interactions.shareImports += 1;
    } catch {
      // Ignore
    }
  }

  trackMarketClaim(packId: PackId, quantity = 1): void {
    if (!this.identity.telemetryEnabled) return;
    try {
      this.markUserActive();
      this.batch.interactions.marketClaims += quantity;
      if (packId === 'fictional_multiverse') {
        this.batch.interactions.fictionalPacksAcquired += quantity;
      }
    } catch {
      // Ignore
    }
  }

  trackChestClaim(chestCount: number, fictionalPacksGranted: number): void {
    if (!this.identity.telemetryEnabled) return;
    try {
      this.markUserActive();
      this.batch.interactions.chestsClaimed += chestCount;
      this.batch.interactions.fictionalPacksAcquired += fictionalPacksGranted;
    } catch {
      // Ignore
    }
  }

  trackIdleInterest(choice: IdleEditionInterest): void {
    if (!this.identity.telemetryEnabled) return;
    try {
      this.markUserActive();
      this.batch.feedback = { idleEditionInterest: choice };
      this.localStore = { ...this.localStore, idleEditionInterest: choice };
      saveLocalTelemetryStore(this.localStore);
    } catch {
      // Ignore
    }
  }

  trackShaderCompile(durationMs: number): void {
    if (!this.identity.telemetryEnabled || !Number.isFinite(durationMs) || durationMs < 0) return;
    try {
      const samples = this.batch.performance.shaderCompileMsSamples;
      if (samples.length < MAX_SAMPLES_PER_BATCH) {
        samples.push(Number(durationMs.toFixed(1)));
      }
    } catch {
      // Ignore
    }
  }

  trackFpsSample(fps: number): void {
    if (!this.identity.telemetryEnabled || !Number.isFinite(fps) || fps <= 0 || fps > 240) return;
    try {
      const samples = this.batch.performance.fpsSamples;
      if (samples.length < MAX_SAMPLES_PER_BATCH) {
        samples.push(Number(fps.toFixed(1)));
      }
    } catch {
      // Ignore
    }
  }

  trackRenderError(): void {
    if (!this.identity.telemetryEnabled) return;
    try {
      this.batch.performance.renderErrors += 1;
    } catch {
      // Ignore
    }
  }

  trackWebglContextLost(): void {
    if (!this.identity.telemetryEnabled) return;
    try {
      this.batch.performance.webglContextLost += 1;
    } catch {
      // Ignore
    }
  }

  async flush(options?: { beacon?: boolean; force?: boolean }): Promise<boolean> {
    if (!this.identity.telemetryEnabled) return true;
    try {
      const now = Date.now();
      this.accumulateDuration(now);
      if (!options?.force && !hasBatchActivity(this.batch)) {
        return true;
      }
      const payload: TelemetryBatchPayload = {
        ...this.batch,
        sentAt: now,
        dayUtc: utcDayKey(now),
      };
      this.batch = createEmptyBatch(this.identity, this.sessionId, this.language, now);
      this.localStore = applyBatchToLocalStore(this.localStore, payload);
      return await this.transport.send(payload, { beacon: options?.beacon });
    } catch {
      return false;
    }
  }

  getLocalSummary(): LocalTelemetryStoreData {
    // Include pending in-memory durations & pulls in read-only live preview without forcing a flush.
    const now = Date.now();
    this.accumulateDuration(now);
    return {
      ...this.localStore,
      totalActiveForegroundMs: this.localStore.totalActiveForegroundMs + this.batch.durations.activeForegroundMs,
      totalBackgroundIdleMs: this.localStore.totalBackgroundIdleMs + this.batch.durations.backgroundIdleMs,
      totalPulls: this.localStore.totalPulls + this.batch.pulls.total,
    };
  }

  exportLocalJson(): string {
    void this.flush();
    return JSON.stringify(this.localStore, null, 2);
  }

  exportLocalCsv(): string {
    void this.flush();
    return exportLocalTelemetryCsv(this.localStore);
  }

  clearLocalData(): void {
    try {
      this.localStore = createEmptyLocalStore(this.identity);
      this.batch = createEmptyBatch(this.identity, this.sessionId, this.language);
      saveLocalTelemetryStore(this.localStore);
    } catch {
      // Ignore
    }
  }
}

export const telemetry: TelemetryClient = new GameTelemetryClient();
