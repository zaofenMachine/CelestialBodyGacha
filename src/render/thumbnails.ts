import type { VisualParams } from '../types/celestial';
import { revision } from '../assets/pack-covers/revision.json';
import { renderFrame } from './renderClient';
import { stillFrame, type RenderFrame } from './renderFrame';
import { readThumbnail, writeThumbnail } from './thumbnailStorage';

export const GRID_THUMB_SIZE = 190;
type FrameSize = Pick<RenderFrame, 'width' | 'height'>;

function dimensions(size: number | FrameSize): FrameSize {
  return typeof size === 'number' ? { width: size, height: size } : size;
}

function thumbnailKey(identity: string, { width, height }: FrameSize, highQuality: boolean) {
  // Existing square entries keep their keys. Wide card artwork has its own projection.
  const resolution = width === height ? width : `${width}x${height}`;
  return [revision, identity, resolution, highQuality ? 'detail' : 'thumb'].join(':');
}

const MEMORY_LIMIT = 220;
const MAX_ACTIVE_BAKES = 10;
const memory = new Map<string, { canvas: HTMLCanvasElement; expires: number }>();
interface ThumbnailJob {
  consumers: Set<AbortSignal>;
  prefetch: boolean;
  result: Promise<HTMLCanvasElement>;
}
const pending = new Map<string, ThumbnailJob>();
const renderQueue: Array<() => void> = [];
let activeRenders = 0;

async function renderWhenNeeded(needed: () => boolean, frame: ReturnType<typeof stillFrame>) {
  if (activeRenders >= MAX_ACTIVE_BAKES) await new Promise<void>(resolve => renderQueue.push(resolve));
  else activeRenders++;
  try {
    if (!needed()) throw new DOMException('Thumbnail left the viewport', 'AbortError');
    return await renderFrame(frame);
  } finally {
    const next = renderQueue.shift();
    if (next) next();
    else activeRenders--;
  }
}

const toPersist = new Map<string, HTMLCanvasElement>();
let writing = false;

function schedulePersistence() {
  if (writing || !toPersist.size) return;
  writing = true;
  const writeOne = async () => {
    try {
      const entry = toPersist.entries().next().value;
      if (!entry) return;
      const [key, canvas] = entry;
      toPersist.delete(key);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
      if (blob) await writeThumbnail(key, blob);
    } catch {
      // Persistence is optional; the decoded canvas stays available in memory.
    } finally {
      writing = false;
      schedulePersistence();
    }
  };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(() => void writeOne(), { timeout: 2000 });
  else setTimeout(() => void writeOne(), 16);
}

function reusableCanvas(image: ImageBitmap | HTMLCanvasElement): HTMLCanvasElement {
  if (image instanceof HTMLCanvasElement) return image;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('bitmaprenderer');
  if (ctx) ctx.transferFromImageBitmap(image);
  else {
    canvas.getContext('2d')!.drawImage(image, 0, 0);
    image.close();
  }
  return canvas;
}

async function decodeThumbnail(blob: Blob) {
  if (typeof createImageBitmap === 'function') return reusableCanvas(await createImageBitmap(blob));
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext('2d')!.drawImage(image, 0, 0);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function load(key: string, frame: RenderFrame, needed: () => boolean) {
  const blob = await readThumbnail(key);
  let canvas: HTMLCanvasElement | undefined;
  let expires = Infinity;
  if (blob) {
    try { canvas = await decodeThumbnail(blob); } catch { /* Regenerate an unreadable entry. */ }
  }
  if (!canvas) {
    const result = await renderWhenNeeded(needed, frame);
    canvas = reusableCanvas(result.image);
    if (result.complete) {
      toPersist.set(key, canvas);
      schedulePersistence();
    } else {
      // Display a missing-texture or 2D fallback immediately, then allow a later visit to retry.
      expires = performance.now() + 5000;
    }
  }
  memory.delete(key);
  memory.set(key, { canvas, expires });
  if (memory.size > MEMORY_LIMIT) {
    const oldest = memory.keys().next().value!;
    memory.delete(oldest);
    toPersist.delete(oldest);
  }
  return canvas;
}

export function hasCachedThumbnail(identity: string, size: number | FrameSize, highQuality = false): boolean {
  const key = thumbnailKey(identity, dimensions(size), highQuality);
  const hit = memory.get(key);
  return Boolean(hit && hit.expires > performance.now());
}

export function requestThumbnail(identity: string, visual: VisualParams, size: number | FrameSize, highQuality = false, signal?: AbortSignal) {
  // body.uid contains the two seed words and the evolution slice. Fixed camera and render time are versioned.
  const extent = dimensions(size);
  const key = thumbnailKey(identity, extent, highQuality);
  const hit = memory.get(key);
  if (hit && hit.expires > performance.now()) {
    memory.delete(key);
    memory.set(key, hit);
    return Promise.resolve(hit.canvas);
  }
  let job = pending.get(key);
  if (!job) {
    const consumers = new Set<AbortSignal>();
    const needed = () => !!pending.get(key)?.prefetch || [...consumers].some(s => !s.aborted);
    const frame = { ...stillFrame(visual, extent.height, highQuality ? 'export' : 'thumbnail'), width: extent.width };
    const result = load(key, frame, needed).finally(() => pending.delete(key));
    job = { consumers, prefetch: false, result };
    pending.set(key, job);
  }
  if (signal) job.consumers.add(signal);
  else job.prefetch = true;
  return job.result;
}
