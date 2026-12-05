import type {
  DailyTelemetryRollup,
  IdleEditionInterest,
  LocalTelemetryStoreData,
  TelemetryBatchPayload,
  VisitorIdentity,
} from './types';

export const TELEMETRY_LOCAL_STORAGE_KEY = 'one_in_10e24_telemetry_v1';
const MAX_DAILY_RETENTION_DAYS = 60;
const MAX_RECENT_BATCHES = 30;

export function utcDayKey(ts = Date.now()): string {
  return new Date(ts).toISOString().slice(0, 10);
}

function emptyDaily(dayUtc: string): DailyTelemetryRollup {
  return {
    dayUtc,
    sessions: 0,
    activeForegroundMs: 0,
    backgroundIdleMs: 0,
    pullsTotal: 0,
    manualPulls: 0,
    autoPulls: 0,
    byPack: {},
    byPool: { procedural: 0, real: 0, fictional: 0 },
    byRarity: { N: 0, R: 0, SR: 0, SSR: 0, UR: 0 },
    byCategory: {},
    byLifeComplexity: {},
    bySolvent: {},
    dossierViews: 0,
    lifeDossierViews: 0,
    timelineInteractions: 0,
    favoritesAdded: 0,
    shares: 0,
    pngExports: 0,
    shareImports: 0,
    fictionalPacksAcquired: 0,
    fictionalPacksOpened: 0,
    renderErrors: 0,
    webglContextLost: 0,
  };
}

export function createEmptyLocalStore(identity: VisitorIdentity): LocalTelemetryStoreData {
  return {
    version: 1,
    visitorId: identity.visitorId,
    firstSeenAt: identity.firstSeenAt,
    acquisitionSource: identity.acquisitionSource,
    totalSessions: 0,
    totalActiveForegroundMs: 0,
    totalBackgroundIdleMs: 0,
    totalPulls: 0,
    totalBatchesFlushed: 0,
    idleEditionInterest: 'none',
    lastFlushedAt: null,
    daily: {},
    recentBatches: [],
  };
}

export function loadLocalTelemetryStore(identity: VisitorIdentity): LocalTelemetryStoreData {
  const base = createEmptyLocalStore(identity);
  try {
    if (typeof localStorage === 'undefined') return base;
    const raw = localStorage.getItem(TELEMETRY_LOCAL_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<LocalTelemetryStoreData>;
    if (!parsed || parsed.version !== 1) return base;
    return {
      ...base,
      ...parsed,
      visitorId: identity.visitorId,
      firstSeenAt: identity.firstSeenAt,
      acquisitionSource: identity.acquisitionSource,
      daily: parsed.daily && typeof parsed.daily === 'object' ? parsed.daily : {},
      recentBatches: Array.isArray(parsed.recentBatches) ? parsed.recentBatches.slice(-MAX_RECENT_BATCHES) : [],
    };
  } catch {
    return base;
  }
}

export function saveLocalTelemetryStore(data: LocalTelemetryStoreData): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const dayKeys = Object.keys(data.daily).sort();
    const prunedDaily: Record<string, DailyTelemetryRollup> = {};
    for (const key of dayKeys.slice(-MAX_DAILY_RETENTION_DAYS)) {
      prunedDaily[key] = data.daily[key];
    }
    const compact: LocalTelemetryStoreData = {
      ...data,
      daily: prunedDaily,
      recentBatches: data.recentBatches.slice(-MAX_RECENT_BATCHES),
    };
    localStorage.setItem(TELEMETRY_LOCAL_STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // Never interrupt gameplay on storage failure
  }
}

function addMapCounts<K extends string>(target: Partial<Record<K, number>>, source: Partial<Record<K, number>>): void {
  for (const [k, v] of Object.entries(source) as Array<[K, number | undefined]>) {
    if (typeof v === 'number' && Number.isFinite(v) && v !== 0) {
      target[k] = (target[k] ?? 0) + v;
    }
  }
}

function mean(values: readonly number[]): number | undefined {
  if (!values.length) return undefined;
  return Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(1));
}

export function recordSessionStart(store: LocalTelemetryStoreData, dayUtc = utcDayKey()): LocalTelemetryStoreData {
  const day = store.daily[dayUtc] ? { ...store.daily[dayUtc] } : emptyDaily(dayUtc);
  day.sessions += 1;
  const next: LocalTelemetryStoreData = {
    ...store,
    totalSessions: store.totalSessions + 1,
    daily: { ...store.daily, [dayUtc]: day },
  };
  saveLocalTelemetryStore(next);
  return next;
}

