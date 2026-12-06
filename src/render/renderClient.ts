import { renderCelestial2D } from './canvasFallback';
import type { CelestialRenderer } from './shaderRenderer';
import type { FrameReply, FrameRequest, RenderFrame } from './renderFrame';
import { telemetry } from '../telemetry';

export interface RenderedImage {
  image: ImageBitmap | HTMLCanvasElement;
  complete: boolean;
}

let worker: Worker | undefined;
let workerUnavailable = false;
let serial = 0;
const requests = new Map<number, { resolve: (image: RenderedImage) => void; reject: (reason: Error) => void }>();

function isWorkerBlockedByCsp(): boolean {
  if (typeof document === 'undefined') return false;
  // Heybox mini-program sandboxes (both dev preview iframe and production App WebView) enforce worker-src 'none' via HTTP header/meta CSP.
  if (document.documentElement.dataset.heybox === 'true') return true;
  if (typeof window !== 'undefined' && window.parent !== window) return true;
  const cspMeta = document.querySelector('meta[data-heybox-platform-csp], meta[http-equiv="Content-Security-Policy"]');
  const content = cspMeta?.getAttribute('content') ?? '';
  return /\bworker-src\s+[^;]*'none'/i.test(content);
}

function stopWorker(reason: Error) {
  workerUnavailable = true;
  worker?.terminate();
  worker = undefined;
  for (const request of requests.values()) request.reject(reason);
  requests.clear();
}

const assetBase = () => new URL(import.meta.env.BASE_URL, document.baseURI).href;

async function renderInWorker(frame: RenderFrame, signal?: AbortSignal): Promise<RenderedImage> {
  if (!worker) {
    worker = new Worker(new URL('./celestial.worker.ts', import.meta.url), { type: 'module' });
    worker.onerror = event => { event.preventDefault(); stopWorker(new Error(event.message)); };
    worker.onmessageerror = () => stopWorker(new Error('Invalid render worker response'));
    worker.onmessage = ({ data }: MessageEvent<FrameReply>) => {
      if ('error' in data) {
        if (data.contextLost) telemetry.trackWebglContextLost();
        telemetry.trackRenderError();
        stopWorker(new Error(data.error));
        return;
      }
      if (data.compileMs !== undefined) telemetry.trackShaderCompile(data.compileMs);
      const request = requests.get(data.id);
      requests.delete(data.id);
      if (request) request.resolve({ image: data.bitmap, complete: data.complete });
      else data.bitmap.close();
    };
  }
  const id = ++serial;
  const message: FrameRequest = { id, frame, assetBase: assetBase() };
  const transport = worker;
  const cancel = () => {
    const request = requests.get(id);
    if (!request) return;
    requests.delete(id);
    transport.postMessage({ cancel: id });
    request.reject(new DOMException('Viewport paused', 'AbortError'));
  };
  try {
    return await new Promise<RenderedImage>((resolve, reject) => {
      requests.set(id, { resolve, reject });
      signal?.addEventListener('abort', cancel, { once: true });
      transport.postMessage(message);
    });
  } finally {
    signal?.removeEventListener('abort', cancel);
  }
}

let localRenderer: Promise<CelestialRenderer | null> | undefined;
let localCanvas: HTMLCanvasElement | undefined;

function getLocalRenderer() {
  if (!localRenderer) {
    if (!localCanvas) {
      localCanvas = document.createElement('canvas');
      localCanvas.addEventListener('webglcontextlost', event => {
        event.preventDefault();
        telemetry.trackWebglContextLost();
      });
      localCanvas.addEventListener('webglcontextrestored', () => { localRenderer = undefined; });
    }
    const canvas = localCanvas;
    localRenderer = import('./shaderRenderer').then(({ CelestialRenderer }) =>
      new CelestialRenderer(canvas, assetBase())).catch(() => null);
  }
  return localRenderer;
}

export async function renderFrame(frame: RenderFrame, signal?: AbortSignal, liveSurface?: HTMLCanvasElement): Promise<RenderedImage> {
  if (signal?.aborted) throw new DOMException('Viewport paused', 'AbortError');
  if (!workerUnavailable && isWorkerBlockedByCsp()) {
    workerUnavailable = true;
  }
  if (!workerUnavailable && typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' &&
      typeof OffscreenCanvas.prototype.transferToImageBitmap === 'function') {
    try { return await renderInWorker(frame, signal); }
    catch (error) {
      if (signal?.aborted) throw error;
      if (!workerUnavailable) stopWorker(new Error(String(error)));
    }
  }

  const canvas = liveSurface ?? document.createElement('canvas');
  const width = Math.min(1024, Math.max(32, Math.round(frame.width)));
  const height = Math.min(1024, Math.max(32, Math.round(frame.height)));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const renderer = await getLocalRenderer();
  if (renderer) {
    try {
      const state = await renderer.prepare(frame);
      if (signal?.aborted) throw new DOMException('Viewport paused', 'AbortError');
      const compileMs = renderer.consumeCompileMs();
      if (compileMs !== undefined) telemetry.trackShaderCompile(compileMs);
      renderer.draw(frame, state);
      ctx.drawImage(renderer.canvas, 0, 0);
      return { image: canvas, complete: state.complete };
    } catch (error) {
      if (signal?.aborted) throw error;
      telemetry.trackRenderError();
      // A lost or unsupported GL context can still display the procedural 2D view.
    }
  }
  renderCelestial2D(ctx, canvas.width, canvas.height, frame.visual, frame.time);
  return { image: canvas, complete: false };
}
