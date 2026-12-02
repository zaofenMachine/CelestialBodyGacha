import React, { useEffect, useRef } from 'react';
import type { Rarity } from '../types/celestial';
import { RARITY_COLORS } from '../i18n';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  star4: boolean;
}

type BurstListener = (payload: { x: number; y: number; rarity: Rarity; count?: number }) => void;
const listeners = new Set<BurstListener>();

export function emitFxBurst(x: number, y: number, rarity: Rarity, count = 28): void {
  listeners.forEach((fn) => fn({ x, y, rarity, count }));
}

export const StarfieldCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const stars = Array.from({ length: 110 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.5 + Math.random() * 1.4,
      alpha: 0.15 + Math.random() * 0.65,
      twinkleSpeed: 0.4 + Math.random() * 1.8,
      phase: Math.random() * Math.PI * 2,
      driftY: -0.04 - Math.random() * 0.11,
      hue: Math.random() < 0.2 ? '#fde68a' : Math.random() < 0.45 ? '#bae6fd' : '#f8fafc',
    }));

    const particles: Particle[] = [];

    const onBurst: BurstListener = ({ x, y, rarity, count = 32 }) => {
      const baseColor = RARITY_COLORS[rarity].hex;
      const palette =
        rarity === 'UR'
          ? ['#22d3ee', '#f472b6', '#fde047', '#a855f7', '#ffffff']
          : rarity === 'SSR'
            ? ['#fde047', '#f59e0b', '#fff7ed', '#fbbf24']
            : [baseColor, '#ffffff'];

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = 1.6 + Math.random() * (rarity === 'UR' ? 7.5 : rarity === 'SSR' ? 6 : 4.2);
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.2,
          size: 1.8 + Math.random() * (rarity === 'UR' || rarity === 'SSR' ? 4.4 : 2.6),
          life: 0,
          maxLife: 0.7 + Math.random() * 0.85,
          color: palette[i % palette.length],
          star4: i % 2 === 0,
        });
      }
    };

    listeners.add(onBurst);

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    let rafId = 0;
    let lastTs = performance.now();

    const drawFourPointStar = (x: number, y: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(x, y - r * 1.9);
      ctx.quadraticCurveTo(x, y, x + r * 1.9, y);
      ctx.quadraticCurveTo(x, y, x, y + r * 1.9);
      ctx.quadraticCurveTo(x, y, x - r * 1.9, y);
      ctx.quadraticCurveTo(x, y, x, y - r * 1.9);
      ctx.closePath();
      ctx.fill();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const t = now * 0.001;

      ctx.clearRect(0, 0, width, height);

      // Ambient twinkling background stars
      for (const s of stars) {
        s.y += s.driftY;
        if (s.y < -4) {
          s.y = height + 4;
          s.x = Math.random() * width;
        }
        const a = s.alpha * (0.55 + 0.45 * Math.sin(t * s.twinkleSpeed + s.phase));
        ctx.globalAlpha = a;
        ctx.fillStyle = s.hue;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Active FX burst particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        const prog = p.life / p.maxLife;
        p.vx *= 0.965;
        p.vy = p.vy * 0.965 - 0.025; // slight cosmic updraft
        p.x += p.vx;
        p.y += p.vy;

        ctx.globalAlpha = (1 - prog) * 0.95;
        ctx.fillStyle = p.color;
        if (p.star4) {
          drawFourPointStar(p.x, p.y, p.size * (1 - prog * 0.45));
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1 - prog * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      listeners.delete(onBurst);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-[1]"
      aria-hidden="true"
    />
  );
};