export function applyBatchToLocalStore(
  store: LocalTelemetryStoreData,
  batch: TelemetryBatchPayload,
): LocalTelemetryStoreData {
  // Idempotent local dedup by batchId
  if (store.recentBatches.some((b) => b.batchId === batch.batchId)) {
    return store;
  }
  const existingDay = store.daily[batch.dayUtc] ?? emptyDaily(batch.dayUtc);
  const day: DailyTelemetryRollup = {
    ...existingDay,
    byPack: { ...existingDay.byPack },
    byPool: { ...existingDay.byPool },
    byRarity: { ...existingDay.byRarity },
    byCategory: { ...existingDay.byCategory },
    byLifeComplexity: { ...existingDay.byLifeComplexity },
    bySolvent: { ...existingDay.bySolvent },
  };

  day.activeForegroundMs += batch.durations.activeForegroundMs;
  day.backgroundIdleMs += batch.durations.backgroundIdleMs;
  day.pullsTotal += batch.pulls.total;
  day.manualPulls += batch.pulls.manualCount;
  day.autoPulls += batch.pulls.autoCount;
  addMapCounts(day.byPack, batch.pulls.byPack);
  addMapCounts(day.byPool, batch.pulls.byPool);
  addMapCounts(day.byRarity, batch.pulls.byRarity);
  addMapCounts(day.byCategory, batch.discoveries.byCategory);
  addMapCounts(day.byLifeComplexity, batch.discoveries.byLifeComplexity);
  addMapCounts(day.bySolvent, batch.discoveries.bySolvent);

  day.dossierViews += batch.interactions.dossierViews;
  day.lifeDossierViews += batch.interactions.lifeDossierViews;
  day.timelineInteractions += batch.interactions.timelineInteractions;
  day.favoritesAdded += batch.interactions.favoritesAdded;
  day.shares += batch.interactions.shares;
  day.pngExports += batch.interactions.pngExports;
  day.shareImports += batch.interactions.shareImports;
  day.fictionalPacksAcquired += batch.interactions.fictionalPacksAcquired;
  day.fictionalPacksOpened += batch.interactions.fictionalPacksOpened;
  day.renderErrors += batch.performance.renderErrors;
  day.webglContextLost += batch.performance.webglContextLost;

  if (batch.performance.ttiMs !== undefined && day.ttiMs === undefined) {
    day.ttiMs = Math.round(batch.performance.ttiMs);
  }
  const compileAvg = mean(batch.performance.shaderCompileMsSamples);
  if (compileAvg !== undefined) {
    day.avgShaderCompileMs = day.avgShaderCompileMs !== undefined
      ? Number(((day.avgShaderCompileMs + compileAvg) / 2).toFixed(1))
      : compileAvg;
  }
  const fpsAvg = mean(batch.performance.fpsSamples);
  if (fpsAvg !== undefined) {
    day.avgFps = day.avgFps !== undefined ? Number(((day.avgFps + fpsAvg) / 2).toFixed(1)) : fpsAvg;
  }

  const nextInterest: IdleEditionInterest = batch.feedback?.idleEditionInterest ?? store.idleEditionInterest;
  const next: LocalTelemetryStoreData = {
    ...store,
    visitorId: batch.visitorId,
    totalActiveForegroundMs: store.totalActiveForegroundMs + batch.durations.activeForegroundMs,
    totalBackgroundIdleMs: store.totalBackgroundIdleMs + batch.durations.backgroundIdleMs,
    totalPulls: store.totalPulls + batch.pulls.total,
    totalBatchesFlushed: store.totalBatchesFlushed + 1,
    idleEditionInterest: nextInterest,
    lastFlushedAt: batch.sentAt,
    daily: { ...store.daily, [batch.dayUtc]: day },
    recentBatches: [...store.recentBatches, batch].slice(-MAX_RECENT_BATCHES),
  };
  saveLocalTelemetryStore(next);
  return next;
}

export function exportLocalTelemetryCsv(data: LocalTelemetryStoreData): string {
  const header = [
    'day_utc',
    'visitor_id',
    'sessions',
    'active_foreground_sec',
    'background_idle_sec',
    'pulls_total',
    'manual_pulls',
    'auto_pulls',
    'pool_procedural',
    'pool_real',
    'pool_fictional',
    'rarity_n',
    'rarity_r',
    'rarity_sr',
    'rarity_ssr',
    'rarity_ur',
    'dossier_views',
    'life_dossier_views',
    'favorites_added',
    'shares',
    'png_exports',
    'share_imports',
    'fictional_packs_acquired',
    'fictional_packs_opened',
    'render_errors',
    'webgl_context_lost',
    'tti_ms',
    'avg_shader_compile_ms',
    'avg_fps',
  ].join(',');

  const rows = Object.values(data.daily)
    .sort((a, b) => a.dayUtc.localeCompare(b.dayUtc))
    .map((d) =>
      [
        d.dayUtc,
        data.visitorId,
        d.sessions,
        Math.round(d.activeForegroundMs / 1000),
        Math.round(d.backgroundIdleMs / 1000),
        d.pullsTotal,
        d.manualPulls,
        d.autoPulls,
        d.byPool.procedural,
        d.byPool.real,
        d.byPool.fictional,
        d.byRarity.N,
        d.byRarity.R,
        d.byRarity.SR,
        d.byRarity.SSR,
        d.byRarity.UR,
        d.dossierViews,
        d.lifeDossierViews,
        d.favoritesAdded,
        d.shares,
        d.pngExports,
        d.shareImports,
        d.fictionalPacksAcquired,
        d.fictionalPacksOpened,
        d.renderErrors,
        d.webglContextLost,
        d.ttiMs ?? '',
        d.avgShaderCompileMs ?? '',
        d.avgFps ?? '',
      ].join(','),
    );
  return [header, ...rows].join('\n');
}
