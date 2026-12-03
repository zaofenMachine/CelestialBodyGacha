import { CelestialRenderer } from './shaderRenderer';
import type { FrameRequest, FrameReply } from './renderFrame';

let renderer: CelestialRenderer | undefined;
let surface: OffscreenCanvas | undefined;

const active = new Set<number>();

self.onmessage = async ({ data }: MessageEvent<FrameRequest | { cancel: number }>) => {
  if ('cancel' in data) {
    active.delete(data.cancel);
    return;
  }
  const { id, frame, assetBase } = data;
  active.add(id);
  try {
    surface ??= new OffscreenCanvas(1, 1);
    renderer ??= new CelestialRenderer(surface, assetBase);
    const state = await renderer.prepare(frame);
    if (!active.has(id)) return;
    renderer.draw(frame, state);
    const bitmap = surface.transferToImageBitmap();
    const reply: FrameReply = { id, bitmap, complete: state.complete };
    self.postMessage(reply, { transfer: [bitmap] });
  } catch (error) {
    if (!active.has(id)) return;
    const reply: FrameReply = { id, error: String(error) };
    self.postMessage(reply);
  } finally {
    active.delete(id);
  }
};
