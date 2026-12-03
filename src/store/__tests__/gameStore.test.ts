import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeShareCode } from '../../core/shareCode';
import { ENERGY_REFILL_MS, getCurrentMarketSlot, useGameStore } from '../gameStore';

const state = useGameStore.getState;
const start = 300_000 * 771;
const save = () => JSON.parse(state().exportSaveJson());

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
    expect(state().tray.map(t => [t.packId, t.cardCount])).toEqual([['market_exoplanet', 3], ['market_orion', 3]]);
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
    const before = state().tray.length;
    const first = state().openPendingChest(), second = state().openPendingChest();
    expect(first).toHaveLength(2);
    expect(second).toHaveLength(2);
    expect(second[1]).toMatchObject({ packId: 'goldilocks_habitable', cardCount: 2 });
    expect(new Set([...first, ...second].map(p => p.instanceId)).size).toBe(4);
    expect(state().tray).toHaveLength(before + 4);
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

  it('delivers both high-energy specialties at level eight and remembers the next chest across reloads', () => {
    expect(state().importSaveJson(JSON.stringify({ ...save(), level: 8, pendingChests: 4 }))).toBe(true);
    expect(state().openPendingChest()[1]).toMatchObject({ packId: 'legendary_gravwave', cardCount: 1 });
    expect(state().openPendingChest()[1]).toMatchObject({ packId: 'goldilocks_habitable', cardCount: 2 });
    expect(state().importSaveJson(state().exportSaveJson())).toBe(true);
    expect(state().openPendingChest()[1]).toMatchObject({ packId: 'compact_abyss', cardCount: 2 });
    expect(state().openPendingChest()[1]).toMatchObject({ packId: 'goldilocks_habitable', cardCount: 2 });
    expect(state().openPendingChest()).toEqual([]);
    expect(state().tray).toHaveLength(10);
  });
});
