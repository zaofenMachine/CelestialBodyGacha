import React, { useEffect, useState } from 'react';
import type { VisualParams } from '../types/celestial';
import { getCachedThumbnail, onTextureReady, requestThumbnail } from '../render/shaderRenderer';

interface CelestialThumbProps {
  cacheKey: string;
  visual: VisualParams;
  size?: number;
  className?: string;
  alt?: string;
}

export const CelestialThumb: React.FC<CelestialThumbProps> = React.memo(
  ({ cacheKey, visual, size = 200, className = '', alt = '' }) => {
    const fullKey = `${cacheKey}:${size}`;
    const [src, setSrc] = useState<string | undefined>(() => getCachedThumbnail(fullKey));

    useEffect(() => {
      let alive = true;
      const bake = () => {
        const cached = getCachedThumbnail(fullKey);
        if (cached) {
          setSrc(cached);
          return;
        }
        requestThumbnail(fullKey, visual, size)
          .then((url) => {
            if (alive) setSrc(url);
          })
          .catch(() => {});
      };
      bake();
      const unsub = visual.surfaceTextureKey
        ? onTextureReady((texKey) => {
            if (
              texKey === visual.surfaceTextureKey ||
              texKey === visual.nightTextureKey ||
              texKey === visual.auxTextureKey
            ) {
              bake();
            }
          })
        : undefined;
      return () => {
        alive = false;
        unsub?.();
      };
    }, [fullKey, visual, size]);

    const [r, g, b] = visual.primaryColor;
    const glowColor = `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, 0.35)`;

    return (
      <div
        className={`relative overflow-hidden bg-[#040711] flex items-center justify-center ${className}`}
        style={{ boxShadow: `inset 0 0 28px ${glowColor}` }}
      >
        {src ? (
          <img
            src={src}
            alt={alt}
            draggable={false}
            className="w-full h-full object-cover select-none transition-opacity duration-300 opacity-100"
          />
        ) : (
          <div className="w-10 h-10 rounded-full animate-pulse" style={{ background: glowColor }} />
        )}
      </div>
    );
  },
);

CelestialThumb.displayName = 'CelestialThumb';
