import {
  acknowledgeHostSave, adoptHostSnapshot, checkpointGameSave, decodeGameSnapshot, deferHostComparison,
  getGameSnapshot, getHostSyncHint, getSaveMutation, sameGameProgress,
  setExternalSaveListener, useSaveHealth, type GameSaveSnapshot,
} from '../store/gameStore';
import type { StartupPrompts } from './session';

export interface HostStorage {
  read(): Promise<unknown>;
  write(serialized: string): Promise<void>;
}

function hostFailed(failed: boolean) {
  if (useSaveHealth.getState().hostFailed !== failed) useSaveHealth.setState({ hostFailed: failed });
}

export function createHostWriter(write: HostStorage['write']) {
  let pending: GameSaveSnapshot | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let busy = false;
  let stopped = false;
  let delay = 1000;

  const schedule = (ms: number) => {
    if (!stopped && timer === undefined) timer = setTimeout(() => void flush(), ms);
  };
  async function flush() {
    clearTimeout(timer);
    timer = undefined;
    if (stopped || busy || !pending) return;
    const snapshot = pending;
    busy = true;
    try {
      await write(snapshot.serialized);
      if (!stopped) acknowledgeHostSave(snapshot);
      if (pending === snapshot) pending = undefined;
      delay = 1000;
      hostFailed(false);
    } catch {
      hostFailed(true);
    } finally {
      busy = false;
      if (pending === snapshot) {
        schedule(delay);
        delay = Math.min(delay * 2, 60000);
      } else if (pending) {
        schedule(0);
      }
    }
  }
  return {
    enqueue(snapshot: GameSaveSnapshot, immediate = false) {
      pending = snapshot;
      if (immediate) void flush();
      else schedule(600);
    },
    flush,
    dispose() { stopped = true; clearTimeout(timer); },
  };
}

async function readHost(storage: HostStorage) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      storage.read(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Host save read timed out')), 10000);
      }),
    ]);
  } finally { clearTimeout(timer); }
}

export async function connectHostStorage(storage: HostStorage, prompts: StartupPrompts, startMutation = getSaveMutation()) {
  let host: GameSaveSnapshot | null;
  for (;;) {
    let raw: unknown;
    try {
      raw = await readHost(storage);
    } catch {
      hostFailed(true);
      if (await prompts.unavailable('read') === 'local') {
        // A successful read is required before overwriting a potentially healthy host save.
        deferHostComparison();
        return undefined;
      }
      continue;
    }
    host = decodeGameSnapshot(raw);
    if (raw != null && !host) {
      hostFailed(true);
      if (await prompts.unavailable('invalid') === 'retry') continue;
      // The player explicitly chose local recovery after a successful read of an unusable save.
    }
    hostFailed(false);
    break;
  }
  const local = getGameSnapshot();
  let publish: GameSaveSnapshot | null = null;
  const hint = getHostSyncHint();
  if (getSaveMutation() !== startMutation || (local && hint === 'reset')) {
    publish = checkpointGameSave(host?.revision ?? 0);
  } else if (!host) {
    if (local) publish = local.revision ? local : checkpointGameSave(0);
  } else if (local && (hint === 'unverified' || !local.revision || !host.revision || local.revision === host.revision) &&
      !sameGameProgress(local, host)) {
    // An offline branch, an unstamped v1 save, or two equal-revision forks have no reliable ordering.
    const choice = await prompts.chooseSave(local, host);
    const useHost = getSaveMutation() === startMutation && choice === 'host';
    if (useHost) adoptHostSnapshot(host);
    publish = checkpointGameSave(host.revision, useHost ? local : host);
  } else if (!local || host.revision > local.revision) {
    adoptHostSnapshot(host);
    if (!host.revision) publish = checkpointGameSave(0);
  } else if (local.revision > host.revision) {
    publish = local;
  } else if (!local.revision) {
    publish = checkpointGameSave(0);
  } else {
    acknowledgeHostSave(local);
  }

  const writer = createHostWriter(value => storage.write(value));
  const unsubscribe = setExternalSaveListener(writer.enqueue);
  if (publish) writer.enqueue(publish, true);
  return {
    flush: writer.flush,
    dispose() { unsubscribe(); writer.dispose(); },
  };
}
