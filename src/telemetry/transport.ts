import type { TelemetryBatchPayload, TelemetryTransport } from './types';

export const TELEMETRY_QUEUE_STORAGE_KEY = 'one_in_10e24_telemetry_queue_v1';
const MAX_QUEUED_BATCHES = 24;

export class NoopTelemetryTransport implements TelemetryTransport {
  readonly mode = 'disabled' as const;
  async send(): Promise<boolean> {
    return true;
  }
}

export class LocalTelemetryTransport implements TelemetryTransport {
  readonly mode = 'local' as const;
  async send(): Promise<boolean> {
    // Pure static frontend mode: local rollups are already persisted by the client, zero network calls.
    return true;
  }
}

interface QueuedBatch {
  batch: TelemetryBatchPayload;
  attempts: number;
}

function loadRetryQueue(): QueuedBatch[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(TELEMETRY_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(-MAX_QUEUED_BATCHES) : [];
  } catch {
    return [];
  }
}

function saveRetryQueue(queue: QueuedBatch[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (queue.length === 0) localStorage.removeItem(TELEMETRY_QUEUE_STORAGE_KEY);
    else localStorage.setItem(TELEMETRY_QUEUE_STORAGE_KEY, JSON.stringify(queue.slice(-MAX_QUEUED_BATCHES)));
  } catch {
    // Never interrupt gameplay
  }
}

/**
 * Remote Cloudflare Workers + D1 ready HTTP/Beacon transport with bounded retry queue.
 * All errors (offline, 429 quota exhausted, 5xx) are silently caught so gameplay is never affected.
 */
export class HttpBeaconTelemetryTransport implements TelemetryTransport {
  readonly mode = 'remote' as const;
  private endpoint: string;
  private queue: QueuedBatch[];
  private flushing = false;

  constructor(endpoint: string) {
    this.endpoint = endpoint;
    this.queue = loadRetryQueue();
  }

  private enqueue(batch: TelemetryBatchPayload): void {
    if (this.queue.some((q) => q.batch.batchId === batch.batchId)) return;
    this.queue.push({ batch, attempts: 0 });
    if (this.queue.length > MAX_QUEUED_BATCHES) {
      this.queue = this.queue.slice(-MAX_QUEUED_BATCHES);
    }
    saveRetryQueue(this.queue);
  }

  private async deliver(batch: TelemetryBatchPayload, beacon: boolean): Promise<boolean> {
    const body = JSON.stringify(batch);
    if (beacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      try {
        const blob = new Blob([body], { type: 'application/json' });
        if (navigator.sendBeacon(this.endpoint, blob)) return true;
      } catch {
        // Fall back to keepalive fetch
      }
    }
    if (typeof fetch !== 'function') return false;
    try {
      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: beacon,
        mode: 'cors',
        credentials: 'omit',
      });
      // 2xx or 409 duplicate batchId both count as safely accepted/idempotent
      return response.ok || response.status === 409;
    } catch {
      return false;
    }
  }

  async send(batch: TelemetryBatchPayload, options?: { beacon?: boolean }): Promise<boolean> {
    const beacon = Boolean(options?.beacon);
    this.enqueue(batch);
    if (this.flushing && !beacon) return false;
    this.flushing = true;
    try {
      const remaining: QueuedBatch[] = [];
      let deliveredTarget = false;
      for (const entry of this.queue) {
        const ok = await this.deliver(entry.batch, beacon);
        if (ok) {
          if (entry.batch.batchId === batch.batchId) deliveredTarget = true;
        } else if (entry.attempts < 5) {
          remaining.push({ batch: entry.batch, attempts: entry.attempts + 1 });
        }
        // In beacon unload mode, attempt only the newest few batches to respect browser beacon size limits.
        if (beacon && remaining.length >= 3) break;
      }
      this.queue = remaining.slice(-MAX_QUEUED_BATCHES);
      saveRetryQueue(this.queue);
      return deliveredTarget;
    } catch {
      return false;
    } finally {
      this.flushing = false;
    }
  }
}
