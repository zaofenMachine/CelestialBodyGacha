import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { encodeShareCode } from '../../core/shareCode';
import { getCurrentMarketSlot } from '../../core/gacha';
import type { StartupPrompts } from '../../platform/session';

const primary = 'one_in_10e24_save_v1';
const backup = primary + '_backup';
const sun = encodeShareCode({ isReal: true, realCatalogId: 2, seedHi: 0, seedLo: 2, timeSliceIndex: 0 });
let slots: Map<string, string>;
let denied: Set<string>;
let saves: typeof import('../gameStore');
let sync: typeof import('../../platform/hostStorage');
let connection: { dispose(): void } | undefined;
const state = () => saves.useGameStore.getState();
const prompts: StartupPrompts = {
  chooseSave: async () => { throw new Error('Unexpected conflict'); },
  unavailable: async () => { throw new Error('Unexpected read failure'); },
};
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(ok => { resolve = ok; });
  return { promise, resolve };
}
const openStore = async () => {
  connection?.dispose();
  connection = undefined;
  vi.resetModules();
  saves = await import('../gameStore');
  sync = await import('../../platform/hostStorage');
};
beforeEach(async () => {
  slots = new Map();
  denied = new Set();
  vi.useFakeTimers();
  vi.setSystemTime(10000000);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => slots.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (denied.has(key)) throw new DOMException('Full', 'QuotaExceededError');
      slots.set(key, value);
    },
    removeItem: (key: string) => slots.delete(key),
  });
  await openStore();
});
afterEach(() => { connection?.dispose(); connection = undefined; vi.useRealTimers(); vi.unstubAllGlobals(); });

it('uses the browser language for a fresh save and restores the player’s manual choice', async () => {
  vi.stubGlobal('navigator', { language: 'en-US' });
  await openStore();
  expect(state().language).toBe('en');
  state().setLanguage('zh');
  await openStore();
  expect(state().language).toBe('zh');
});

it('repairs real catalog metadata and ocean records when importing an older save', () => {
  const code = (id: number) => encodeShareCode({ isReal: true, realCatalogId: id, seedHi: 0, seedLo: id, timeSliceIndex: 0 });
  for (const id of [42, 9, 1]) state().importShareCode(code(id));
  const legacy = JSON.parse(state().exportSaveJson());
  delete legacy.catalogEnvironmentVersion;
  const ceres = legacy.cards.find((c: { realCatalogId: number }) => c.realCatalogId === 42);
  const kepler = legacy.cards.find((c: { realCatalogId: number }) => c.realCatalogId === 9);
  const earth = legacy.cards.find((c: { realCatalogId: number }) => c.realCatalogId === 1);
  ceres.favorite = true;
  earth.source = 'pack';
  kepler.lifeComplexity = 'macroscopic';
  legacy.stats.exoticOceanUids = [ceres.uid];
  legacy.records.deepestOcean = { ...ceres, bodyUid: ceres.uid, bodyName: { zh: '谷神星', en: 'Ceres' },
    key: 'deepestOcean', value: 90, achievedAt: ceres.obtainedAt };
  expect(state().importSaveJson(JSON.stringify(legacy))).toBe(true);
  const corrected = JSON.parse(state().exportSaveJson());
  expect(corrected.cards.find((c: { uid: string }) => c.uid === ceres.uid)).toMatchObject({ favorite: true, obtainedAt: ceres.obtainedAt });
  expect(corrected.cards.find((c: { uid: string }) => c.uid === kepler.uid).lifeComplexity).toBe('none');
  expect(corrected.stats.exoticOceanUids).toEqual([]);
  expect(corrected.records.deepestOcean).toMatchObject({ value: 10.98, bodyUid: earth.uid });
  expect(state().importSaveJson(JSON.stringify(corrected))).toBe(true);
  expect(state().records.deepestOcean).toEqual(corrected.records.deepestOcean);
});

