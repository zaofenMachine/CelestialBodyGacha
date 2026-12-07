import { create } from 'zustand';
import { platformConfig } from '@game-platform/config';
import type {
  CelestialBody,
  CompactCardRecord,
  Language,
  LocalizedText,
  PackId,
  Rarity,
  RecordEntry,
  RecordKey,
  TrayPackItem,
  TrophyProgress,
} from '../types/celestial';
import { RARITY_ORDER } from '../types/celestial';
import {
  INITIAL_PITY,
  PACK_CATALOG,
  getCurrentMarketSlot,
  getXpForRarity,
  getXpRequiredForLevel,
  rollPack,
  type PityState,
} from '../core/gacha';
import { generateBodyFromIdentity, generateNamingPackBody } from '../core/generator';
import { decodeShareCode, encodeShareCode, type BodyIdentity } from '../core/shareCode';
import { TROPHY_DEFINITIONS } from '../data/anomalies';
import { REAL_CATALOG_MAP } from '../data/realCatalog';
import {
  isValidUuid,
  loadOrCreateVisitorIdentity,
  telemetry,
  type IdleEditionInterest,
  type PullInputMode,
  type PullTrackingItem,
} from '../telemetry';
import { FICTIONAL_CATALOG_MAP } from '../data/fictionalCatalog';
import { SUBTYPE_MAP } from '../data/taxonomy';
import { packCards, unpackCards } from './cardArchive';
import { consumeTrayPack, consumeTrayPacks, mergeTray, planTrayBatchOpen, trayPack } from './tray';

const STORAGE_KEY = 'one_in_10e24_save_v1';
const BACKUP_STORAGE_KEY = 'one_in_10e24_save_v1_backup';
export const MAX_PACK_ENERGY = 20;
export const ENERGY_REFILL_MS = 10_000;

export type ActiveTab = 'stage' | 'market' | 'collection' | 'hr' | 'records';

export interface XpPipEntry {
  id: string;
  rarity: Rarity;
}

export interface PullOutcomeItem {
  body: CelestialBody;
  isNew: boolean;
  brokenRecords: RecordKey[];
}

export interface ToastNotice {
  id: string;
  text: LocalizedText;
  rarity?: Rarity;
  kind: 'xp' | 'record' | 'trophy' | 'info' | 'chest';
}

export interface LevelUpSnapshot {
  fromLevel: number;
  toLevel: number;
  chestsAwarded: number;
}

const CATALOG_ENVIRONMENT_VERSION = 3;

interface PersistedSave {
  version: 1;
  catalogEnvironmentVersion: number;
  visitorId: string;
  firstSeenAt: number;
  acquisitionSource: string;
  telemetryEnabled: boolean;
  idleEditionInterest: IdleEditionInterest;
  language: Language;
  muted: boolean;
  packEnergy: number;
  lastEnergyRefillAt: number;
  openedChests: number;
  fictionalStarterGranted: boolean;
  level: number;
  xp: number;
  xpPips: Rarity[];
  pendingChests: number;
  totalPulls: number;
  pity: PityState;
  cards: CompactCardRecord[];
  records: Partial<Record<RecordKey, RecordEntry>>;
  tray: TrayPackItem[];
  claimedMarketClaims: Record<string, string[]>; // slotKey -> claimed packIds
  claimedMarketSlots: string[];
  trophyCompletedTiers: Record<string, number>;
  stats: {
    currentSrStreak: number;
    maxSrStreak: number;
    currentNStreak: number;
    maxNStreak: number;
    nightPulls: number;
    dawnPulls: number;
    recordsBrokenCount: number;
    shareOrImportCount: number;
    namingPrompts: string[];
    urSurveyCount: number;
    discoveredAnomalies: string[];
    discoveredCivSparks: string[];
    exoticOceanUids: string[];
  };
}

const fictionalWelcomePack = () => trayPack('fictional_multiverse', 1, 'starter');

function createInitialPersisted(): PersistedSave {
  const identity = loadOrCreateVisitorIdentity();
  return {
    version: 1,
    catalogEnvironmentVersion: CATALOG_ENVIRONMENT_VERSION,
    visitorId: identity.visitorId,
    firstSeenAt: identity.firstSeenAt,
    acquisitionSource: identity.acquisitionSource,
    telemetryEnabled: identity.telemetryEnabled,
    idleEditionInterest: 'none',
    language: platformConfig.getDefaultLanguage(),
    muted: false,
    packEnergy: MAX_PACK_ENERGY,
    lastEnergyRefillAt: Date.now(),
    openedChests: 0,
    fictionalStarterGranted: true,
    level: 1,
    xp: 0,
    xpPips: [],
    pendingChests: 0,
    totalPulls: 0,
    pity: { ...INITIAL_PITY },
    cards: [],
    records: {},
    tray: mergeTray([
      fictionalWelcomePack(),
      {
        ...trayPack('market_exoplanet', 3, 'starter'),
        label: { zh: '启程赠礼 · 系外凌星三连包', en: 'Welcome Gift · Transit 3-Pack' },
      },
    ]),
    claimedMarketClaims: {},
    claimedMarketSlots: [],
    trophyCompletedTiers: {},
    stats: {
      currentSrStreak: 0,
      maxSrStreak: 0,
      currentNStreak: 0,
      maxNStreak: 0,
      nightPulls: 0,
      dawnPulls: 0,
      recordsBrokenCount: 0,
      shareOrImportCount: 0,
      namingPrompts: [],
      urSurveyCount: 0,
      discoveredAnomalies: [],
      discoveredCivSparks: [],
      exoticOceanUids: [],
    },
  };
}

type EnergyStock = Pick<PersistedSave, 'packEnergy' | 'lastEnergyRefillAt'>;

function refilledStock(stock: EnergyStock, now: number): EnergyStock {
  const { packEnergy, lastEnergyRefillAt } = stock;
  if (now < lastEnergyRefillAt) return { packEnergy, lastEnergyRefillAt: now };
  const ticks = Math.floor((now - lastEnergyRefillAt) / ENERGY_REFILL_MS);
  if (!ticks || packEnergy >= MAX_PACK_ENERGY) return { packEnergy, lastEnergyRefillAt };
  const energy = Math.min(MAX_PACK_ENERGY, packEnergy + ticks);
  return { packEnergy: energy, lastEnergyRefillAt: energy === MAX_PACK_ENERGY ? now : lastEnergyRefillAt + ticks * ENERGY_REFILL_MS };
}

function hasExoticOcean(body: CelestialBody) {
  const solvent = body.oceanDetail.composition[0]?.formula;
  return body.oceanDetail.hasOcean && !!solvent && solvent !== 'H₂O';
}

function needsRarityFloorMigration(c: CompactCardRecord): boolean {
  const idx = RARITY_ORDER.indexOf(c.rarity);
  if (c.isFictional && idx < 3) return true;
  if (c.lifeComplexity && c.lifeComplexity !== 'none' && idx < 2) return true;
  return false;
}

function sanitizeInterest(value: unknown): IdleEditionInterest {
  return value === 'interested' || value === 'very_interested' || value === 'not_interested' ? value : 'none';
}

function toPullTrack(body: CelestialBody): PullTrackingItem {
  return {
    category: body.category,
    rarity: body.rarity,
    isReal: body.isReal,
    isFictional: body.isFictional,
    fictionalCatalogId: body.fictionalCatalogId,
    lifeComplexity: body.biosphere.complexity,
    solvent: body.oceanDetail.hasOcean && !body.biosphere.hasLife && body.visual.supercriticalSheen > 0.2
      ? 'supercritical_ocean'
      : body.biosphere.solvent,
  };
}

