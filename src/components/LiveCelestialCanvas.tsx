import React, { useEffect, useRef, useState } from 'react';
import type { VisualParams } from '../types/celestial';
import { LiveCelestialViewport } from '../render/shaderRenderer';

interface LiveCelestialCanvasProps {
  visual: VisualParams;
  className?: string;
  interactive?: boolean;
  initialZoom?: number;
}

export const LiveCelestialCanvas: React.FC<LiveCelestialCanvasProps> = ({
  visual,
  className = '',
  interactive = true,
  initialZoom = 1,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportRef = useRef<LiveCelestialViewport | null>(null);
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
    if (!canvas) return;
    const vp = new LiveCelestialViewport(canvas);
    vp.setVisual(visual);
    vp.setOrbit(orbitRef.current.yaw, orbitRef.current.pitch);
    vp.setZoom(orbitRef.current.zoom);
    viewportRef.current = vp;

    let resizeRaf = 0;
    const ro = new ResizeObserver(() => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        vp.resize();
      });
    });
    ro.observe(canvas);

    // Smooth camera inertia after releasing pointer drag
    let inertiaRaf = 0;
    const stepInertia = () => {
      const o = orbitRef.current;
      if (!o.dragging && (Math.abs(o.velYaw) > 0.0002 || Math.abs(o.velPitch) > 0.0002)) {
        o.yaw += o.velYaw;
        o.pitch = Math.max(-1.53, Math.min(1.53, o.pitch + o.velPitch));
        o.velYaw *= 0.91;
        o.velPitch *= 0.91;
        viewportRef.current?.setOrbit(o.yaw, o.pitch);
      }
      inertiaRaf = requestAnimationFrame(stepInertia);
    };
    inertiaRaf = requestAnimationFrame(stepInertia);

    return () => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      if (inertiaRaf) cancelAnimationFrame(inertiaRaf);
      ro.disconnect();
      vp.destroy();
      viewportRef.current = null;
    };
  }, []);

  useEffect(() => {
    viewportRef.current?.setVisual(visual);
  }, [visual]);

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
    // Free 3D spherical orbit: horizontal drags orbit 360°, vertical drags climb right over North & South poles (±87.6°)
    const dYaw = -dx * 0.0115;
    const dPitch = dy * 0.0115;
    orbitRef.current.yaw += dYaw;
    orbitRef.current.pitch = Math.max(-1.53, Math.min(1.53, orbitRef.current.pitch + dPitch));
    orbitRef.current.velYaw = dYaw * 0.45;
    orbitRef.current.velPitch = dPitch * 0.45;
    viewportRef.current?.setOrbit(orbitRef.current.yaw, orbitRef.current.pitch);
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
    viewportRef.current?.setOrbit(0.28, 0.26);
    viewportRef.current?.setZoom(initialZoom);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    const delta = e.deltaY > 0 ? -0.08 : 0.08;
    orbitRef.current.zoom = Math.max(0.7, Math.min(1.75, orbitRef.current.zoom + delta));
    viewportRef.current?.setZoom(orbitRef.current.zoom);
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDoubleClick={handleDoubleClick}
      onWheel={handleWheel}
      className={`block w-full h-full touch-none select-none ${
        interactive ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : ''
      } ${className}`}
    />
  );
};
