import React, { useEffect, useRef, useState } from 'react';
import type { VisualParams } from '../types/celestial';
import { GRID_THUMB_SIZE, requestThumbnail } from '../render/thumbnails';
import { renderFrame } from '../render/renderClient';
import { telemetry } from '../telemetry';

interface LiveCelestialCanvasProps {
  visual: VisualParams;
  className?: string;
  interactive?: boolean;
  initialZoom?: number;
  paused?: boolean;
  previewIdentity?: string;
}

export const LiveCelestialCanvas: React.FC<LiveCelestialCanvasProps> = ({
  visual,
  className = '',
  interactive = true,
  initialZoom = 1,
  paused = false,
  previewIdentity,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const visualRef = useRef(visual);
  const startTs = useRef(performance.now());
  useEffect(() => { visualRef.current = visual; }, [visual]);
  const orbitRef = useRef({
    yaw: 0.28,
    pitch: 0.26,
    velYaw: 0,
    velPitch: 0,
    zoom: initialZoom,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || paused) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;
    let active = true;
    let hasLiveFrame = false;
    const controller = new AbortController();
    let raf = 0;
    let width = 0;
    let height = 0;
    let fpsFrames = 0;
    let fpsWindowStart = performance.now();
    let fpsReported = false;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      width = Math.max(120, Math.round(rect.width * dpr));
      height = Math.max(120, Math.round(rect.height * dpr));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    const initialVisual = visualRef.current;
    if (previewIdentity) {
      void requestThumbnail(previewIdentity, initialVisual, GRID_THUMB_SIZE, false, controller.signal).then(image => {
        if (!active || hasLiveFrame || initialVisual !== visualRef.current) return;
        const side = Math.min(width, height);
        ctx.fillStyle = '#03060f';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(image, (width - side) / 2, (height - side) / 2, side, side);
      }).catch(() => {});
    }
    const tick = async (now: number) => {
      const o = orbitRef.current;
      if (!o.dragging && (Math.abs(o.velYaw) > 0.0002 || Math.abs(o.velPitch) > 0.0002)) {
        o.yaw += o.velYaw;
        o.pitch += o.velPitch;
        o.velYaw *= 0.91;
        o.velPitch *= 0.91;
      }
      const v = visualRef.current;
      try {
        const { image } = await renderFrame({ visual: v, width, height, time: (now - startTs.current) / 1000,
          yaw: o.yaw, pitch: o.pitch, zoom: o.zoom, quality: 'live' }, controller.signal);
        if (active && v === visualRef.current) {
          ctx.drawImage(image, 0, 0, width, height);
          hasLiveFrame = true;
          if (!fpsReported) {
            fpsFrames += 1;
            const elapsed = performance.now() - fpsWindowStart;
            if (elapsed >= 2000 && fpsFrames >= 4) {
              telemetry.trackFpsSample((fpsFrames * 1000) / elapsed);
              fpsReported = true;
            }
          }
        }
        if ('close' in image) image.close();
      } catch (error) {
        if (!controller.signal.aborted) throw error;
      } finally {
        if (active) raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      active = false;
      controller.abort();
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [paused, previewIdentity]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    orbitRef.current.dragging = true;
    orbitRef.current.velYaw = 0;
    orbitRef.current.velPitch = 0;
    orbitRef.current.lastX = e.clientX;
    orbitRef.current.lastY = e.clientY;
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive || !orbitRef.current.dragging) return;
    e.stopPropagation();
    const dx = e.clientX - orbitRef.current.lastX;
    const dy = e.clientY - orbitRef.current.lastY;
    orbitRef.current.lastX = e.clientX;
    orbitRef.current.lastY = e.clientY;
    const dYaw = -dx * 0.0115;
    const dPitch = dy * 0.0115;
    orbitRef.current.yaw += dYaw;
    orbitRef.current.pitch += dPitch;
    orbitRef.current.velYaw = dYaw * 0.45;
    orbitRef.current.velPitch = dPitch * 0.45;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    orbitRef.current.dragging = false;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    orbitRef.current.yaw = 0.28;
    orbitRef.current.pitch = 0.26;
    orbitRef.current.velYaw = 0;
    orbitRef.current.velPitch = 0;
    orbitRef.current.zoom = initialZoom;
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !interactive) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const delta = Math.abs(e.deltaY) < 40
        ? -e.deltaY * 0.0025
        : e.deltaY > 0
          ? -0.09
          : 0.09;
      orbitRef.current.zoom = Math.max(0.7, Math.min(1.75, orbitRef.current.zoom + delta));
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [interactive]);

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDoubleClick={handleDoubleClick}
      className={`block w-full h-full touch-none select-none ${
        interactive ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : ''
      } ${className}`}
    />
  );
};
