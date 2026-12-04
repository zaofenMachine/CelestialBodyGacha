import type { PackId, TrayPackItem } from '../types/celestial';
import { PACK_CATALOG } from '../core/gacha';

type TrayGrant = Omit<TrayPackItem, 'quantity'> & { quantity?: number };
const positiveInt = (n: number) => Number.isSafeInteger(n) && n > 0;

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
    if (!grant || !Object.hasOwn(PACK_CATALOG, grant.packId)) continue;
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
  return [...stacks.values()];
}

export function consumeTrayPack(tray: TrayPackItem[], item: TrayPackItem): TrayPackItem[] {
  if (item.quantity === 1) return tray.filter(stack => stack !== item);
  const cardQueue = item.cardQueue?.slice(1), sourceQueue = item.sourceQueue?.slice(1);
  const remaining = { ...item, quantity: item.quantity - 1, label: undefined,
    cardCount: cardQueue?.[0] ?? item.cardCount, cardQueue, source: sourceQueue?.[0] ?? item.source, sourceQueue };
  return tray.map(stack => stack === item ? remaining : stack);
}
