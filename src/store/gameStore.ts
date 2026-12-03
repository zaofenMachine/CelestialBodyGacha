import { create } from 'zustand';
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
import { decodeShareCode, encodeShareCode } from '../core/shareCode';
import { TROPHY_DEFINITIONS } from '../data/anomalies';
import { REAL_CATALOG_MAP } from '../data/realCatalog';

const STORAGE_KEY = 'one_in_10e24_save_v1';
const MAX_STORED_CARDS = 1200;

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

interface PersistedSave {
  version: 1;
  language: Language;
  muted: boolean;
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
    hexagonUids: string[];
  };
}

function createInitialPersisted(): PersistedSave {
  return {
    version: 1,
    language: 'zh',
    muted: false,
    level: 1,
    xp: 0,
    xpPips: [],
    pendingChests: 0,
    totalPulls: 0,
    pity: { ...INITIAL_PITY },
    cards: [],
    records: {},
    tray: [
      {
        instanceId: 'starter-solar-1',
        packId: 'market_orion',
        cardCount: 3,
        source: 'starter',
        label: { zh: '启程赠礼 · 猎户座3连包', en: 'Welcome Gift · Orion 3-Pack' },
      },
    ],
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
      hexagonUids: [],
    },
  };
}

function loadPersisted(): PersistedSave {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialPersisted();
    const parsed = JSON.parse(raw) as Partial<PersistedSave>;
    if (!parsed || parsed.version !== 1) return createInitialPersisted();
    const base = createInitialPersisted();
    return {
      ...base,
      ...parsed,
      pity: { ...INITIAL_PITY, ...(parsed.pity ?? {}) },
      stats: { ...base.stats, ...(parsed.stats ?? {}) },
      cards: Array.isArray(parsed.cards) ? parsed.cards : [],
      tray: Array.isArray(parsed.tray) ? parsed.tray : base.tray,
      xpPips: Array.isArray(parsed.xpPips) ? parsed.xpPips : [],
    };
  } catch {
    return createInitialPersisted();
  }
}