function restoreSave(parsed: Partial<PersistedSave> & { gmMode?: unknown }): PersistedSave {
  const base = createInitialPersisted();
  const { gmMode: _removedGm, ...safeParsed } = parsed;
  const legacyRecords: PersistedSave['records'] & { farthestDistance?: unknown } = safeParsed.records ?? {};
  const { farthestDistance: _oldRecord, ...records } = legacyRecords;
  const { hexagon: _oldTier, ...trophyCompletedTiers } = safeParsed.trophyCompletedTiers ?? {};
  const legacyStats: Partial<PersistedSave['stats']> & { hexagonUids?: unknown } = safeParsed.stats ?? {};
  const { hexagonUids: _oldUids, ...stats } = legacyStats;
  const cards = Array.isArray(safeParsed.cards) ? safeParsed.cards : [];
  const grants = Array.isArray(safeParsed.tray) ? safeParsed.tray : base.tray.filter(t => t.packId !== 'fictional_multiverse');
  const visitorId = isValidUuid(safeParsed.visitorId) ? safeParsed.visitorId : base.visitorId;
  const firstSeenAt = Number.isFinite(safeParsed.firstSeenAt) ? safeParsed.firstSeenAt! : base.firstSeenAt;
  const acquisitionSource = typeof safeParsed.acquisitionSource === 'string' && safeParsed.acquisitionSource
    ? safeParsed.acquisitionSource
    : base.acquisitionSource;
  const telemetryEnabled = typeof safeParsed.telemetryEnabled === 'boolean' ? safeParsed.telemetryEnabled : base.telemetryEnabled;
  const idleEditionInterest = sanitizeInterest(safeParsed.idleEditionInterest);
  const restored = {
    ...base, ...safeParsed, records, trophyCompletedTiers, cards,
    visitorId, firstSeenAt, acquisitionSource, telemetryEnabled, idleEditionInterest,
    packEnergy: Number.isFinite(safeParsed.packEnergy) ? Math.min(MAX_PACK_ENERGY, Math.max(0, Math.floor(safeParsed.packEnergy!))) : base.packEnergy,
    lastEnergyRefillAt: Number.isFinite(safeParsed.lastEnergyRefillAt) ? safeParsed.lastEnergyRefillAt! : base.lastEnergyRefillAt,
    pity: { ...base.pity, ...safeParsed.pity },
    stats: { ...base.stats, ...stats },
    tray: mergeTray(safeParsed.fictionalStarterGranted === true ? grants : [...grants, fictionalWelcomePack()]),
    fictionalStarterGranted: true,
    xpPips: Array.isArray(safeParsed.xpPips) ? safeParsed.xpPips : [],
  };
  // Older compact cards have enough identity data to recover historical oceans once.
  if (!Array.isArray(stats.exoticOceanUids)) {
    const exotic = new Set<string>();
    restored.cards = cards.map(card => {
      const body = generateBodyFromIdentity(card);
      if (hasExoticOcean(body)) exotic.add(body.uid);
      if (card.source !== 'shared' && body.oceanDetail.maxDepthKm > (restored.records.deepestOcean?.value ?? 0)) {
        restored.records.deepestOcean = recordEntry('deepestOcean', body.oceanDetail.maxDepthKm, body, card.obtainedAt);
      }
      return { ...card, ...bodyToCompact(body, card.source, card.customName), obtainedAt: card.obtainedAt };
    });
    restored.stats.exoticOceanUids = [...exotic];
  } else if (cards.some(needsRarityFloorMigration)) {
    restored.cards = cards.map(card => {
      if (!needsRarityFloorMigration(card)) return card;
      const body = generateBodyFromIdentity(card);
      return { ...card, rarity: body.rarity, score: body.score };
    });
  }
  const upgradedRecords = { ...restored.records };
  for (const key of Object.keys(upgradedRecords) as RecordKey[]) {
    const rec = upgradedRecords[key];
    if (!rec || typeof rec.seedLo !== 'number') continue;
    const idx = RARITY_ORDER.indexOf(rec.rarity);
    if ((rec.isFictional && idx < 3) || idx < 2) {
      const body = generateBodyFromIdentity(rec);
      if (body.rarity !== rec.rarity) upgradedRecords[key] = { ...rec, rarity: body.rarity };
    }
  }
  restored.records = upgradedRecords;
  if ((safeParsed.catalogEnvironmentVersion ?? 0) < CATALOG_ENVIRONMENT_VERSION) {
    migrateEnvironments(restored);
  }
  return restored;
}

function migrateEnvironments(save: PersistedSave): void {
  const historicalOceans = new Set(save.stats.exoticOceanUids);
  const exotic = new Set<string>();
  let records: PersistedSave['records'] = {};
  // Historical winners can predate the retained collection. Recalculate each from its identity first.
  for (const old of Object.values(save.records)) {
    if (!old || typeof old.seedLo !== 'number') continue;
    const body = generateBodyFromIdentity(old);
    const refreshed = evaluateRecordBreaks(body, {}, old.achievedAt).nextRecords[old.key];
    if (refreshed) records[old.key] = { ...refreshed, bodyName: old.bodyName };
  }
  save.cards = save.cards.map(card => {
    const body = generateBodyFromIdentity(card);
    if (card.source !== 'shared') records = evaluateRecordBreaks(body, records, card.obtainedAt, true).nextRecords;
    if (hasExoticOcean(body)) exotic.add(card.uid);
    historicalOceans.delete(card.uid);
    return { ...card, ...bodyToCompact(body, card.source, card.customName), obtainedAt: card.obtainedAt };
  });
  // Earlier versions retained the discovery UID even when the card left the binder.
  for (const uid of historicalOceans) {
    const match = /^([PRF])-([0-9A-F]{8})([0-9A-F]{8})-(\d{1,2})$/.exec(uid);
    if (!match) continue;
    const identity = { isReal: match[1] === 'R', isFictional: match[1] === 'F',
      seedHi: parseInt(match[2], 16), seedLo: parseInt(match[3], 16), timeSliceIndex: Number(match[4]) };
    if (validIdentity(identity) && hasExoticOcean(generateBodyFromIdentity(identity))) exotic.add(uid);
  }
  save.stats.exoticOceanUids = [...exotic];
  save.records = records;
  save.catalogEnvironmentVersion = CATALOG_ENVIRONMENT_VERSION;
}

export interface GameSaveSnapshot {
  revision: number;
  data: PersistedSave;
  serialized: string;
}

export const useSaveHealth = create(() => ({ localFailed: false, hostFailed: false }));
let currentSnapshot: GameSaveSnapshot | null = null;
let goodPrimary: string | null = null;
let mutation = 0;
type HostSyncHint = 'normal' | 'unverified' | 'reset';
let hostSyncHint: HostSyncHint = 'normal';
export const getHostSyncHint = () => hostSyncHint;
let externalSaveListener: ((snapshot: GameSaveSnapshot, reset: boolean) => void) | null = null;

export function setExternalSaveListener(listener: NonNullable<typeof externalSaveListener>) {
  externalSaveListener = listener;
  return () => { if (externalSaveListener === listener) externalSaveListener = null; };
}
export const getGameSnapshot = () => currentSnapshot;
export const getSaveMutation = () => mutation;

function makeSnapshot(data: PersistedSave, revision: number): GameSaveSnapshot {
  const claims: Record<string, string[]> = {};
  for (const key of Object.keys(data.claimedMarketClaims).slice(-8)) claims[key] = data.claimedMarketClaims[key];
  const serialized = JSON.stringify({ ...data, ...packCards(data.cards), claimedMarketClaims: claims, saveRevision: revision });
  return { data, revision, serialized };
}