it('refreshes 1.0.4 life-pack filters and ocean records without spending another pack', () => {
  state().importShareCode('20V8V-7W4AZ-GD7PK-G0000-00DKY');
  state().importShareCode('21ZBV-VP415-34KSM-G0000-01Y3A');
  const legacy = JSON.parse(state().exportSaveJson());
  legacy.catalogEnvironmentVersion = 1;
  const [hot, cold] = legacy.cards;
  hot.source = cold.source = 'pack';
  cold.solvent = 'sulfuric_cloud';
  hot.solvent = 'liquid_methane';
  hot.favorite = true;
  legacy.stats.exoticOceanUids = [hot.uid];
  legacy.records.deepestOcean = { ...hot, bodyUid: hot.uid, bodyName: { zh: 'K2-4411 f', en: 'K2-4411 f' },
    key: 'deepestOcean', value: 8.74, achievedAt: hot.obtainedAt };
  expect(state().importSaveJson(JSON.stringify(legacy))).toBe(true);
  expect(state().cards[0]).toMatchObject({ uid: hot.uid, obtainedAt: hot.obtainedAt, favorite: true,
    rarity: 'SR', lifeComplexity: 'unicellular', solvent: 'sulfuric_cloud' });
  expect(state().cards[1]).toMatchObject({ uid: cold.uid, lifeComplexity: 'multicellular', solvent: 'dry_lithic' });
  expect(state().stats.exoticOceanUids).not.toContain(hot.uid);
  expect(state().records.deepestOcean).toBeUndefined();
  expect(state().totalPulls).toBe(legacy.totalPulls);
  expect(state().packEnergy).toBe(legacy.packEnergy);
});

it('rebuilds v2 records and earlier ocean discoveries, including cards outside the retained binder', () => {
  state().importShareCode('20F7B-9PD0P-30QPC-G0000-00N2J');
  state().importShareCode('211B7-7CHWX-GDFYB-R0000-00F6A');
  state().importShareCode('21ZBV-VP415-34KSM-G0000-01Y3A');
  const legacy = JSON.parse(state().exportSaveJson());
  legacy.catalogEnvironmentVersion = 2;
  const [planet, blackHole, vanishedSea] = legacy.cards;
  planet.source = 'pack';
  planet.favorite = true;
  planet.customName = '我的观测';
  legacy.stats.exoticOceanUids = [vanishedSea.uid, 'R-0000000000000010-0'];
  legacy.cards = [planet];
  legacy.records.fastestSpin = { ...blackHole, bodyUid: blackHole.uid, bodyName: { zh: '黑洞', en: 'Black hole' },
    key: 'fastestSpin', value: 0.0001, achievedAt: blackHole.obtainedAt };
  expect(state().importSaveJson(JSON.stringify(legacy))).toBe(true);
  expect(state().cards[0]).toMatchObject({ uid: planet.uid, customName: '我的观测', favorite: true, obtainedAt: planet.obtainedAt });
  expect(state().records.fastestSpin).toMatchObject({ bodyUid: planet.uid, achievedAt: planet.obtainedAt });
  expect(state().stats.exoticOceanUids).toEqual(['R-0000000000000010-0']);
  expect(state().pity).toEqual(legacy.pity);
  const refreshed = state().exportSaveJson();
  expect(state().importSaveJson(refreshed)).toBe(true);
  expect(state().records.fastestSpin).toMatchObject({ bodyUid: planet.uid });
});

it('recovers a valid backup after a parseable primary fails migration, preserving the good copy', async () => {
  state().performPull('deep_basic', 10);
  state().toggleMute();
  const good = slots.get(backup)!;
  slots.set(primary, JSON.stringify({ ...JSON.parse(good), cards: [null] }));
  await openStore();
  expect(state().totalPulls).toBe(10);
  expect(slots.get(backup)).toBe(good);
  expect(state().importSaveJson('{"version":1,"cards":[null]}')).toBe(false);
  state().toggleMute();
  expect(saves.decodeGameSnapshot(slots.get(backup))?.data.totalPulls).toBe(10);
});

it('writes the host independently of quota failures and recovers after space becomes available', async () => {
  const write = vi.fn(async (_s: string) => {});
  connection = await sync.connectHostStorage({ read: async () => null, write }, prompts);
  denied.add(primary); denied.add(backup);
  state().performPull('deep_basic', 1);
  await vi.advanceTimersByTimeAsync(650);
  expect(JSON.parse(write.mock.calls[0][0]).totalPulls).toBe(1);
  expect(saves.useSaveHealth.getState().localFailed).toBe(true);
  denied.clear(); state().toggleMute();
  expect(JSON.parse(slots.get(primary)!).totalPulls).toBe(1);
  expect(saves.useSaveHealth.getState().localFailed).toBe(false);
});

it('recovers a newer backup-only write and lets the primary succeed if rotating the backup fails', async () => {
  state().performPull('deep_basic', 1);
  denied.add(primary); state().performPull('deep_basic', 1);
  expect(JSON.parse(slots.get(primary)!).totalPulls).toBe(1);
  denied.clear(); await openStore();
  expect(state().totalPulls).toBe(2);
  denied.add(backup); state().performPull('deep_basic', 1);
  expect(JSON.parse(slots.get(primary)!).totalPulls).toBe(3);
});

