import { CelestialRenderer } from './shaderRenderer';
import type { FrameRequest, FrameReply } from './renderFrame';

let renderer: CelestialRenderer | undefined;
let surface: OffscreenCanvas | undefined;
let contextLostObserved = false;

const active = new Set<number>();

self.onmessage = async ({ data }: MessageEvent<FrameRequest | { cancel: number }>) => {
  if ('cancel' in data) {
    active.delete(data.cancel);
    return;
  }
  const { id, frame, assetBase } = data;
  active.add(id);
  try {
    if (!surface) {
      surface = new OffscreenCanvas(1, 1);
      if (typeof surface.addEventListener === 'function') {
        surface.addEventListener('webglcontextlost', (event) => {
          event.preventDefault();
          contextLostObserved = true;
        });
      }
    }
    renderer ??= new CelestialRenderer(surface, assetBase);
    const state = await renderer.prepare(frame);
    if (!active.has(id)) return;
    renderer.draw(frame, state);
    const bitmap = surface.transferToImageBitmap();
    const compileMs = renderer.consumeCompileMs();
    const reply: FrameReply = compileMs !== undefined
      ? { id, bitmap, complete: state.complete, compileMs }
      : { id, bitmap, complete: state.complete };
    self.postMessage(reply, { transfer: [bitmap] });
  } catch (error) {
    if (!active.has(id)) return;
    const message = String(error);
    const lost = contextLostObserved || /context lost/i.test(message);
    contextLostObserved = false;
    const reply: FrameReply = { id, error: message, ...(lost ? { contextLost: true } : {}) };
    self.postMessage(reply);
  } finally {
    active.delete(id);
  }
};