export function sameGameProgress(a: GameSaveSnapshot, b: GameSaveSnapshot): boolean {
  return (a.revision === b.revision ? a.serialized : makeSnapshot(a.data, b.revision).serialized) === b.serialized;
}

const uint = (v: number) => Number.isSafeInteger(v) && v >= 0;
const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === 'string');

function validTrayGrant(grant: unknown) {
  if (!object(grant) || typeof grant.packId !== 'string' || !Object.prototype.hasOwnProperty.call(PACK_CATALOG, grant.packId)) return false;
  const positive = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n > 0;
  const validSource = (s: unknown) => s === 'market' || s === 'chest' || s === 'starter';
  if (!positive(grant.cardCount) || !validSource(grant.source) || (grant.quantity !== undefined && !positive(grant.quantity))) return false;
  const count = grant.quantity ?? (Array.isArray(grant.cardQueue) ? grant.cardQueue.length : 1);
  return (grant.cardQueue === undefined || (Array.isArray(grant.cardQueue) && grant.cardQueue.length === count && grant.cardQueue.every(positive))) &&
    (grant.sourceQueue === undefined || (Array.isArray(grant.sourceQueue) && grant.sourceQueue.length === count && grant.sourceQueue.every(validSource)));
}

function validIdentity(c: BodyIdentity): boolean {
  return !!c && typeof c.isReal === 'boolean' && uint(c.seedHi) && c.seedHi <= 0xffffffff &&
    uint(c.seedLo) && c.seedLo <= 0xffffffff && uint(c.timeSliceIndex) && c.timeSliceIndex < 16 &&
    !(c.isReal && c.isFictional) && (!c.isReal || REAL_CATALOG_MAP.has(c.realCatalogId ?? c.seedLo)) &&
    (!c.isFictional || FICTIONAL_CATALOG_MAP.has(c.fictionalCatalogId ?? c.seedLo));
}

// Validate and migrate without applying the candidate or changing the active visitor.
export function decodeGameSnapshot(raw: unknown): GameSaveSnapshot | null {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    // These counters and the card list were present in the original v1 format.
    // A syntactically valid fragment must not be promoted to a fresh, empty game.
    if (!object(parsed) || parsed.version !== 1 || typeof parsed.level !== 'number' || !uint(parsed.level) ||
        parsed.level < 1 || typeof parsed.totalPulls !== 'number' || !uint(parsed.totalPulls) ||
        typeof parsed.xp !== 'number' || !Number.isFinite(parsed.xp) || parsed.xp < 0) return null;
    const { saveRevision = 0, recoveryWrite: _recovery, localSync: _hint, cardArchive, ...payload } = parsed;
    if (typeof saveRevision !== 'number' || !uint(saveRevision) || saveRevision >= Number.MAX_SAFE_INTEGER) return null;
    const cards = unpackCards(payload.cards, cardArchive);
    if (!cards.every(validIdentity)) return null;
    for (const key of ['records', 'stats', 'pity', 'claimedMarketClaims', 'trophyCompletedTiers']) {
      if (payload[key] !== undefined && !object(payload[key])) return null;
    }
    if (payload.tray !== undefined && (!Array.isArray(payload.tray) || !payload.tray.every(validTrayGrant))) return null;
    const data = restoreSave({ ...payload, cards, version: 1 });
    if (!data.cards.every(c => typeof c.uid === 'string' && !!SUBTYPE_MAP[c.subtype] &&
        SUBTYPE_MAP[c.subtype].category === c.category && RARITY_ORDER.includes(c.rarity) &&
        Number.isFinite(c.score) && Number.isFinite(c.obtainedAt) &&
        (c.customName === undefined || typeof c.customName === 'string') && (c.favorite === undefined || typeof c.favorite === 'boolean'))) return null;
    if (!uint(data.level) || data.level < 1 || !uint(data.totalPulls) || !uint(data.pendingChests) ||
        !uint(data.openedChests) || !Number.isFinite(data.xp) || data.xp < 0 ||
        !strings(data.claimedMarketSlots) || !Object.values(data.claimedMarketClaims).every(strings) ||
        !Object.values(data.trophyCompletedTiers).every(uint) || !Object.values(data.pity).every(uint) ||
        !data.xpPips.every(r => RARITY_ORDER.includes(r)) ||
        (data.language !== 'zh' && data.language !== 'en')) return null;
    const { namingPrompts, discoveredAnomalies, discoveredCivSparks, exoticOceanUids, ...counts } = data.stats;
    if (![namingPrompts, discoveredAnomalies, discoveredCivSparks, exoticOceanUids].every(strings) ||
        !Object.values(counts).every(uint)) return null;
    if (!Object.values(data.records).every(r => r && validIdentity(r) && Number.isFinite(r.value) &&
        typeof r.bodyName?.zh === 'string' && typeof r.bodyName.en === 'string')) return null;
    return makeSnapshot(data, saveRevision);
  } catch {
    return null;
  }
}

