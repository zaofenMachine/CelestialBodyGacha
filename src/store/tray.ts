import type { PackId, TrayPackItem } from '../types/celestial';
import { PACK_CATALOG } from '../core/gacha';

type TrayGrant = Omit<TrayPackItem, 'quantity'> & { quantity?: number };
const positiveInt = (n: number) => Number.isSafeInteger(n) && n > 0;

export const TRAY_PACK_PRIORITY: readonly PackId[] = [
  'fictional_multiverse',
  'goldilocks_habitable',
  'solar_nostalgia',
  'legendary_gravwave',
  'compact_abyss',
  'deep_rare',
  'market_exoplanet',
  'market_orion',
  'market_local_group',
  'market_ancient_giants',
  'market_remnant',
  'market_comet_swarm',
  'deep_basic',
];

const PRIORITY_RANK = new Map<PackId, number>(TRAY_PACK_PRIORITY.map((id, idx) => [id, idx]));

export function getTrayPackPriority(packId: PackId): number {
  return PRIORITY_RANK.get(packId) ?? TRAY_PACK_PRIORITY.length;
}

export function sortTray(items: readonly TrayPackItem[]): TrayPackItem[] {
  return [...items].sort((a, b) => getTrayPackPriority(a.packId) - getTrayPackPriority(b.packId));
}

export function trayPack(packId: PackId, cardCount: number, source: TrayPackItem['source']): TrayPackItem {
  return { instanceId: 'tray:' + packId, packId, cardCount, quantity: 1, source };
}

// Fixed-size, single-source stacks need only a count, even after many grants.
function appendQueue<T>(head: T, count: number, queue: T[] | undefined,
  next: T, nextCount: number, nextQueue: T[] | undefined): T[] | undefined {
  if (!queue && !nextQueue && head === next) return undefined;
  return (queue ?? Array<T>(count).fill(head)).concat(nextQueue ?? Array<T>(nextCount).fill(next));
}

export function mergeTray(grants: readonly TrayGrant[]): TrayPackItem[] {
  const stacks = new Map<PackId, TrayPackItem>();
  for (const grant of grants) {
    if (!grant || !Object.prototype.hasOwnProperty.call(PACK_CATALOG, grant.packId)) continue;
    const { packId, cardQueue, sourceQueue } = grant;
    const quantity = cardQueue?.length ?? grant.quantity ?? 1;
    const cardCount = cardQueue?.[0] ?? grant.cardCount;
    const source = sourceQueue?.[0] ?? grant.source;
    if (!positiveInt(quantity) || !positiveInt(cardCount) || (cardQueue && !cardQueue.every(positiveInt))) continue;
    const stack = stacks.get(packId);
    if (!stack) {
      stacks.set(packId, { ...grant, instanceId: 'tray:' + packId, cardCount, source, quantity });
    } else {
      stack.cardQueue = appendQueue(stack.cardCount, stack.quantity, stack.cardQueue, cardCount, quantity, cardQueue);
      stack.sourceQueue = appendQueue(stack.source, stack.quantity, stack.sourceQueue, source, quantity, sourceQueue);
      stack.quantity += quantity;
    }
  }
  return sortTray([...stacks.values()]);
}

export const TRAY_BATCH_TARGET_CARDS = 10;
export const TRAY_BATCH_SOFT_CAP_CARDS = 12;
export const TRAY_BATCH_MAX_PACKS = 10;

export interface TrayBatchPlan {
  packCount: number;
  cardCount: number;
  opensAll: boolean;
  packCardCounts: number[];
  packSources: Array<TrayPackItem['source']>;
}

export function getTrayPackCardCount(item: TrayPackItem, index: number): number {
  return item.cardQueue?.[index] ?? item.cardCount;
}

export function getTrayPackSource(item: TrayPackItem, index: number): TrayPackItem['source'] {
  return item.sourceQueue?.[index] ?? item.source;
}

/**
 * Plans how many whole packs to open in a single batch without ever splitting a pack
 * or reducing per-pack card counts.
 * - Accumulates whole packs in queue order until reaching `targetCards` (10),
 *   allowing the next whole pack to cross 10 up to `softCapCards` (12) so 3/4-card
 *   stacks land cleanly on full 12-card grids while 1/2-card stacks stop cleanly at 10.
 */
export function planTrayBatchOpen(
  item: TrayPackItem,
  targetCards = TRAY_BATCH_TARGET_CARDS,
  softCapCards = TRAY_BATCH_SOFT_CAP_CARDS,
  maxPacks = TRAY_BATCH_MAX_PACKS,
): TrayBatchPlan {
  const limit = Math.min(item.quantity, maxPacks);
  const packCardCounts: number[] = [];
  const packSources: Array<TrayPackItem['source']> = [];
  let cardCount = 0;

  for (let i = 0; i < limit; i++) {
    const nextCards = getTrayPackCardCount(item, i);
    if (i > 0 && (cardCount >= targetCards || cardCount + nextCards > softCapCards)) {
      break;
    }
    packCardCounts.push(nextCards);
    packSources.push(getTrayPackSource(item, i));
    cardCount += nextCards;
  }

  return {
    packCount: packCardCounts.length,
    cardCount,
    opensAll: packCardCounts.length >= item.quantity,
    packCardCounts,
    packSources,
  };
}

export function consumeTrayPacks(tray: TrayPackItem[], item: TrayPackItem, packCount = 1): TrayPackItem[] {
  if (!Number.isSafeInteger(packCount) || packCount <= 0) return tray;
  if (packCount >= item.quantity) return tray.filter(stack => stack !== item);
  const cardQueue = item.cardQueue?.slice(packCount);
  const sourceQueue = item.sourceQueue?.slice(packCount);
  const remaining = {
    ...item,
    quantity: item.quantity - packCount,
    label: undefined,
    cardCount: cardQueue?.[0] ?? item.cardCount,
    cardQueue,
    source: sourceQueue?.[0] ?? item.source,
    sourceQueue,
  };
  return tray.map(stack => stack === item ? remaining : stack);
}

export function consumeTrayPack(tray: TrayPackItem[], item: TrayPackItem): TrayPackItem[] {
  return consumeTrayPacks(tray, item, 1);
}