function savePersisted(data: PersistedSave): void {
  try {
    // Keep only recent market slots to avoid unbounded growth
    const trimmedClaims: Record<string, string[]> = {};
    const keys = Object.keys(data.claimedMarketClaims).slice(-8);
    for (const k of keys) trimmedClaims[k] = data.claimedMarketClaims[k];
    const compact: PersistedSave = {
      ...data,
      cards: data.cards.slice(0, MAX_STORED_CARDS),
      claimedMarketClaims: trimmedClaims,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function evaluateRecordBreaks(
  body: CelestialBody,
  current: Partial<Record<RecordKey, RecordEntry>>,
  now: number,
): { nextRecords: Partial<Record<RecordKey, RecordEntry>>; broken: RecordKey[] } {
  const next = { ...current };
  const broken: RecordKey[] = [];
  const p = body.physics;

  const check = (key: RecordKey, value: number, better: (v: number, old: number) => boolean) => {
    if (!Number.isFinite(value)) return;
    const prev = next[key];
    if (!prev || better(value, prev.value)) {
      next[key] = {
        key,
        value,
        bodyUid: body.uid,
        bodyName: body.name,
        rarity: body.rarity,
        isReal: body.isReal,
        realCatalogId: body.realCatalogId,
        seedHi: body.seedHi,
        seedLo: body.seedLo,
        timeSliceIndex: body.timeSliceIndex,
        achievedAt: now,
      };
      broken.push(key);
    }
  };

  check('maxMass', p.massKg, (v, o) => v > o);
  check('minRadius', p.radiusKm, (v, o) => v < o && v > 0);
  check('maxTemp', p.surfaceTempK, (v, o) => v > o);
  check('minTemp', p.surfaceTempK, (v, o) => v < o && v > 0);
  check('maxDensity', p.densityGcm3, (v, o) => v > o);
  check('fastestSpin', p.rotationPeriodHours, (v, o) => v < o && v > 0);
  check('highestEsi', p.esi, (v, o) => v > o);
  check('farthestDistance', p.distanceLy, (v, o) => v > o);

  return { nextRecords: next, broken };
}

function computeTrophyValues(state: PersistedSave): Record<string, number> {
  const uniqueUids = new Set<string>();
  const uniqueRealIds = new Set<number>();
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
    subtype_master: uniqueSubtypes.size,
    all_skies: uniqueCategories.size,
    lucky_streak: state.stats.maxSrStreak,
    dust_streak: state.stats.maxNStreak,
    night_watch: state.stats.nightPulls,
    dawn_watch: state.stats.dawnPulls,
    hexagon: state.stats.hexagonUids.length,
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

export interface GameStoreState {
  // Core persisted fields
  language: Language;
  muted: boolean;
  level: number;
  xp: number;
  xpPips: Rarity[];
  pendingChests: number;
  totalPulls: number;
  pity: PityState;
  cards: CompactCardRecord[];
  records: Partial<Record<RecordKey, RecordEntry>>;
  tray: TrayPackItem[];
  claimedMarketClaims: Record<string, string[]>;
  claimedMarketSlots: string[];
  trophyCompletedTiers: Record<string, number>;
  stats: PersistedSave['stats'];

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
  performPull: (packId: PackId, count: number, trayInstanceId?: string | null) => PullOutcomeItem[];
  performNamingPack: (promptText: string) => PullOutcomeItem;
  claimMarketPack: (packId: PackId, cardCount: number, slotKey: string) => boolean;
  openPendingChest: () => TrayPackItem | null;
  toggleFavorite: (uid: string) => void;
  importShareCode: (code: string) => { ok: true; body: CelestialBody; isNew: boolean } | { ok: false; error: string };
  recordShareAction: () => void;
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
    language: s.language,
    muted: s.muted,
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

export function reconstructBodyCached(rec: {
  uid?: string;
  isReal: boolean;
  realCatalogId?: number;
  seedHi: number;
  seedLo: number;
  timeSliceIndex: number;
  customName?: string;
}): CelestialBody {
  const key = `${rec.isReal ? 'R' : 'P'}:${rec.realCatalogId ?? 0}:${rec.seedHi}:${rec.seedLo}:${rec.timeSliceIndex}:${rec.customName ?? ''}`;
  const hit = bodyCache.get(key);
  if (hit) return hit;
  const built = generateBodyFromIdentity({
    isReal: rec.isReal,
    realCatalogId: rec.realCatalogId,
    seedHi: rec.seedHi,
    seedLo: rec.seedLo,
    timeSliceIndex: rec.timeSliceIndex,
    customName: rec.customName,
  });
  if (bodyCache.size > 400) {
    const firstKey = bodyCache.keys().next().value;
    if (firstKey) bodyCache.delete(firstKey);
  }
  bodyCache.set(key, built);
  return built;
}

function processNewBodies(
  state: GameStoreState,
  bodies: CelestialBody[],
  source: CompactCardRecord['source'],
  nextPity: PityState,
  extraTrayRemoveId?: string | null,
  customPrompt?: string,
): { patch: Partial<GameStoreState>; outcomes: PullOutcomeItem[]; newToasts: ToastNotice[]; levelUp: LevelUpSnapshot | null } {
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
    hexagonUids: [...state.stats.hexagonUids],
  };

  const outcomes: PullOutcomeItem[] = [];
  const xpAdditions: Array<{ xp: number; rarity: Rarity }> = [];
  const newToasts: ToastNotice[] = [];

  for (const body of bodies) {
    const isNew = !existingUids.has(body.uid);
    const { nextRecords: updatedRecs, broken } = evaluateRecordBreaks(body, nextRecords, now);
    nextRecords = updatedRecs;

    if (broken.length > 0) {
      nextStats.recordsBrokenCount += broken.length;
    }

    if (isNew) {
      existingUids.add(body.uid);
      nextCards.unshift(bodyToCompact(body, source, customPrompt));
    }

    // Track anomalies & civ sparks
    for (const a of body.anomalies) {
      if (a.isCivilization) {
        if (!nextStats.discoveredCivSparks.includes(a.id)) nextStats.discoveredCivSparks.push(a.id);
      } else {
        if (!nextStats.discoveredAnomalies.includes(a.id)) nextStats.discoveredAnomalies.push(a.id);
      }
    }

    // Check hexagon (all 6 dimensions >= SR)
    const allSr = Object.values(body.dimensions).every((d) => RARITY_ORDER.indexOf(d.rarity) >= 2);
    if (allSr && !nextStats.hexagonUids.includes(body.uid)) {
      nextStats.hexagonUids.push(body.uid);
    }

    // Streaks & clock hooks for survey pulls
    if (source === 'pack' || source === 'market') {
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

    if (source === 'naming' && customPrompt) {
      const norm = customPrompt.trim().toLowerCase();
      if (norm && !nextStats.namingPrompts.includes(norm)) {
        nextStats.namingPrompts.push(norm);
      }
    }

    if (source !== 'shared') {
      xpAdditions.push({ xp: getXpForRarity(body.rarity), rarity: body.rarity });
    }

    outcomes.push({ body, isNew, brokenRecords: broken });
  }

  // Evaluate newly completed trophy tiers
  const provisionalPersisted: PersistedSave = {
    ...extractPersisted(state),
    cards: nextCards,
    records: nextRecords,
    stats: nextStats,
    totalPulls: state.totalPulls + (source === 'shared' ? 0 : bodies.length),
    pity: nextPity,
  };
  const trophyVals = computeTrophyValues(provisionalPersisted);
  const nextTrophyTiers = { ...state.trophyCompletedTiers };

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
      xpAdditions.push({ xp: gainedTiers * def.xpPerTier, rarity: 'SR' });
      newToasts.push({
        id: `trophy-${def.id}-${reached}-${now}`,
        kind: 'trophy',
        rarity: 'SSR',
        text: {
          zh: `解锁奖杯「${def.name.zh}」★${reached} · EXP +${gainedTiers * def.xpPerTier}`,
          en: `Trophy "${def.name.en}" ★${reached} · EXP +${gainedTiers * def.xpPerTier}`,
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

  let nextTray = state.tray;
  let nextSelectedPack = state.selectedPackId;
  let nextActiveTray = state.activeTrayInstanceId;

  if (extraTrayRemoveId) {
    nextTray = state.tray.filter((t) => t.instanceId !== extraTrayRemoveId);
    if (state.activeTrayInstanceId === extraTrayRemoveId) {
      nextActiveTray = null;
      nextSelectedPack = 'deep_basic';
    }
  }

  // Highest rarity toast for pull XP
  if (bodies.length > 0 && source !== 'shared') {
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

  const levelUp: LevelUpSnapshot | null =
    nextLevel > state.level
      ? { fromLevel: state.level, toLevel: nextLevel, chestsAwarded: chestsGained }
      : null;

  return {
    patch: {
      level: nextLevel,
      xp: nextXp,
      xpPips: nextPips,
      pendingChests: state.pendingChests + chestsGained,
      totalPulls: provisionalPersisted.totalPulls,
      pity: nextPity,
      cards: nextCards.slice(0, MAX_STORED_CARDS),
      records: nextRecords,
      tray: nextTray,
      selectedPackId: nextSelectedPack,
      activeTrayInstanceId: nextActiveTray,
      trophyCompletedTiers: nextTrophyTiers,
      stats: nextStats,
      levelUpModal: levelUp ?? state.levelUpModal,
    },
    outcomes,
    newToasts,
    levelUp,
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
    savePersisted(extractPersisted(get()));
  },

  toggleMute: () => {
    set((s) => ({ muted: !s.muted }));
    savePersisted(extractPersisted(get()));
  },

  setActiveTab: (activeTab) => set({ activeTab }),

  selectPack: (packId, trayInstanceId = null) =>
    set({ selectedPackId: packId, activeTrayInstanceId: trayInstanceId }),

  openCardDetail: (body, source = 'pack') => set({ selectedCard: body, selectedCardSource: source }),

  openCardByCompact: (rec) => {
    const body = reconstructBodyCached(rec);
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

  performPull: (packId, count, trayInstanceId = null) => {
    const state = get();
    const pack = PACK_CATALOG[packId];
    // For tray specialty packs (e.g. market packs), allow opening even if level < unlockLevel
    const effectiveLevel = Math.max(state.level, pack.unlockLevel);
    const { bodies, nextPity } = rollPack(packId, count, effectiveLevel, state.pity);
    const source: CompactCardRecord['source'] = pack.isMarketOnly ? 'market' : 'pack';

    const { patch, outcomes, newToasts } = processNewBodies(
      state,
      bodies,
      source,
      nextPity,
      trayInstanceId,
    );

    set((s) => ({
      ...patch,
      toasts: [...s.toasts.slice(-2), ...newToasts].slice(-4),
    }));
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
      null,
      trimmed || 'Voyager',
    );
    set((s) => ({
      ...patch,
      toasts: [...s.toasts.slice(-2), ...newToasts].slice(-4),
    }));
    savePersisted(extractPersisted(get()));
    return outcomes[0];
  },

  claimMarketPack: (packId, cardCount, slotKey) => {
    const state = get();
    const claimedInSlot = state.claimedMarketClaims[slotKey] ?? [];
    if (claimedInSlot.includes(packId)) return false;

    const instanceId = `mkt-${slotKey}-${packId}-${Date.now()}`;
    const newItem: TrayPackItem = {
      instanceId,
      packId,
      cardCount,
      source: 'market',
    };

    const nextSlots = state.claimedMarketSlots.includes(slotKey)
      ? state.claimedMarketSlots
      : [...state.claimedMarketSlots, slotKey];

    set((s) => ({
      tray: [...s.tray, newItem],
      claimedMarketClaims: {
        ...s.claimedMarketClaims,
        [slotKey]: [...claimedInSlot, packId],
      },
      claimedMarketSlots: nextSlots,
      recentTrayLandingId: instanceId,
      toasts: [
        ...s.toasts.slice(-2),
        {
          id: `mkt-toast-${Date.now()}`,
          kind: 'chest',
          rarity: 'SR',
          text: {
            zh: `已领取「${PACK_CATALOG[packId].name.zh} ×${cardCount}」至卡槽`,
            en: `Claimed "${PACK_CATALOG[packId].name.en} ×${cardCount}" to Tray`,
          },
        },
      ],
    }));

    savePersisted(extractPersisted(get()));
    return true;
  },

  openPendingChest: () => {
    const state = get();
    if (state.pendingChests <= 0) return null;

    // Pick a fun reward pack scaled to player level!
    const rewardPool: PackId[] =
      state.level >= 15
        ? ['legendary_gravwave', 'compact_abyss', 'goldilocks_habitable', 'market_remnant']
        : state.level >= 8
          ? ['goldilocks_habitable', 'deep_rare', 'market_exoplanet', 'market_ancient_giants']
          : state.level >= 3
            ? ['solar_nostalgia', 'deep_rare', 'market_orion', 'market_local_group']
            : ['solar_nostalgia', 'market_orion', 'market_comet_swarm'];

    const chosenPackId = rewardPool[(state.level + state.pendingChests) % rewardPool.length];
    const cardCount = chosenPackId === 'legendary_gravwave' ? 1 : 3;
    const instanceId = `chest-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const rewardItem: TrayPackItem = {
      instanceId,
      packId: chosenPackId,
      cardCount,
      source: 'chest',
      label: {
        zh: `补给箱 · ${PACK_CATALOG[chosenPackId].name.zh}`,
        en: `Supply · ${PACK_CATALOG[chosenPackId].name.en}`,
      },
    };

    set((s) => ({
      pendingChests: Math.max(0, s.pendingChests - 1),
      tray: [...s.tray, rewardItem],
      recentTrayLandingId: instanceId,
      toasts: [
        ...s.toasts.slice(-2),
        {
          id: `chest-${Date.now()}`,
          kind: 'chest',
          rarity: 'SSR',
          text: {
            zh: `开启补给箱！获得「${PACK_CATALOG[chosenPackId].name.zh} ×${cardCount}」`,
            en: `Supply Chest! Received "${PACK_CATALOG[chosenPackId].name.en} ×${cardCount}"`,
          },
        },
      ],
    }));
    savePersisted(extractPersisted(get()));
    return rewardItem;
  },

  toggleFavorite: (uid) => {
    set((s) => ({
      cards: s.cards.map((c) => (c.uid === uid ? { ...c, favorite: !c.favorite } : c)),
    }));
    savePersisted(extractPersisted(get()));
  },

  importShareCode: (code) => {
    const decoded = decodeShareCode(code);
    if (!decoded.ok) {
      return { ok: false, error: decoded.error };
    }
    const body = generateBodyFromIdentity(decoded.data);
    const state = get();
    const nextStats = {
      ...state.stats,
      shareOrImportCount: state.stats.shareOrImportCount + 1,
    };
    const isNew = !state.cards.some((c) => c.uid === body.uid);
    const nextCards = isNew
      ? [bodyToCompact(body, 'shared'), ...state.cards].slice(0, MAX_STORED_CARDS)
      : state.cards;

    set({ cards: nextCards, stats: nextStats });
    savePersisted(extractPersisted(get()));
    return { ok: true, body, isNew };
  },

  recordShareAction: () => {
    set((s) => ({
      stats: { ...s.stats, shareOrImportCount: s.stats.shareOrImportCount + 1 },
    }));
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
        completedTier,
      };
    });
  },

  reconstructBody: (rec) => reconstructBodyCached(rec),

  exportSaveJson: () => JSON.stringify(extractPersisted(get()), null, 2),

  importSaveJson: (jsonStr) => {
    try {
      const parsed = JSON.parse(jsonStr) as Partial<PersistedSave>;
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.cards)) return false;
      const base = createInitialPersisted();
      const merged: PersistedSave = {
        ...base,
        ...parsed,
        pity: { ...INITIAL_PITY, ...(parsed.pity ?? {}) },
        stats: { ...base.stats, ...(parsed.stats ?? {}) },
      };
      set({
        ...merged,
        selectedCard: null,
        levelUpModal: null,
      });
      savePersisted(merged);
      return true;
    } catch {
      return false;
    }
  },

  resetSave: () => {
    const fresh = createInitialPersisted();
    bodyCache.clear();
    localStorage.removeItem(STORAGE_KEY);
    set({
      ...fresh,
      selectedCard: null,
      selectedCardSource: null,
      levelUpModal: null,
      selectedPackId: 'deep_basic',
      activeTrayInstanceId: null,
    });
  },
}));

export { encodeShareCode, getCurrentMarketSlot };