it('restores a newer favorite at equal pull count, and a zero-pull host market claim', async () => {
  const card = state().performPull('deep_basic', 1)[0].body;
  const old = slots.get(primary)!;
  state().toggleFavorite(card.uid);
  const newest = slots.get(primary)!;
  slots.clear(); slots.set(primary, old); await openStore();
  let write = vi.fn(async (_s: string) => {});
  connection = await sync.connectHostStorage({ read: async () => newest, write }, prompts);
  expect(state().cards[0].favorite).toBe(true);
  expect(write).not.toHaveBeenCalled();
  slots.clear(); await openStore();
  const slot = getCurrentMarketSlot(), pack = slot.packs[0];
  expect(state().claimMarketPack(pack.id, pack.cardCount, slot.slotKey)).toBe(true);
  const legacy = state().exportSaveJson();
  slots.clear(); await openStore();
  write = vi.fn(async () => {});
  connection = await sync.connectHostStorage({ read: async () => legacy, write }, prompts);
  expect(state().totalPulls).toBe(0);
  expect(state().claimedMarketClaims[slot.slotKey]).toContain(pack.id);
  expect(saves.getGameSnapshot()!.revision).toBeGreaterThan(0);
});

it('requires a choice for divergent unversioned saves and keeps the unselected copy recoverable', async () => {
  state().performPull('deep_basic', 1);
  const local = state().exportSaveJson();
  state().toggleFavorite(state().cards[0].uid);
  const host = state().exportSaveJson();
  slots.clear(); slots.set(primary, local); await openStore();
  const choice = deferred<'local' | 'host'>();
  const chooseSave = vi.fn(() => choice.promise);
  const write = vi.fn(async () => {});
  const boot = sync.connectHostStorage({ read: async () => host, write }, { ...prompts, chooseSave });
  await vi.advanceTimersByTimeAsync(0);
  expect(chooseSave).toHaveBeenCalledOnce(); expect(write).not.toHaveBeenCalled();
  choice.resolve('host'); connection = await boot;
  expect(state().cards[0].favorite).toBe(true);
  expect(JSON.parse(slots.get(backup)!).cards[0].favorite).toBeFalsy();
  expect(write).toHaveBeenCalledOnce();
});

it('invalidates a pending read on reset and cannot resurrect the host save after reloading', async () => {
  state().performPull('deep_basic', 10);
  const old = slots.get(primary)!;
  const read = deferred<string>();
  let host = old;
  const boot = sync.connectHostStorage({ read: () => read.promise, write: async s => { host = s; } }, prompts);
  state().resetSave();
  read.resolve(old); connection = await boot;
  expect(state().totalPulls).toBe(0);
  expect(JSON.parse(host).totalPulls).toBe(0);
  expect(JSON.parse(host).saveRevision).toBeGreaterThan(JSON.parse(old).saveRevision);
  await openStore();
  expect(state().totalPulls).toBe(0);
});

it('leaves unread host data untouched on read failure and supports retrying the read', async () => {
  const write = vi.fn(async () => {});
  const localOnly = await sync.connectHostStorage({ read: async () => { throw Error('busy'); }, write },
    { ...prompts, unavailable: async () => 'local' });
  expect(localOnly).toBeUndefined(); state().toggleMute(); await vi.advanceTimersByTimeAsync(5000);
  expect(write).not.toHaveBeenCalled();
  const read = vi.fn().mockRejectedValueOnce(Error('busy')).mockResolvedValueOnce(null);
  connection = await sync.connectHostStorage({ read, write }, { ...prompts, unavailable: async () => 'retry' });
  expect(read).toHaveBeenCalledTimes(2); expect(write).toHaveBeenCalledOnce();
});

it('serializes overlapping host writes and retries the latest failed value even without new player input', async () => {
  const first = deferred<void>();
  const write = vi.fn<(s: string) => Promise<void>>().mockImplementationOnce(() => first.promise)
    .mockRejectedValueOnce(Error('temporarily full')).mockResolvedValue(undefined);
  connection = await sync.connectHostStorage({ read: async () => null, write }, prompts);
  state().performPull('deep_basic', 1); await vi.advanceTimersByTimeAsync(650);
  state().performPull('deep_basic', 1); state().resetSave();
  expect(write).toHaveBeenCalledTimes(1);
  first.resolve(); await vi.advanceTimersByTimeAsync(10);
  expect(saves.useSaveHealth.getState().hostFailed).toBe(true);
  await vi.advanceTimersByTimeAsync(2000);
  expect(write.mock.calls.map(([s]) => JSON.parse(s).totalPulls)).toEqual([1, 0, 0]);
  expect(saves.useSaveHealth.getState().hostFailed).toBe(false);
});

