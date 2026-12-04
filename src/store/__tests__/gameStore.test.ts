import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeShareCode } from '../../core/shareCode';
import { generateBodyFromIdentity } from '../../core/generator';
import { FICTIONAL_CATALOG } from '../../data/fictionalCatalog';
import { ENERGY_REFILL_MS, getCurrentMarketSlot, reconstructBodyCached, useGameStore } from '../gameStore';

const state = useGameStore.getState;
const start = 300_000 * 773;
const save = () => JSON.parse(state().exportSaveJson());
const packsInTray = () => state().tray.reduce((n, item) => n + item.quantity, 0);
const storageKey = 'one_in_10e24_save_v1';

beforeEach(() => {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  vi.useFakeTimers();
  vi.setSystemTime(start);
  state().resetSave();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('survey stock and supply chests', () => {
  it('charges only available standard stock, retains partial intervals and refills offline up to the cap', () => {
    expect(state()).toMatchObject({ gmMode: false, packEnergy: 20, pendingChests: 0 });
    expect(state().tray.map(t => [t.packId, t.cardCount, t.quantity])).toEqual([['market_exoplanet', 3, 1], ['fictional_multiverse', 1, 1]]);
    expect(save().fictionalStarterGranted).toBe(true);
    vi.setSystemTime(start + 100_000); // Time spent at the cap cannot be banked.
    const spentAt = Date.now();
    expect(state().performPull('deep_basic', 10)).toHaveLength(10);
    expect(state().performPull('deep_basic', 10)).toHaveLength(10);
    expect(state().performPull('deep_basic', 1)).toHaveLength(0);
    expect(state().performPull('deep_rare', 10)).toHaveLength(0);
    vi.setSystemTime(spentAt + ENERGY_REFILL_MS - 1);
    state().syncPackEnergy(Date.now());
    expect(state().packEnergy).toBe(0);
    vi.setSystemTime(spentAt + 2 * ENERGY_REFILL_MS + 8500);
    expect(state().performPull('deep_basic', 1)).toHaveLength(1);
    expect(state().packEnergy).toBe(1);
    expect(state().lastEnergyRefillAt).toBe(spentAt + 2 * ENERGY_REFILL_MS);
    const exported = state().exportSaveJson();
    vi.setSystemTime(spentAt + 300_000);
    expect(state().importSaveJson(exported)).toBe(true);
    expect(state().packEnergy).toBe(20);
    expect(state().totalPulls).toBe(21);
  });

  it('pays each level and each new trophy tier exactly once, including market and share trophies', () => {
    const item = state().tray[0];
    expect(state().performPull(item.packId, 10, item.instanceId)).toEqual([]);
    expect(state().performPull(item.packId, item.cardCount, item.instanceId)).toHaveLength(3);
    expect(state().performPull(item.packId, item.cardCount, item.instanceId)).toEqual([]);
    expect(state().packEnergy).toBe(20);
    expect(state().tray).toHaveLength(1);
    const totalEntitled = () => state().level - 1 + Object.values(state().trophyCompletedTiers).reduce((a, b) => a + b, 0);
    expect(state().pendingChests).toBe(totalEntitled());
    const titan = encodeShareCode({ isReal: true, realCatalogId: 16, seedHi: 0, seedLo: 16, timeSliceIndex: 0 });
    state().importShareCode(titan);
    state().importShareCode(titan);
    expect(state().trophyCompletedTiers.exotic_ocean_hunter).toBe(1);
    expect(state().stats.exoticOceanUids.filter(id => id === state().cards.find(c => c.realCatalogId === 16)!.uid)).toHaveLength(1);
    const slot = getCurrentMarketSlot(), featured = slot.packs[5];
    expect(state().claimMarketPack(featured.id, 10, slot.slotKey)).toBe(false);
    expect(state().claimMarketPack(featured.id, 2, slot.slotKey)).toBe(true);
    expect(state().claimMarketPack(featured.id, 2, slot.slotKey)).toBe(false);
    expect(state().trophyCompletedTiers.sector_regular).toBe(1);
    expect(state().pendingChests).toBe(totalEntitled());
    const before = packsInTray();
    const first = state().openPendingChest(), second = state().openPendingChest();
    expect(first).toHaveLength(2);
    expect(second).toHaveLength(2);
    expect(second[1]).toMatchObject({ packId: 'goldilocks_habitable', cardCount: 2 });
    expect(new Set([...first, ...second].map(p => p.instanceId)).size).toBe(4);
    expect(packsInTray()).toBe(before + 4);
    expect(state().tray.find(t => t.packId === featured.id)?.quantity).toBe(2);
    expect(state().pendingChests).toBe(totalEntitled() - 2);
  });

  it('persists GM, guards its helpers and allows low-level specialty pulls only with an entitlement', () => {
    state().gmAddChests();
    expect(state().pendingChests).toBe(0);
    const slot = getCurrentMarketSlot(), pack = slot.packs[5];
    state().claimMarketPack(pack.id, pack.cardCount, slot.slotKey);
    const item = state().tray.at(-1)!;
    expect(state().performPull(pack.id, 1)).toEqual([]);
    const fromTray = state().performPull(pack.id, 2, item.instanceId);
    expect(fromTray).toHaveLength(2);
    expect(fromTray.every(o => o.body.biosphere.hasLife)).toBe(true);
    state().gmResetMarketClaims();
    expect(state().claimMarketPack(pack.id, 2, slot.slotKey)).toBe(false);
    state().performPull('deep_basic', 10);
    state().toggleGmMode();
    state().selectPack('legendary_gravwave');
    const gm = state().performPull('legendary_gravwave', 10);
    expect(gm).toHaveLength(10);
    expect(gm.every(o => ['SSR', 'UR'].includes(o.body.rarity))).toBe(true);
    expect(state().packEnergy).toBe(10);
    const pending = state().pendingChests;
    state().gmAddChests();
    expect(state().pendingChests).toBe(pending + 3);
    state().gmRefillEnergy();
    expect(state().packEnergy).toBe(20);
    state().gmResetMarketClaims();
    expect(state().claimMarketPack(pack.id, 2, slot.slotKey)).toBe(true);
    expect(save().gmMode).toBe(true);
    state().toggleGmMode();
    expect(state().selectedPackId).toBe('deep_basic');
    expect(state().performPull('legendary_gravwave', 1)).toEqual([]);
  });

  it('migrates old ocean discoveries and records without reissuing starter gifts or retired trophies', () => {
    const old = save();
    const id = 16;
    state().importShareCode(encodeShareCode({ isReal: true, realCatalogId: id, seedHi: 0, seedLo: id, timeSliceIndex: 0 }));
    old.cards = [{ ...state().cards[0], source: 'pack' }];
    old.tray = [];
    old.records = { farthestDistance: { value: 100 } };
    old.trophyCompletedTiers = { hexagon: 2, collector: 1 };
    delete old.packEnergy;
    delete old.stats.exoticOceanUids;
    old.stats.hexagonUids = ['retired'];
    expect(state().importSaveJson(JSON.stringify(old))).toBe(true);
    expect(state().records).toEqual({ deepestOcean: expect.objectContaining({ value: 0.3, realCatalogId: id }) });
    expect(state().stats.exoticOceanUids).toEqual([old.cards[0].uid]);
    expect(state().trophyCompletedTiers).toEqual({ collector: 1 });
    expect(state().tray).toHaveLength(0);
    expect(state().packEnergy).toBe(20);
  });

  it('delivers both archives as single-card bonuses on schedule while keeping every other specialty available', () => {
    state().importSaveJson(JSON.stringify({ ...save(), level: 8, pendingChests: 40 }));
    const bonusIds = [];
    for (let n = 1; n <= 40; n++) {
      if (n === 15) expect(state().importSaveJson(state().exportSaveJson())).toBe(true);
      const [primary, bonus] = state().openPendingChest();
      bonusIds.push(bonus.packId);
      expect(['solar_nostalgia', 'fictional_multiverse']).not.toContain(primary.packId);
      expect(primary.quantity).toBe(1);
      if (n % 5 === 0) expect(bonus).toMatchObject({ packId: 'fictional_multiverse', quantity: 1, cardCount: 1 });
      else if (n % 4 === 3 || n % 20 === 16) expect(bonus).toMatchObject({ packId: 'solar_nostalgia', quantity: 1, cardCount: 1 });
      else if (n % 2 === 0) expect(bonus).toMatchObject({ packId: 'goldilocks_habitable', quantity: 1, cardCount: 2 });
      expect(new Set(state().tray.map(t => t.packId)).size).toBe(state().tray.length);
    }
    expect(bonusIds.filter(p => p === 'fictional_multiverse')).toHaveLength(8);
    expect(bonusIds.filter(p => p === 'solar_nostalgia')).toHaveLength(10);
    expect(bonusIds).toEqual(expect.arrayContaining(['compact_abyss', 'legendary_gravwave']));
    expect(state().tray.find(t => t.packId === 'fictional_multiverse')).toMatchObject({ cardCount: 1, quantity: 9 });
    expect(state().openPendingChest()).toEqual([]);
    expect(packsInTray()).toBe(82);
  });
  it('makes scheduled bonus packs available even at the starting level', () => {
    state().importSaveJson(JSON.stringify({ ...save(), pendingChests: 5 }));
    const bonuses = Array.from({ length: 5 }, () => state().openPendingChest()[1]);
    expect(bonuses[1]).toMatchObject({ packId: 'goldilocks_habitable', cardCount: 2 });
    expect(bonuses[2]).toMatchObject({ packId: 'solar_nostalgia', cardCount: 1, quantity: 1 });
    expect(bonuses[4]).toMatchObject({ packId: 'fictional_multiverse', cardCount: 1, quantity: 1 });
  });
});

describe('stacked tray and save migration', () => {
  it('merges different market opening sizes with chest grants and consumes them in acquisition order', () => {
    state().importSaveJson(JSON.stringify({ ...save(), openedChests: 1, pendingChests: 1 }));
    const [chest] = state().openPendingChest();
    expect(chest).toMatchObject({ packId: 'market_orion', cardCount: 3, quantity: 1, source: 'chest' });
    const counts = [chest.cardCount];
    for (let i = 0; i < 10 && counts.length < 3; i++) {
      vi.setSystemTime(start + i * 300_000);
      const slot = getCurrentMarketSlot(), offer = slot.packs.find(p => p.id === 'market_orion' && !counts.includes(p.cardCount));
      if (offer) {
        expect(state().claimMarketPack(offer.id, offer.cardCount, slot.slotKey)).toBe(true);
        expect(state().claimMarketPack(offer.id, offer.cardCount, slot.slotKey)).toBe(false);
        counts.push(offer.cardCount);
      }
    }
    expect(counts.slice().sort()).toEqual([3, 4, 5]);
    const id = 'tray:market_orion';
    expect(state().importSaveJson(state().exportSaveJson())).toBe(true);
    expect(state().tray.filter(t => t.packId === 'market_orion')).toEqual([
      expect.objectContaining({ instanceId: id, quantity: 3, cardQueue: counts, cardCount: 3, sourceQueue: ['chest', 'market', 'market'] }),
    ]);
    state().selectPack('market_orion', id);
    for (const [i, n] of counts.entries()) {
      expect(state().performPull('market_orion', n + 1, id)).toEqual([]);
      expect(state().activeTrayInstanceId).toBe(id);
      expect(state().selectedPackId).toBe('market_orion');
      expect(state().tray.find(t => t.instanceId === id)).toMatchObject({ cardCount: n, quantity: counts.length - i });
      expect(state().performPull('market_orion', n, id)).toHaveLength(n);
    }
    expect(state()).toMatchObject({ activeTrayInstanceId: null, selectedPackId: 'deep_basic', packEnergy: 20 });
    expect(state().tray.some(t => t.instanceId === id)).toBe(false);
  });

  it('loads and imports loose v1 packs in order and writes the one-time welcome grant before any player action', async () => {
    const legacy = save();
    delete legacy.fictionalStarterGranted;
    legacy.tray = [
      { instanceId: 'old-a', packId: 'market_orion', cardCount: 5, source: 'market' },
      { instanceId: 'old-b', packId: 'solar_nostalgia', cardCount: 4, source: 'chest' },
      { instanceId: 'old-c', packId: 'market_orion', cardCount: 3, source: 'starter' },
    ];
    const json = JSON.stringify(legacy);
    localStorage.setItem(storageKey, json);
    vi.resetModules();
    const loaded = (await import('../gameStore')).useGameStore.getState();
    expect(loaded.tray).toHaveLength(3);
    expect(loaded.tray[0]).toMatchObject({ instanceId: 'tray:market_orion', cardCount: 5, quantity: 2, cardQueue: [5, 3] });
    expect(loaded.tray[1]).toMatchObject({ packId: 'solar_nostalgia', quantity: 1, cardCount: 4 });
    expect(loaded.tray[2]).toMatchObject({ instanceId: 'tray:fictional_multiverse', quantity: 1, cardCount: 1, source: 'starter' });
    expect(JSON.parse(localStorage.getItem(storageKey)!)).toMatchObject({ fictionalStarterGranted: true, tray: JSON.parse(loaded.exportSaveJson()).tray });
    expect(state().importSaveJson(json)).toBe(true);
    expect(state().tray).toEqual(loaded.tray);
    expect(state().performPull('fictional_multiverse', 1, 'tray:fictional_multiverse')[0].body.isFictional).toBe(true);
    expect(state().importSaveJson(state().exportSaveJson())).toBe(true);
    vi.resetModules();
    expect((await import('../gameStore')).useGameStore.getState().tray.some(t => t.packId === 'fictional_multiverse')).toBe(false);
  });

  it('bundles each featured archive claim as one pack and keeps the most recently claimed stack reachable', () => {
    const claim = (slotIndex: number) => {
      vi.setSystemTime(slotIndex * 300_000);
      const slot = getCurrentMarketSlot(), featured = slot.packs[5];
      expect(state().claimMarketPack(featured.id, featured.cardCount, slot.slotKey)).toBe(true);
      return state().tray.find(t => t.instanceId === state().recentTrayLandingId);
    };
    expect(claim(771)).toMatchObject({ packId: 'solar_nostalgia', cardCount: 1, quantity: 1 });
    expect(claim(774)).toMatchObject({ packId: 'fictional_multiverse', cardCount: 1, quantity: 2 });
    expect(claim(776)).toMatchObject({ packId: 'solar_nostalgia', cardCount: 1, quantity: 2 });
    expect(claim(779)).toMatchObject({ packId: 'fictional_multiverse', cardCount: 1, quantity: 3 });
    expect(state().tray).toHaveLength(3);
    const id = 'tray:fictional_multiverse';
    state().selectPack('fictional_multiverse', id);
    const [first] = state().performPull('fictional_multiverse', 1, id);
    expect(state().cards.find(c => c.uid === first.body.uid)?.source).toBe('pack');
    expect(state().tray.find(t => t.instanceId === id)).toMatchObject({ quantity: 2, source: 'market' });
    expect(state()).toMatchObject({ activeTrayInstanceId: id, selectedPackId: 'fictional_multiverse' });
  });
});

describe('fictional binder, records and trophies', () => {
  it('reconstructs the exact same card through records, compact data, share import and JSON', () => {
    const [outcome] = state().performPull('fictional_multiverse', 1, 'tray:fictional_multiverse');
    const b = outcome.body, card = state().cards[0], record = state().records.maxMass!;
    expect(card).toMatchObject({ isFictional: true, fictionalCatalogId: b.seedLo, fictionalWork: b.fictionalWork, fictionalMedium: b.fictionalMedium });
    expect(record).toMatchObject({ isFictional: true, fictionalCatalogId: b.seedLo, bodyUid: b.uid });
    // ID 4 exists in both catalogs. The same seed also names a procedural body.
    const sharedSeed = { seedHi: 0, seedLo: 4, timeSliceIndex: 0 };
    const ids = [{ isReal: true }, { isReal: false }, { isReal: false, isFictional: true }].map(kind => {
      const identity = { ...kind, ...sharedSeed };
      const cached = reconstructBodyCached(identity);
      expect(cached).toStrictEqual(generateBodyFromIdentity(identity));
      return cached.uid;
    });
    expect(new Set(ids).size).toBe(3);
    expect(reconstructBodyCached(record)).toStrictEqual(b);
    expect(reconstructBodyCached(card)).toStrictEqual(b);
    const exported = state().exportSaveJson(), code = encodeShareCode(b);
    state().resetSave();
    expect(state().importShareCode(code)).toStrictEqual({ ok: true, body: b, isNew: true });
    expect(state().importShareCode(code)).toMatchObject({ ok: true, isNew: false });
    expect(state().cards[0].source).toBe('shared');
    expect(state().importSaveJson(exported)).toBe(true);
    state().openCardByCompact(state().cards[0]);
    expect(state().selectedCard).toStrictEqual(b);
    expect(reconstructBodyCached(state().records.maxMass!)).toStrictEqual(b);
    expect(state().exportSaveJson()).toBe(exported);
    const unknown = encodeShareCode({ ...b, fictionalCatalogId: 0xffffffff });
    expect(state().importShareCode(unknown)).toEqual({ ok: false, error: 'format' });
    expect(state().exportSaveJson()).toBe(exported);
  });

  it('counts unique fictional worlds across salts and epochs, including different worlds in the same work', () => {
    for (const e of FICTIONAL_CATALOG) {
      for (const i of [0, 12]) {
        const code = encodeShareCode({ isReal: false, isFictional: true, seedHi: i, seedLo: e.catalogId, timeSliceIndex: i });
        expect(state().importShareCode(code).ok).toBe(true);
      }
      const trophy = state().getTrophyList().find(t => t.id === 'multiverse_pilgrim')!;
      const completedTier = [1, 5, 15, 40, 80].filter(threshold => threshold <= e.catalogId).length;
      expect(trophy).toMatchObject({ category: 'collection', currentValue: e.catalogId, completedTier, xpPerTier: 12 });
      expect(state().trophyCompletedTiers.multiverse_pilgrim).toBe(completedTier);
    }
    expect(state().getTrophyList().find(t => t.id === 'catalog_pilgrim')!.currentValue).toBe(0);
  });
});