function getSlot(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function putSlot(key: string, serialized: string): boolean {
  try { localStorage.setItem(key, serialized); return true; } catch { return false; }
}

function writeLocal(snapshot: GameSaveSnapshot, mode: 'rotate' | 'repair' | 'reset' = 'rotate') {
  const previous = getSlot(STORAGE_KEY);
  const localJson = hostSyncHint === 'normal' ? snapshot.serialized :
    JSON.stringify({ ...JSON.parse(snapshot.serialized), localSync: hostSyncHint });
  const primaryOK = putSlot(STORAGE_KEY, localJson);
  let backupOK = true;
  if (!primaryOK) {
    // Only this marker lets a backup supersede a valid legacy primary. An older game
    // can legitimately write a fresh, unversioned primary during a rolling upgrade.
    backupOK = putSlot(BACKUP_STORAGE_KEY, JSON.stringify({ ...JSON.parse(localJson), recoveryWrite: true }));
  } else if (mode === 'reset') {
    backupOK = putSlot(BACKUP_STORAGE_KEY, localJson);
  } else if (mode === 'rotate' && previous && previous !== localJson) {
    if (previous === goodPrimary) {
      backupOK = putSlot(BACKUP_STORAGE_KEY, previous);
    } else {
      const valid = decodeGameSnapshot(previous);
      const existingBackup = decodeGameSnapshot(getSlot(BACKUP_STORAGE_KEY));
      if (valid && valid.revision >= (existingBackup?.revision ?? 0)) backupOK = putSlot(BACKUP_STORAGE_KEY, previous);
    }
  } else if (!previous && !getSlot(BACKUP_STORAGE_KEY)) {
    backupOK = putSlot(BACKUP_STORAGE_KEY, localJson);
  }
  goodPrimary = primaryOK ? localJson : null;
  const failed = !primaryOK || !backupOK;
  if (useSaveHealth.getState().localFailed !== failed) useSaveHealth.setState({ localFailed: failed });
}

function activateSave(snapshot: GameSaveSnapshot): PersistedSave {
  currentSnapshot = snapshot;
  const data = snapshot.data;
  telemetry.syncIdentity({
    visitorId: data.visitorId, firstSeenAt: data.firstSeenAt,
    acquisitionSource: data.acquisitionSource, telemetryEnabled: data.telemetryEnabled,
  });
  return { ...data, ...refilledStock(data, Date.now()) };
}

function loadPersisted(): PersistedSave {
  const raw = getSlot(STORAGE_KEY);
  const primary = decodeGameSnapshot(raw);
  const backupRaw = getSlot(BACKUP_STORAGE_KEY);
  const backup = decodeGameSnapshot(backupRaw);
  const newerBackup = primary && backup && backup.revision > primary.revision &&
    (primary.revision > 0 || JSON.parse(backupRaw!).recoveryWrite === true);
  const chosen = !primary || newerBackup ? backup : primary;
  if (!chosen) {
    if (raw || backupRaw) useSaveHealth.setState({ localFailed: true });
    return createInitialPersisted();
  }
  const chosenRaw = chosen === primary ? raw! : backupRaw!;
  const hint = JSON.parse(chosenRaw).localSync;
  hostSyncHint = hint === 'unverified' || hint === 'reset' ? hint : 'normal';
  if (primary) goodPrimary = raw;
  if (chosen !== primary || chosen.serialized !== raw) writeLocal(chosen, 'repair');
  if (!backup && primary && !putSlot(BACKUP_STORAGE_KEY, goodPrimary ?? chosenRaw)) {
    useSaveHealth.setState({ localFailed: true });
  }
  return activateSave(chosen);
}

function savePersisted(data: PersistedSave, reset = false, floor = 0): void {
  const revision = Math.max(Date.now(), Math.max(currentSnapshot?.revision ?? 0, floor) + 1);
  const snapshot = makeSnapshot(data, revision);
  currentSnapshot = snapshot;
  if (reset) hostSyncHint = 'reset';
  mutation++;
  writeLocal(snapshot, reset ? 'reset' : 'rotate');
  externalSaveListener?.(snapshot, reset);
}

function recordEntry(key: RecordKey, value: number, body: CelestialBody, achievedAt: number): RecordEntry {
  return { key, value, bodyUid: body.uid, bodyName: body.name, rarity: body.rarity, isReal: body.isReal,
    isFictional: body.isFictional, fictionalCatalogId: body.fictionalCatalogId,
    realCatalogId: body.realCatalogId, seedHi: body.seedHi, seedLo: body.seedLo, timeSliceIndex: body.timeSliceIndex, achievedAt };
}

function evaluateRecordBreaks(
  body: CelestialBody,
  current: Partial<Record<RecordKey, RecordEntry>>,
  now: number,
  historical = false,
): { nextRecords: Partial<Record<RecordKey, RecordEntry>>; broken: RecordKey[] } {
  const next = { ...current };
  const broken: RecordKey[] = [];
  const p = body.physics;

  const check = (key: RecordKey, value: number, better: (v: number, old: number) => boolean) => {
    if (!Number.isFinite(value)) return;
    const prev = next[key];
    if (!prev || better(value, prev.value) || (historical && value === prev.value && prev.bodyUid !== body.uid && now < prev.achievedAt)) {
      next[key] = recordEntry(key, value, body, now);
      broken.push(key);
    }
  };

  check('maxMass', p.massKg, (v, o) => v > o);
  check('minRadius', p.radiusKm, (v, o) => v < o && v > 0);
  if (body.category !== 'black_hole' || body.visual.accretionIntensity > 0) {
    check('maxTemp', p.surfaceTempK, (v, o) => v > o);
    check('minTemp', p.surfaceTempK, (v, o) => v < o && v > 0);
  }
  check('maxDensity', p.densityGcm3, (v, o) => v > o);
  if (body.category !== 'black_hole') check('fastestSpin', p.rotationPeriodHours, (v, o) => v < o && v > 0);
  check('highestEsi', p.esi, (v, o) => v > o);
  if (body.oceanDetail.hasOcean && body.oceanDetail.maxDepthKm > 0)
    check('deepestOcean', body.oceanDetail.maxDepthKm, (v, o) => v > o);

  return { nextRecords: next, broken };
}

function computeTrophyValues(state: PersistedSave): Record<string, number> {
  const uniqueUids = new Set<string>();
  const uniqueRealIds = new Set<number>();
  const uniqueFictionalIds = new Set<number>();
  const uniqueSubtypes = new Set<string>();
  const uniqueCategories = new Set<string>();
  const solarRealIds = new Set<number>();
  const lifeSolvents = new Set<string>();
  const nonCarbonUids = new Set<string>();
  const contactUids = new Set<string>();
  const supercriticalUids = new Set<string>();
  const dysonOrL6Uids = new Set<string>();
  let starCount = 0;
  let bhCount = 0;

  for (const c of state.cards) {
    uniqueUids.add(c.uid);
    uniqueSubtypes.add(c.subtype);
    uniqueCategories.add(c.category);
    if (c.isFictional && c.fictionalCatalogId !== undefined) uniqueFictionalIds.add(c.fictionalCatalogId);
    if (c.isReal && c.realCatalogId !== undefined) {
      uniqueRealIds.add(c.realCatalogId);
      const entry = REAL_CATALOG_MAP.get(c.realCatalogId);
      if (entry?.isSolarSystem) solarRealIds.add(c.realCatalogId);
    }
    if (c.category === 'star') starCount++;
    if (c.category === 'black_hole') bhCount++;
    if (c.solvent === 'supercritical_ocean') supercriticalUids.add(c.uid);
    if (c.hasDysonSwarm || c.lifeComplexity === 'transcendent') dysonOrL6Uids.add(c.uid);
    if (c.lifeComplexity && c.lifeComplexity !== 'none') {
      if (c.solvent && c.solvent !== 'none') lifeSolvents.add(c.solvent);
      if (c.biochemistry && c.biochemistry !== 'none' && c.biochemistry !== 'carbon_water') {
        nonCarbonUids.add(c.uid);
      }
      if (
        c.lifeComplexity === 'sapient' ||
        c.lifeComplexity === 'technological' ||
        c.lifeComplexity === 'transcendent'
      ) {
        contactUids.add(c.uid);
      }
    }
  }

  return {
    collector: uniqueUids.size,
    catalog_pilgrim: uniqueRealIds.size,
    multiverse_pilgrim: uniqueFictionalIds.size,
    subtype_master: uniqueSubtypes.size,
    all_skies: uniqueCategories.size,
    lucky_streak: state.stats.maxSrStreak,
    dust_streak: state.stats.maxNStreak,
    night_watch: state.stats.nightPulls,
    dawn_watch: state.stats.dawnPulls,
    exotic_ocean_hunter: state.stats.exoticOceanUids.length,
    life_watch: state.stats.discoveredCivSparks.length,
    record_breaker: state.stats.recordsBrokenCount,
    mail_carrier: state.stats.shareOrImportCount,
    name_giver: state.stats.namingPrompts.length,
    solar_album: solarRealIds.size,
    hr_mapper: starCount,
    horizon: bhCount,
    anomaly_hunter: state.stats.discoveredAnomalies.length,
    sector_regular: state.claimedMarketSlots.length,
    prism: state.stats.urSurveyCount,
    xenobiologist: lifeSolvents.size,
    non_carbon: nonCarbonUids.size,
    first_contact: contactUids.size,
    supercritical_diver: supercriticalUids.size,
    dyson_architect: dysonOrL6Uids.size,
  };
}

function applyXpAndLevels(
  level: number,
  xp: number,
  xpPips: Rarity[],
  additions: Array<{ xp: number; rarity: Rarity }>,
): {
  nextLevel: number;
  nextXp: number;
  nextPips: Rarity[];
  chestsGained: number;
} {
  let curLevel = level;
  let curXp = xp;
  let pips = [...xpPips];
  let chestsGained = 0;

  for (const add of additions) {
    curXp += add.xp;
    const pipCount = Math.max(1, Math.min(add.xp, 6));
    for (let i = 0; i < pipCount; i++) {
      pips.push(add.rarity);
    }
    let req = getXpRequiredForLevel(curLevel);
    while (curXp >= req) {
      curXp -= req;
      curLevel += 1;
      chestsGained += 1;
      pips = pips.slice(-Math.min(curXp, 12));
      req = getXpRequiredForLevel(curLevel);
    }
  }

  const reqNow = getXpRequiredForLevel(curLevel);
  if (pips.length > reqNow) {
    pips = pips.slice(pips.length - reqNow);
  }

  return {
    nextLevel: curLevel,
    nextXp: curXp,
    nextPips: pips,
    chestsGained,
  };
}

function bodyToCompact(body: CelestialBody, source: CompactCardRecord['source'], customName?: string): CompactCardRecord {
  return {
    uid: body.uid,
    isReal: body.isReal,
    realCatalogId: body.realCatalogId,
    isFictional: body.isFictional,
    fictionalCatalogId: body.fictionalCatalogId,
    fictionalWork: body.fictionalWork,
    fictionalMedium: body.fictionalMedium,
    seedHi: body.seedHi,
    seedLo: body.seedLo,
    timeSliceIndex: body.timeSliceIndex,
    rarity: body.rarity,
    subtype: body.subtype,
    category: body.category,
    score: body.score,
    obtainedAt: Date.now(),
    source,
    customName,
    lifeComplexity: body.biosphere.complexity,
    solvent: body.oceanDetail.hasOcean && !body.biosphere.hasLife && body.visual.supercriticalSheen > 0.2
      ? 'supercritical_ocean'
      : body.biosphere.solvent,
    biochemistry: body.biosphere.biochemistry,
    hasDysonSwarm: body.visual.dysonSwarmIntensity > 0.05,
  };
}

export interface GameStoreState extends Omit<PersistedSave, 'version'> {
  // Runtime UI state
  activeTab: ActiveTab;
  selectedPackId: PackId;
  activeTrayInstanceId: string | null;
  selectedCard: CelestialBody | null;
  selectedCardSource: CompactCardRecord['source'] | null;
  levelUpModal: LevelUpSnapshot | null;
  showOddsModal: boolean;
  showNamingModal: boolean;
  shareTarget: CelestialBody | null;
  toasts: ToastNotice[];
  recentTrayLandingId: string | null;

  // Actions
  setLanguage: (lang: Language) => void;
  toggleMute: () => void;
  setTelemetryEnabled: (enabled: boolean) => void;
  setIdleEditionInterest: (choice: IdleEditionInterest) => void;
  syncPackEnergy: (nowMs: number) => void;
  setActiveTab: (tab: ActiveTab) => void;
  selectPack: (packId: PackId, trayInstanceId?: string | null) => void;
  openCardDetail: (body: CelestialBody, source?: CompactCardRecord['source']) => void;
  openCardByCompact: (rec: CompactCardRecord) => void;
  closeCardDetail: () => void;
  setShowOddsModal: (open: boolean) => void;
  setShowNamingModal: (open: boolean) => void;
  dismissLevelUpModal: () => void;
  openShareModal: (body: CelestialBody) => void;
  closeShareModal: () => void;
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<ToastNotice, 'id'>) => void;

  // Gameplay actions
  performPull: (packId: PackId, count: number, trayInstanceId?: string | null, pullMode?: PullInputMode) => PullOutcomeItem[];
  performTrayBatchPull: (packId: PackId, trayInstanceId: string, packCount?: number, pullMode?: PullInputMode) => PullOutcomeItem[];
  performNamingPack: (promptText: string) => PullOutcomeItem;
  claimMarketPack: (packId: PackId, cardCount: number, slotKey: string) => boolean;
  openPendingChest: () => TrayPackItem[];
  toggleFavorite: (uid: string) => void;
  importShareCode: (code: string) => { ok: true; body: CelestialBody; isNew: boolean } | { ok: false; error: string };
  recordShareAction: (kind?: 'code' | 'png') => void;
  getTrophyList: () => TrophyProgress[];
  reconstructBody: (rec: CompactCardRecord) => CelestialBody;
  exportSaveJson: () => string;
  importSaveJson: (jsonStr: string) => boolean;
  resetSave: () => void;
}

