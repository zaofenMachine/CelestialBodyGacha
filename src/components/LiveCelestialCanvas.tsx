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
  onSurfaceMapRendered?: (visual: VisualParams | null) => void;
}

const MIN_ZOOM = 0.7;
const MAX_ZOOM = 2.0;

function clampZoom(value: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value));
}

export const LiveCelestialCanvas: React.FC<LiveCelestialCanvasProps> = ({
  visual,
  className = '',
  interactive = true,
  initialZoom = 1,
  paused = false,
  previewIdentity,
  onSurfaceMapRendered,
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
    zoom: clampZoom(initialZoom),
    dragging: false,
    pinching: false,
    lastX: 0,
    lastY: 0,
    pinchStartDist: 0,
    pinchStartZoom: clampZoom(initialZoom),
  });
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const tapRef = useRef({
    downX: 0,
    downY: 0,
    moved: false,
    hadMultiTouch: false,
    lastTapAt: 0,
    lastTapX: 0,
    lastTapY: 0,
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
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : undefined;
    if (observer) observer.observe(canvas);
    else window.addEventListener('resize', resize);
    // A live view owns its blit surface. Thumbnail snapshots must remain independently owned.
    const liveSurface = document.createElement('canvas');
    let reportedMap: VisualParams | null | undefined;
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
        const { image, complete } = await renderFrame({ visual: v, width, height, time: (now - startTs.current) / 1000,
          yaw: o.yaw, pitch: o.pitch, zoom: o.zoom, quality: 'live' }, controller.signal, liveSurface);
        if (active && v === visualRef.current) {
          ctx.drawImage(image, 0, 0, width, height);
          hasLiveFrame = true;
          const mapped = complete && v.surfaceTextureKey ? v : null;
          if (mapped !== reportedMap) {
            reportedMap = mapped;
            onSurfaceMapRendered?.(mapped);
          }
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
      observer?.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, [paused, previewIdentity, onSurfaceMapRendered]);

  const resetOrbit = () => {
    orbitRef.current.yaw = 0.28;
    orbitRef.current.pitch = 0.26;
    orbitRef.current.velYaw = 0;
    orbitRef.current.velPitch = 0;
    orbitRef.current.zoom = clampZoom(initialZoom);
  };

  const getPinchDistance = (): number => {
    const pts = Array.from(pointersRef.current.values());
    if (pts.length < 2) return 0;
    return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Some mobile WebViews throw if pointer capture is unavailable
    }
    const pointers = pointersRef.current;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 1) {
      orbitRef.current.dragging = true;
      orbitRef.current.pinching = false;
      orbitRef.current.velYaw = 0;
      orbitRef.current.velPitch = 0;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      tapRef.current.downX = e.clientX;
      tapRef.current.downY = e.clientY;
      tapRef.current.moved = false;
      tapRef.current.hadMultiTouch = false;
      setIsDragging(true);
    } else if (pointers.size >= 2) {
      orbitRef.current.dragging = true;
      orbitRef.current.pinching = true;
      orbitRef.current.velYaw = 0;
      orbitRef.current.velPitch = 0;
      orbitRef.current.pinchStartDist = getPinchDistance();
      orbitRef.current.pinchStartZoom = orbitRef.current.zoom;
      tapRef.current.hadMultiTouch = true;
      setIsDragging(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive) return;
    const pointers = pointersRef.current;
    if (!pointers.has(e.pointerId)) return;
    e.stopPropagation();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size >= 2) {
      const dist = getPinchDistance();
      if (orbitRef.current.pinchStartDist <= 8) {
        orbitRef.current.pinchStartDist = dist;
        orbitRef.current.pinchStartZoom = orbitRef.current.zoom;
      } else if (dist > 8) {
        orbitRef.current.zoom = clampZoom(orbitRef.current.pinchStartZoom * (dist / orbitRef.current.pinchStartDist));
      }
      orbitRef.current.velYaw = 0;
      orbitRef.current.velPitch = 0;
      return;
    }

    if (!orbitRef.current.dragging || orbitRef.current.pinching) return;
    const dx = e.clientX - orbitRef.current.lastX;
    const dy = e.clientY - orbitRef.current.lastY;
    orbitRef.current.lastX = e.clientX;
    orbitRef.current.lastY = e.clientY;
    if (Math.hypot(e.clientX - tapRef.current.downX, e.clientY - tapRef.current.downY) > 10) {
      tapRef.current.moved = true;
    }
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
    const pointers = pointersRef.current;
    const wasTracked = pointers.delete(e.pointerId);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release errors
      }
    }

    if (pointers.size >= 2) {
      orbitRef.current.pinchStartDist = getPinchDistance();
      orbitRef.current.pinchStartZoom = orbitRef.current.zoom;
      orbitRef.current.velYaw = 0;
      orbitRef.current.velPitch = 0;
      return;
    }

    if (pointers.size === 1) {
      // Transition cleanly back to 1-finger orbit without jumping
      const [remaining] = pointers.values();
      orbitRef.current.pinching = false;
      orbitRef.current.dragging = true;
      orbitRef.current.lastX = remaining.x;
      orbitRef.current.lastY = remaining.y;
      orbitRef.current.velYaw = 0;
      orbitRef.current.velPitch = 0;
      return;
    }

    // All pointers lifted
    orbitRef.current.dragging = false;
    orbitRef.current.pinching = false;
    setIsDragging(false);

    // Touch double-tap to reset camera & zoom (dblclick is unreliable on touch-action: none WebViews)
    if (wasTracked && e.type === 'pointerup' && e.pointerType === 'touch' && !tapRef.current.moved && !tapRef.current.hadMultiTouch) {
      const now = performance.now();
      const dt = now - tapRef.current.lastTapAt;
      const dist = Math.hypot(e.clientX - tapRef.current.lastTapX, e.clientY - tapRef.current.lastTapY);
      if (dt > 0 && dt < 320 && dist < 28) {
        tapRef.current.lastTapAt = 0;
        resetOrbit();
      } else {
        tapRef.current.lastTapAt = now;
        tapRef.current.lastTapX = e.clientX;
        tapRef.current.lastTapY = e.clientY;
      }
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    resetOrbit();
  };

  useEffect(() => {
    if (!paused) return;
    pointersRef.current.clear();
    orbitRef.current.dragging = false;
    orbitRef.current.pinching = false;
    setIsDragging(false);
  }, [paused]);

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
      orbitRef.current.zoom = clampZoom(orbitRef.current.zoom + delta);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        e.preventDefault();
      }
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('touchmove', onTouchMove);
    };
  }, [interactive]);

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onLostPointerCapture={handlePointerUp}
      onDoubleClick={handleDoubleClick}
      className={`block w-full h-full touch-none select-none ${
        interactive ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : ''
      } ${className}`}
    />
  );
};
