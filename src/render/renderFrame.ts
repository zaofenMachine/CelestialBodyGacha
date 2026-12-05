import type { VisualParams } from '../types/celestial';

export type RenderQuality = 'thumbnail' | 'live' | 'export' | 'reference';

export interface RenderFrame {
  visual: VisualParams;
  width: number;
  height: number;
  time: number;
  yaw: number;
  pitch: number;
  zoom: number;
  quality: RenderQuality;
}

export function stillFrame(visual: VisualParams, size: number, quality: RenderQuality = 'thumbnail'): RenderFrame {
  return { visual, width: size, height: size, time: 1.4, yaw: 0.35, pitch: 0.28, zoom: 1.04, quality };
}

export interface FrameRequest {
  id: number;
  frame: RenderFrame;
  assetBase: string;
}

export type FrameReply =
  | { id: number; bitmap: ImageBitmap; complete: boolean; compileMs?: number }
  | { id: number; error: string; contextLost?: boolean };