const initial = loadPersisted();

function extractPersisted(s: GameStoreState): PersistedSave {
  return {
    version: 1,
    catalogEnvironmentVersion: s.catalogEnvironmentVersion,
    visitorId: s.visitorId,
    firstSeenAt: s.firstSeenAt,
    acquisitionSource: s.acquisitionSource,
    telemetryEnabled: s.telemetryEnabled,
    idleEditionInterest: s.idleEditionInterest,
    language: s.language,
    muted: s.muted,
    packEnergy: s.packEnergy,
    lastEnergyRefillAt: s.lastEnergyRefillAt,
    openedChests: s.openedChests,
    fictionalStarterGranted: s.fictionalStarterGranted,
    level: s.level,
    xp: s.xp,
    xpPips: s.xpPips,
    pendingChests: s.pendingChests,
    totalPulls: s.totalPulls,
    pity: s.pity,
    cards: s.cards,
    records: s.records,
    tray: s.tray,
    claimedMarketClaims: s.claimedMarketClaims,
    claimedMarketSlots: s.claimedMarketSlots,
    trophyCompletedTiers: s.trophyCompletedTiers,
    stats: s.stats,
  };
}

// Lightweight runtime cache for reconstructed CelestialBody objects
const bodyCache = new Map<string, CelestialBody>();

export function reconstructBodyCached(rec: BodyIdentity & { customName?: string }): CelestialBody {
  const key = `${rec.isReal ? 'R' : rec.isFictional ? 'F' : 'P'}:${rec.realCatalogId ?? rec.fictionalCatalogId ?? 0}:${rec.seedHi}:${rec.seedLo}:${rec.timeSliceIndex}:${rec.customName ?? ''}`;
  const hit = bodyCache.get(key);
  if (hit) return hit;
  const built = generateBodyFromIdentity(rec);
  if (bodyCache.size > 400) {
    const firstKey = bodyCache.keys().next().value;
    if (firstKey) bodyCache.delete(firstKey);
  }
  bodyCache.set(key, built);
  return built;
}

function awardProgress(
  state: GameStoreState, progress: Partial<PersistedSave>,
  xpAdditions: Array<{ xp: number; rarity: Rarity }>, newToasts: ToastNotice[], now = Date.now(),
) {
  const trophyVals = computeTrophyValues({ ...extractPersisted(state), ...progress });
  const nextTrophyTiers = { ...state.trophyCompletedTiers };

  let trophyChests = 0;
  for (const def of TROPHY_DEFINITIONS) {
    const val = trophyVals[def.id] ?? 0;
    let reached = 0;
    for (const threshold of def.tiers) {
      if (val >= threshold) reached++;
    }
    const prev = nextTrophyTiers[def.id] ?? 0;
    if (reached > prev) {
      nextTrophyTiers[def.id] = reached;
      const gainedTiers = reached - prev;
      trophyChests += gainedTiers;
      xpAdditions.push({ xp: gainedTiers * def.xpPerTier, rarity: 'SR' });
      newToasts.push({
        id: `trophy-${def.id}-${reached}-${now}`,
        kind: 'trophy',
        rarity: 'SSR',
        text: {
          zh: `解锁奖杯「${def.name.zh}」★${reached} · 补给箱 +${gainedTiers} · EXP +${gainedTiers * def.xpPerTier}`,
          en: `Trophy "${def.name.en}" ★${reached} · Chests +${gainedTiers} · EXP +${gainedTiers * def.xpPerTier}`,
        },
      });
    }
  }

  // Apply XP & level ups
  const { nextLevel, nextXp, nextPips, chestsGained } = applyXpAndLevels(
    state.level,
    state.xp,
    state.xpPips,
    xpAdditions,
  );

  return {
    level: nextLevel, xp: nextXp, xpPips: nextPips, trophyCompletedTiers: nextTrophyTiers,
    pendingChests: state.pendingChests + chestsGained + trophyChests,
    levelUpModal: nextLevel > state.level
      ? { fromLevel: state.level, toLevel: nextLevel, chestsAwarded: chestsGained }
      : state.levelUpModal,
  };
}