it('retains the oldest starred H-R point beyond 1200 cards across reload and portable export', async () => {
  const star = state().importShareCode(sun);
  if (!star.ok) throw Error('Invalid fixture');
  state().toggleFavorite(star.body.uid);
  for (let i = 1; i <= 1200; i++) state().importShareCode(encodeShareCode({ isReal: false, seedHi: 263, seedLo: i, timeSliceIndex: 4 }));
  expect(JSON.parse(slots.get(primary)!).cards).toHaveLength(1200);
  expect(JSON.parse(slots.get(primary)!).cardArchive.rows).toHaveLength(1);
  await openStore();
  expect(state().cards).toHaveLength(1201);
  expect(state().cards.find(c => c.uid === star.body.uid)).toMatchObject({ favorite: true, category: 'star' });
  const portable = state().exportSaveJson();
  state().resetSave(); expect(state().importSaveJson(portable)).toBe(true);
  expect(state().cards).toHaveLength(1201);
  expect(state().cards.find(c => c.uid === star.body.uid)?.favorite).toBe(true);
}, 30000);


it('compares divergent offline progress after a failed host read, even if its new revision is larger', async () => {
  state().performPull('deep_basic', 10);
  const oldHost = slots.get(primary)!;
  slots.clear(); await openStore();
  await sync.connectHostStorage({ read: async () => { throw Error('offline'); }, write: vi.fn() },
    { ...prompts, unavailable: async () => 'local' });
  vi.advanceTimersByTime(20000); state().performPull('deep_basic', 1);
  await openStore();
  const chooseSave = vi.fn<StartupPrompts['chooseSave']>().mockResolvedValue('host');
  connection = await sync.connectHostStorage({ read: async () => oldHost, write: async () => {} }, { ...prompts, chooseSave });
  expect(chooseSave).toHaveBeenCalledOnce();
  expect(state().totalPulls).toBe(10);
  expect(JSON.parse(slots.get(backup)!).totalPulls).toBe(1);
});

it('preserves a reset across process restart until the host acknowledges it', async () => {
  state().performPull('deep_basic', 10);
  const future = JSON.stringify({ ...JSON.parse(slots.get(primary)!), saveRevision: Date.now() + 50000 });
  state().resetSave();
  await openStore();
  const write = vi.fn(async (_s: string) => {});
  connection = await sync.connectHostStorage({ read: async () => future, write }, prompts);
  await vi.advanceTimersByTimeAsync(0);
  const result = JSON.parse(write.mock.calls[0][0]);
  expect(result.totalPulls).toBe(0); expect(result.saveRevision).toBeGreaterThan(JSON.parse(future).saveRevision);
  expect(JSON.parse(slots.get(primary)!).localSync).toBeUndefined();
  expect(JSON.parse(slots.get(backup)!).localSync).toBeUndefined();
});

it('only replaces a damaged host save after local recovery is chosen', async () => {
  state().performPull('deep_basic', 1);
  const write = vi.fn(async (_v: string) => {});
  const choice = deferred<'retry' | 'local'>();
  const unavailable = vi.fn(() => choice.promise);
  const pending = sync.connectHostStorage({ read: async () => '{"version":1,"cards":[null]}', write }, { ...prompts, unavailable });
  await vi.advanceTimersByTimeAsync(0);
  expect(unavailable).toHaveBeenCalledWith('invalid'); expect(write).not.toHaveBeenCalled();
  choice.resolve('local'); connection = await pending;
  expect(JSON.parse(write.mock.calls[0][0]).totalPulls).toBe(1);
});

it('can continue locally after an unanswered read without applying a late response', async () => {
  state().performPull('deep_basic', 10);
  const old = slots.get(primary)!;
  slots.clear(); await openStore();
  const slow = deferred<string>(), write = vi.fn(async (_s: string) => {});
  const unavailable = vi.fn<StartupPrompts['unavailable']>().mockResolvedValue('local');
  const boot = sync.connectHostStorage({ read: () => slow.promise, write }, { ...prompts, unavailable });
  await vi.advanceTimersByTimeAsync(10001);
  expect(await boot).toBeUndefined();
  expect(unavailable).toHaveBeenCalledWith('read');
  state().performPull('deep_basic', 1);
  slow.resolve(old); await vi.advanceTimersByTimeAsync(1000);
  expect(state().totalPulls).toBe(1); expect(write).not.toHaveBeenCalled();
});

it('does not mistake a truncated JSON object with an empty card list for a restorable v1 game', async () => {
  state().performPull('deep_basic', 10);
  state().toggleMute();
  slots.set(primary, '{"version":1,"cards":[]}');
  await openStore();
  expect(state().totalPulls).toBe(10);
  expect(saves.decodeGameSnapshot(slots.get(backup))?.data.totalPulls).toBe(10);
});
