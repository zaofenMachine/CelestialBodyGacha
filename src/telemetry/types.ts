import type { CelestialCategory, Language, PackId, Rarity } from '../types/celestial';
import type { LifeComplexity, SolventType } from '../types/celestial';

export type DeviceClass = 'mobile' | 'tablet' | 'desktop';
export type TelemetryMode = 'local' | 'remote' | 'disabled';
export type PullInputMode = 'manual' | 'auto';
export type PoolFamily = 'procedural' | 'real' | 'fictional';
export type IdleEditionInterest = 'none' | 'interested' | 'very_interested' | 'not_interested';

export interface VisitorIdentity {
  visitorId: string;
  firstSeenAt: number;
  acquisitionSource: string;
  referralCode?: string;
  telemetryEnabled: boolean;
}

export interface PullBatchMetrics {
  total: number;
  manualCount: number;
  autoCount: number;
  byPack: Partial<Record<PackId | 'naming_pack', number>>;
  byPool: Record<PoolFamily, number>;
  byRarity: Record<Rarity, number>;
}

export interface DiscoveryBatchMetrics {
  byCategory: Partial<Record<CelestialCategory, number>>;
  byLifeComplexity: Partial<Record<LifeComplexity, number>>;
  bySolvent: Partial<Record<SolventType, number>>;
  fictionalCollectedIds: number[];
}

export interface InteractionBatchMetrics {
  dossierViews: number;
  lifeDossierViews: number;
  timelineInteractions: number;
  favoritesAdded: number;
  favoritesRemoved: number;
  shares: number;
  pngExports: number;
  shareImports: number;
  marketClaims: number;
  chestsClaimed: number;
  fictionalPacksAcquired: number;
  fictionalPacksOpened: number;
}

export interface PerformanceBatchMetrics {
  ttiMs?: number;
  shaderCompileMsSamples: number[];
  fpsSamples: number[];
  renderErrors: number;
  webglContextLost: number;
}

export interface TelemetryBatchPayload {
  schemaVersion: 1;
  batchId: string;
  sentAt: number;
  dayUtc: string;
  visitorId: string;
  sessionId: string;
  appVersion: string;
  language: Language;
  deviceClass: DeviceClass;
  acquisitionSource: string;
  referralCode?: string;
  durations: {
    activeForegroundMs: number;
    backgroundIdleMs: number;
  };
  pulls: PullBatchMetrics;
  discoveries: DiscoveryBatchMetrics;
  interactions: InteractionBatchMetrics;
  performance: PerformanceBatchMetrics;
  feedback?: {
    idleEditionInterest: IdleEditionInterest;
  };
}

export interface DailyTelemetryRollup {
  dayUtc: string;
  sessions: number;
  activeForegroundMs: number;
  backgroundIdleMs: number;
  pullsTotal: number;
  manualPulls: number;
  autoPulls: number;
  byPack: Partial<Record<PackId | 'naming_pack', number>>;
  byPool: Record<PoolFamily, number>;
  byRarity: Record<Rarity, number>;
  byCategory: Partial<Record<CelestialCategory, number>>;
  byLifeComplexity: Partial<Record<LifeComplexity, number>>;
  bySolvent: Partial<Record<SolventType, number>>;
  dossierViews: number;
  lifeDossierViews: number;
  timelineInteractions: number;
  favoritesAdded: number;
  shares: number;
  pngExports: number;
  shareImports: number;
  fictionalPacksAcquired: number;
  fictionalPacksOpened: number;
  renderErrors: number;
  webglContextLost: number;
  ttiMs?: number;
  avgShaderCompileMs?: number;
  avgFps?: number;
}

export interface LocalTelemetryStoreData {
  version: 1;
  visitorId: string;
  firstSeenAt: number;
  acquisitionSource: string;
  totalSessions: number;
  totalActiveForegroundMs: number;
  totalBackgroundIdleMs: number;
  totalPulls: number;
  totalBatchesFlushed: number;
  idleEditionInterest: IdleEditionInterest;
  lastFlushedAt: number | null;
  daily: Record<string, DailyTelemetryRollup>;
  recentBatches: TelemetryBatchPayload[];
}

export interface TelemetryTransport {
  readonly mode: TelemetryMode;
  send(batch: TelemetryBatchPayload, options?: { beacon?: boolean }): Promise<boolean>;
}

export interface PullTrackingItem {
  category: CelestialCategory;
  rarity: Rarity;
  isReal: boolean;
  isFictional?: boolean;
  fictionalCatalogId?: number;
  lifeComplexity: LifeComplexity;
  solvent: SolventType;
}

export interface TelemetryClient {
  init(options?: { language?: Language; enabled?: boolean; endpoint?: string }): VisitorIdentity;
  destroy(): void;
  getIdentity(): VisitorIdentity;
  getSessionId(): string;
  getMode(): TelemetryMode;
  setEnabled(enabled: boolean): void;
  setLanguage(lang: Language): void;
  syncIdentity(identity: Partial<VisitorIdentity>): VisitorIdentity;
  trackPulls(packId: PackId | 'naming_pack', items: readonly PullTrackingItem[], mode?: PullInputMode, packsOpened?: number): void;
  trackDossierOpen(hasLife: boolean): void;
  trackTimelineInteract(): void;
  trackFavorite(added: boolean): void;
  trackShare(kind?: 'code' | 'png'): void;
  trackShareImport(): void;
  trackMarketClaim(packId: PackId, quantity?: number): void;
  trackChestClaim(chestCount: number, fictionalPacksGranted: number): void;
  trackIdleInterest(choice: IdleEditionInterest): void;
  trackShaderCompile(durationMs: number): void;
  trackFpsSample(fps: number): void;
  trackRenderError(): void;
  trackWebglContextLost(): void;
  flush(options?: { beacon?: boolean; force?: boolean }): Promise<boolean>;
  getLocalSummary(): LocalTelemetryStoreData;
  exportLocalJson(): string;
  exportLocalCsv(): string;
  clearLocalData(): void;
}