function processNewBodies(
  state: GameStoreState,
  bodies: CelestialBody[],
  source: CompactCardRecord['source'] | ReadonlyArray<CompactCardRecord['source']>,
  nextPity: PityState,
  customPrompt?: string,
): { patch: Partial<GameStoreState>; outcomes: PullOutcomeItem[]; newToasts: ToastNotice[] } {
  const now = Date.now();
  const hour = new Date(now).getHours();
  const existingUids = new Set(state.cards.map((c) => c.uid));
  const nextCards = [...state.cards];
  let nextRecords = { ...state.records };
  const nextStats = {
    ...state.stats,
    namingPrompts: [...state.stats.namingPrompts],
    discoveredAnomalies: [...state.stats.discoveredAnomalies],
    discoveredCivSparks: [...state.stats.discoveredCivSparks],
    exoticOceanUids: [...state.stats.exoticOceanUids],
  };

  const outcomes: PullOutcomeItem[] = [];
  const xpAdditions: Array<{ xp: number; rarity: Rarity }> = [];
  const newToasts: ToastNotice[] = [];
  let nonSharedCount = 0;

  for (let i = 0; i < bodies.length; i++) {
    const body = bodies[i];
    const cardSource: CompactCardRecord['source'] = Array.isArray(source) ? (source[i] ?? 'pack') : source;
    const isNew = !existingUids.has(body.uid);
    const { nextRecords: updatedRecs, broken } = evaluateRecordBreaks(body, nextRecords, now);
    nextRecords = updatedRecs;

    if (broken.length > 0) {
      nextStats.recordsBrokenCount += broken.length;
    }

    if (isNew) {
      existingUids.add(body.uid);
      nextCards.unshift(bodyToCompact(body, cardSource, customPrompt));
    }

    // Track anomalies & civ sparks
    for (const a of body.anomalies) {
      if (a.isCivilization) {
        if (!nextStats.discoveredCivSparks.includes(a.id)) nextStats.discoveredCivSparks.push(a.id);
      } else {
        if (!nextStats.discoveredAnomalies.includes(a.id)) nextStats.discoveredAnomalies.push(a.id);
      }
    }

    if (hasExoticOcean(body) && !nextStats.exoticOceanUids.includes(body.uid)) {
      nextStats.exoticOceanUids.push(body.uid);
    }

    // Streaks & clock hooks for survey pulls
    if (cardSource === 'pack' || cardSource === 'market') {
      const rIdx = RARITY_ORDER.indexOf(body.rarity);
      if (rIdx >= 2) {
        nextStats.currentSrStreak += 1;
        nextStats.maxSrStreak = Math.max(nextStats.maxSrStreak, nextStats.currentSrStreak);
      } else {
        nextStats.currentSrStreak = 0;
      }

      if (body.rarity === 'N') {
        nextStats.currentNStreak += 1;
        nextStats.maxNStreak = Math.max(nextStats.maxNStreak, nextStats.currentNStreak);
      } else {
        nextStats.currentNStreak = 0;
      }

      if (body.rarity === 'UR') {
        nextStats.urSurveyCount += 1;
      }

      if (hour >= 0 && hour < 5) nextStats.nightPulls += 1;
      if (hour >= 5 && hour < 8) nextStats.dawnPulls += 1;
    }

    if (cardSource === 'naming' && customPrompt) {
      const norm = customPrompt.trim().toLowerCase();
      if (norm && !nextStats.namingPrompts.includes(norm)) {
        nextStats.namingPrompts.push(norm);
      }
    }

    if (cardSource !== 'shared') {
      xpAdditions.push({ xp: getXpForRarity(body.rarity), rarity: body.rarity });
      nonSharedCount += 1;
    }

    outcomes.push({ body, isNew, brokenRecords: broken });
  }

  const rewards = awardProgress(state, { cards: nextCards, stats: nextStats }, xpAdditions, newToasts, now);

  // Highest rarity toast for pull XP
  if (bodies.length > 0 && nonSharedCount > 0) {
    const totalXpGained = xpAdditions.reduce((acc, x) => acc + x.xp, 0);
    const best = bodies.reduce((a, b) =>
      RARITY_ORDER.indexOf(b.rarity) > RARITY_ORDER.indexOf(a.rarity) ? b : a,
    );
    newToasts.unshift({
      id: `xp-${now}-${Math.random()}`,
      kind: 'xp',
      rarity: best.rarity,
      text: {
        zh: `${best.rarity} 观测完成 · EXP +${totalXpGained}`,
        en: `${best.rarity} Observation · EXP +${totalXpGained}`,
      },
    });
  }

  return {
    patch: {
      ...rewards,
      totalPulls: state.totalPulls + nonSharedCount,
      pity: nextPity,
      cards: nextCards,
      records: nextRecords,
      stats: nextStats,
    },
    outcomes,
    newToasts,
  };
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  ...initial,
  activeTab: 'stage',
  selectedPackId: 'deep_basic',
  activeTrayInstanceId: null,
  selectedCard: null,
  selectedCardSource: null,
  levelUpModal: null,
  showOddsModal: false,
  showNamingModal: false,
  shareTarget: null,
  toasts: [],
  recentTrayLandingId: null,

  setLanguage: (language) => {
    set({ language });
    telemetry.setLanguage(language);
    savePersisted(extractPersisted(get()));
  },

  toggleMute: () => {
    set((s) => ({ muted: !s.muted }));
    savePersisted(extractPersisted(get()));
  },

  setTelemetryEnabled: (telemetryEnabled) => {
    set({ telemetryEnabled });
    telemetry.setEnabled(telemetryEnabled);
    savePersisted(extractPersisted(get()));
  },

  setIdleEditionInterest: (idleEditionInterest) => {
    set({ idleEditionInterest });
    telemetry.trackIdleInterest(idleEditionInterest);
    savePersisted(extractPersisted(get()));
  },

  syncPackEnergy: (now) => {
    if (!Number.isFinite(now)) return;
    const state = get();
    const stock = refilledStock(state, now);
    if (stock.packEnergy === state.packEnergy && stock.lastEnergyRefillAt === state.lastEnergyRefillAt) return;
    set(stock);
    savePersisted(extractPersisted(get()));
  },

  setActiveTab: (activeTab) => set({ activeTab }),

  selectPack: (packId, trayInstanceId = null) => {
    const state = get();
    if (trayInstanceId) {
      if (!state.tray.some(item => item.instanceId === trayInstanceId && item.packId === packId)) return;
    } else if (packId !== 'deep_basic') return;
    set({ selectedPackId: packId, activeTrayInstanceId: trayInstanceId });
  },

  openCardDetail: (body, source = 'pack') => {
    telemetry.trackDossierOpen(body.biosphere.hasLife);
    set({ selectedCard: body, selectedCardSource: source });
  },

  openCardByCompact: (rec) => {
    const body = reconstructBodyCached(rec);
    telemetry.trackDossierOpen(body.biosphere.hasLife);
    set({ selectedCard: body, selectedCardSource: rec.source });
  },

  closeCardDetail: () => set({ selectedCard: null, selectedCardSource: null }),

  setShowOddsModal: (showOddsModal) => set({ showOddsModal }),

  setShowNamingModal: (showNamingModal) => set({ showNamingModal }),

  dismissLevelUpModal: () => set({ levelUpModal: null }),

  openShareModal: (body) => {
    get().recordShareAction();
    set({ shareTarget: body });
  },

  closeShareModal: () => set({ shareTarget: null }),

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  pushToast: (toast) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
  },

  performPull: (packId, count, trayInstanceId = null, pullMode = 'manual') => {
    const state = get();
    const pack = PACK_CATALOG[packId];
    const now = Date.now();
    const stock = refilledStock(state, now);
    const trayItem = state.tray.find(item => item.instanceId === trayInstanceId);
    if (trayInstanceId !== null) {
      if (!trayItem || trayItem.packId !== packId || count !== trayItem.cardCount) return [];
    } else {
      if (!pack || packId !== 'deep_basic' || (count !== 1 && count !== 10) || stock.packEnergy < count) return [];
    }
    const { bodies, nextPity } = rollPack(packId, count, state.level, state.pity, undefined, 'granted');
    if (!trayItem) {
      if (stock.packEnergy === MAX_PACK_ENERGY) stock.lastEnergyRefillAt = now;
      stock.packEnergy -= count;
    }
    const source = trayItem?.source === 'market' || pack.isMarketOnly ? 'market' : 'pack';

    const { patch, outcomes, newToasts } = processNewBodies(
      state,
      bodies,
      source,
      nextPity,
    );

    set((s) => ({
      ...patch,
      ...stock,
      ...(trayItem ? {
        tray: consumeTrayPack(state.tray, trayItem),
        activeTrayInstanceId: trayItem.quantity > 1 ? trayItem.instanceId : null,
        selectedPackId: trayItem.quantity > 1 ? packId : 'deep_basic',
      } : {}),
      toasts: [...s.toasts.slice(-2), ...newToasts].slice(-4),
    }));
    telemetry.trackPulls(packId, bodies.map(toPullTrack), pullMode);
    savePersisted(extractPersisted(get()));
    return outcomes;
  },

  performTrayBatchPull: (packId, trayInstanceId, packCount, pullMode = 'manual') => {
    const state = get();
    const pack = PACK_CATALOG[packId];
    const now = Date.now();
    const stock = refilledStock(state, now);
    const trayItem = state.tray.find(item => item.instanceId === trayInstanceId);
    if (!pack || !trayItem || trayItem.packId !== packId) return [];

    const plan = planTrayBatchOpen(trayItem);
    const packsToOpen = packCount ?? plan.packCount;
    if (!Number.isSafeInteger(packsToOpen) || packsToOpen < 1 || packsToOpen > plan.packCount) {
      return [];
    }

    let currentPity = state.pity;
    const allBodies: CelestialBody[] = [];
    const cardSources: Array<CompactCardRecord['source']> = [];
    for (let i = 0; i < packsToOpen; i++) {
      const countForPack = plan.packCardCounts[i];
      const packSource = plan.packSources[i];
      const cardSource: CompactCardRecord['source'] =
        packSource === 'market' || pack.isMarketOnly ? 'market' : 'pack';
      const { bodies, nextPity } = rollPack(packId, countForPack, state.level, currentPity, undefined, 'granted');
      currentPity = nextPity;
      for (const body of bodies) {
        allBodies.push(body);
        cardSources.push(cardSource);
      }
    }

    const { patch, outcomes, newToasts } = processNewBodies(
      state,
      allBodies,
      cardSources,
      currentPity,
    );
    const nextTray = consumeTrayPacks(state.tray, trayItem, packsToOpen);
    const hasRemaining = nextTray.some(item => item.instanceId === trayItem.instanceId);

    set((s) => ({
      ...patch,
      ...stock,
      tray: nextTray,
      activeTrayInstanceId: hasRemaining ? trayItem.instanceId : null,
      selectedPackId: hasRemaining ? packId : 'deep_basic',
      toasts: [...s.toasts.slice(-2), ...newToasts].slice(-4),
    }));
    telemetry.trackPulls(packId, allBodies.map(toPullTrack), pullMode, packsToOpen);
    savePersisted(extractPersisted(get()));
    return outcomes;
  },

  performNamingPack: (promptText) => {
    const trimmed = promptText.trim();
    const body = generateNamingPackBody(trimmed || 'Voyager');
    const state = get();
    const { patch, outcomes, newToasts } = processNewBodies(
      state,
      [body],
      'naming',
      state.pity,
      trimmed || 'Voyager',
    );
    set((s) => ({
      ...patch,
      toasts: [...s.toasts.slice(-2), ...newToasts].slice(-4),
    }));
    telemetry.trackPulls('naming_pack', [toPullTrack(body)], 'manual');
    savePersisted(extractPersisted(get()));
    return outcomes[0];
  },

  claimMarketPack: (packId, cardCount, slotKey) => {
    const state = get();
    const current = getCurrentMarketSlot();
    if (slotKey !== current.slotKey || !current.packs.some(p => p.id === packId && p.cardCount === cardCount)) return false;
    const claimedInSlot = state.claimedMarketClaims[slotKey] ?? [];
    if (claimedInSlot.includes(packId)) return false;

    const newItem = trayPack(packId, cardCount, 'market');

    const nextSlots = state.claimedMarketSlots.includes(slotKey)
      ? state.claimedMarketSlots
      : [...state.claimedMarketSlots, slotKey];

    const notices: ToastNotice[] = [];
    const rewards = awardProgress(state, { claimedMarketSlots: nextSlots }, [], notices);
    set((s) => ({
      ...rewards,
      tray: mergeTray([...s.tray, newItem]),
      claimedMarketClaims: {
        ...s.claimedMarketClaims,
        [slotKey]: [...claimedInSlot, packId],
      },
      claimedMarketSlots: nextSlots,
      recentTrayLandingId: newItem.instanceId,
      toasts: [
        ...s.toasts.slice(-2),
        {
          id: `mkt-toast-${Date.now()}`,
          kind: 'chest' as const,
          rarity: 'SR' as const,
          text: {
            zh: `已领取「${PACK_CATALOG[packId].name.zh}」1 包（${cardCount} 张）`,
            en: `Added one ${PACK_CATALOG[packId].name.en} pack (${cardCount} ${cardCount === 1 ? 'card' : 'cards'}) to the tray`,
          },
        },
        ...notices,
      ].slice(-4),
    }));

    telemetry.trackMarketClaim(packId, 1);
    savePersisted(extractPersisted(get()));
    return true;
  },

  openPendingChest: () => {
    const state = get();
    const count = Math.floor(state.pendingChests);
    if (count <= 0) return [];
    const sectors: PackId[] = ['market_exoplanet', 'market_orion', 'deep_rare', 'market_local_group',
      'market_remnant', 'market_comet_swarm', 'market_ancient_giants'];
    const items: TrayPackItem[] = [];
    for (let offset = 1; offset <= count; offset++) {
      const number = state.openedChests + offset;
      const primary = sectors[(number - 1) % sectors.length];
      let bonus = sectors[(number + 2) % sectors.length];
      let bonusCount = 3;
      if (number % 5 === 0) {
        bonus = 'fictional_multiverse';
        bonusCount = 1;
      } else if (number % 4 === 3 || number % 20 === 16) {
        // Chest 15 belongs to fiction. Deliver its real bonus on 16 in each 20-chest cycle.
        bonus = 'solar_nostalgia';
        bonusCount = 1;
      } else if (number % 2 === 0) {
        bonus = 'goldilocks_habitable';
        bonusCount = 2;
      } else if (state.level >= 8) {
        bonus = number % 8 === 1 ? 'legendary_gravwave' : 'compact_abyss';
        bonusCount = bonus === 'legendary_gravwave' ? 1 : 2;
      }
      items.push(trayPack(primary, 3 + number % 2, 'chest'), trayPack(bonus, bonusCount, 'chest'));
    }
    const totalOpened = state.openedChests + count;
    const toastText = (() => {
      if (count === 1) {
        const names = (lang: Language) => items.map(item => PACK_CATALOG[item.packId].name[lang] + ' ×' + item.cardCount).join(' + ');
        return { zh: '补给入槽 · ' + names('zh'), en: 'Added to tray · ' + names('en') };
      }
      const highlights: Array<{ zh: string; en: string }> = [];
      for (const id of ['fictional_multiverse', 'solar_nostalgia', 'goldilocks_habitable'] as const) {
        const n = items.filter(item => item.packId === id).length;
        if (n > 0) {
          highlights.push({
            zh: `${PACK_CATALOG[id].name.zh} ×${n}`,
            en: `${PACK_CATALOG[id].name.en} ×${n}`,
          });
        }
      }
      const suffixZh = highlights.length ? `（含 ${highlights.slice(0, 2).map(h => h.zh).join('、')}）` : '';
      const suffixEn = highlights.length ? ` (incl. ${highlights.slice(0, 2).map(h => h.en).join(', ')})` : '';
      return {
        zh: `已一键领取 ${count} 个补给箱 · 共 ${items.length} 包入槽${suffixZh}`,
        en: `Claimed all ${count} chests · ${items.length} packs added${suffixEn}`,
      };
    })();
    set({
      openedChests: totalOpened,
      pendingChests: 0,
      tray: mergeTray([...state.tray, ...items]),
      recentTrayLandingId: items[items.length - 1].instanceId,
      toasts: [...state.toasts.slice(-2), {
        id: 'supply-chest-' + totalOpened,
        kind: 'chest',
        rarity: count >= 3 ? 'UR' : 'SSR',
        text: toastText,
      }],
    });
    telemetry.trackChestClaim(count, items.filter(item => item.packId === 'fictional_multiverse').length);
    savePersisted(extractPersisted(get()));
    return items;
  },

  toggleFavorite: (uid) => {
    let added = false;
    set((s) => ({
      cards: s.cards.map((c) => {
        if (c.uid !== uid) return c;
        added = !c.favorite;
        return { ...c, favorite: added };
      }),
    }));
    telemetry.trackFavorite(added);
    savePersisted(extractPersisted(get()));
  },

  importShareCode: (code) => {
    const decoded = decodeShareCode(code);
    if (!decoded.ok) {
      return { ok: false, error: decoded.error };
    }
    let body: CelestialBody;
    try {
      body = generateBodyFromIdentity(decoded.data);
    } catch (error) {
      if (error instanceof RangeError) return { ok: false, error: 'format' };
      throw error;
    }
    const state = get();
    const nextStats = {
      ...state.stats,
      shareOrImportCount: state.stats.shareOrImportCount + 1,
    };
    const isNew = !state.cards.some((c) => c.uid === body.uid);
    const nextCards = isNew
      ? [bodyToCompact(body, 'shared'), ...state.cards]
      : state.cards;

    if (hasExoticOcean(body) && !nextStats.exoticOceanUids.includes(body.uid))
      nextStats.exoticOceanUids = [...nextStats.exoticOceanUids, body.uid];
    const progress = { cards: nextCards, stats: nextStats };
    const notices: ToastNotice[] = [];
    set({ ...awardProgress(state, progress, [], notices), ...progress, toasts: [...state.toasts, ...notices].slice(-4) });
    telemetry.trackShareImport();
    savePersisted(extractPersisted(get()));
    return { ok: true, body, isNew };
  },

  recordShareAction: (kind = 'code') => {
    const state = get();
    const stats = { ...state.stats, shareOrImportCount: state.stats.shareOrImportCount + 1 };
    const notices: ToastNotice[] = [];
    set({ ...awardProgress(state, { stats }, [], notices), stats, toasts: [...state.toasts, ...notices].slice(-4) });
    telemetry.trackShare(kind);
    savePersisted(extractPersisted(get()));
  },

  getTrophyList: () => {
    const persisted = extractPersisted(get());
    const values = computeTrophyValues(persisted);
    return TROPHY_DEFINITIONS.map((def) => {
      const currentValue = values[def.id] ?? 0;
      let completedTier = 0;
      for (const th of def.tiers) {
        if (currentValue >= th) completedTier++;
      }
      return {
        ...def,
        currentValue,
        completedTier: Math.max(completedTier, persisted.trophyCompletedTiers[def.id] ?? 0),
      };
    });
  },

  reconstructBody: (rec) => reconstructBodyCached(rec),

  exportSaveJson: () => JSON.stringify(extractPersisted(get()), null, 2),

  importSaveJson: (jsonStr) => {
    const snapshot = decodeGameSnapshot(jsonStr);
    if (!snapshot) return false;
    const previousRevision = currentSnapshot?.revision ?? 0;
    const merged = activateSave(snapshot);
    set({ ...merged, selectedPackId: 'deep_basic', activeTrayInstanceId: null,
      recentTrayLandingId: null, selectedCard: null, levelUpModal: null });
    savePersisted(merged, false, previousRevision);
    return true;
  },

  resetSave: () => {
    const fresh = createInitialPersisted();
    bodyCache.clear();
    savePersisted(fresh, true);
    set({
      ...fresh,
      recentTrayLandingId: null,
      selectedCard: null,
      selectedCardSource: null,
      levelUpModal: null,
      selectedPackId: 'deep_basic',
      activeTrayInstanceId: null,
    });
  },
}));

