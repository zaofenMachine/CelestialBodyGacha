import React, { useEffect, useRef, useState } from 'react';
import type { VisualParams } from '../types/celestial';
import { requestThumbnail } from '../render/thumbnails';

interface CelestialThumbProps {
  cacheKey: string;
  visual: VisualParams;
  size?: number;
  className?: string;
  alt?: string;
}

export const CelestialThumb: React.FC<CelestialThumbProps> = React.memo(
  ({ cacheKey, visual, size = 200, className = '', alt = '' }) => {
    const ref = useRef<HTMLCanvasElement>(null);
    const [painted, setPainted] = useState('');
    const key = cacheKey + ':' + size;
    useEffect(() => {
      const controller = new AbortController();
      void requestThumbnail(cacheKey, visual, size, false, controller.signal).then(image => {
        const canvas = ref.current;
        if (controller.signal.aborted || !canvas) return;
        canvas.getContext('2d')!.drawImage(image, 0, 0);
        setPainted(key);
      }).catch(() => {});
      return () => controller.abort();
    }, [cacheKey, visual, size, key]);

    const [r, g, b] = visual.primaryColor;
    const glow = `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, 0.35)`;
    return (
      <div className={`relative overflow-hidden bg-[#040711] flex items-center justify-center ${className}`}
        style={{ boxShadow: `inset 0 0 28px ${glow}` }}>
        <canvas ref={ref} width={size} height={size} role="img" aria-label={alt}
          className={`w-full h-full object-cover select-none ${painted === key ? '' : 'invisible'}`} />
        {painted !== key && <div className="absolute w-10 h-10 rounded-full animate-pulse" style={{ background: glow }} />}
      </div>
    );
  },
);

CelestialThumb.displayName = 'CelestialThumb';