export { encodeShareCode, getCurrentMarketSlot };

/** Startup reconciliation adopts the original revision. A manual import is a new local mutation. */
export function adoptHostSnapshot(snapshot: GameSaveSnapshot) {
  hostSyncHint = 'normal';
  const restored = activateSave(snapshot);
  useGameStore.setState({ ...restored, selectedPackId: 'deep_basic', activeTrayInstanceId: null,
    recentTrayLandingId: null, selectedCard: null, levelUpModal: null });
  writeLocal(snapshot);
}

/** Stamp an explicit conflict choice ahead of both inputs, including a reset made during a read. */
export function checkpointGameSave(floor: number, alternate?: GameSaveSnapshot) {
  savePersisted(extractPersisted(useGameStore.getState()), false, floor);
  if (alternate && goodPrimary && getSlot(STORAGE_KEY) === goodPrimary && !putSlot(BACKUP_STORAGE_KEY, alternate.serialized)) {
    useSaveHealth.setState({ localFailed: true });
  }
  return currentSnapshot!;
}

export function deferHostComparison() {
  if (hostSyncHint !== 'normal') return;
  hostSyncHint = 'unverified';
  if (currentSnapshot) writeLocal(currentSnapshot, 'repair');
}

export function acknowledgeHostSave(snapshot: GameSaveSnapshot) {
  if (hostSyncHint === 'normal' || currentSnapshot?.revision !== snapshot.revision) return;
  hostSyncHint = 'normal';
  writeLocal(currentSnapshot, 'repair');
  const rawBackup = getSlot(BACKUP_STORAGE_KEY);
  if (!rawBackup) return;
  try {
    const { localSync, ...backup } = JSON.parse(rawBackup);
    if (localSync && backup.saveRevision <= snapshot.revision && !putSlot(BACKUP_STORAGE_KEY, JSON.stringify(backup))) {
      useSaveHealth.setState({ localFailed: true });
    }
  } catch { /* Keep an unreadable backup until it can be replaced by a verified snapshot. */ }
}
