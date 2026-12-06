import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Sparkles, ZoomIn, ZoomOut } from 'lucide-react';
import type { CelestialBody } from '../types/celestial';
import { RARITY_COLORS, UI_STRINGS, formatTemp, pickText } from '../i18n';
import { blackbodyRgb } from '../core/generator';
import { SUBTYPE_MAP } from '../data/taxonomy';
import { useGameStore } from '../store/gameStore';
import { audioSynth } from '../render/audioSynth';

// Standard astronomical H-R axes:
// X axis: Surface Temperature 50,000K (left) -> 2,000K (right) [log10 reversed!]
// Y axis: Luminosity 10^-5 L_sun (bottom) -> 10^7 L_sun (top) [log10]
const MIN_LOG_T = Math.log10(2000);
const MAX_LOG_T = Math.log10(50000);
const MIN_LOG_L = -5;
const MAX_LOG_L = 7;

function chartLayout(width: number, height: number, left: number) {
  const pad = { top: 34, right: 24, bottom: 48, left };
  const plotWidth = width - pad.left - pad.right;
  const plotHeight = height - pad.top - pad.bottom;
  return {
    width, height, pad, plotWidth, plotHeight,
    tempToX(tempK: number) {
      const lt = Math.log10(Math.max(2000, Math.min(50000, tempK)));
      return pad.left + (MAX_LOG_T - lt) / (MAX_LOG_T - MIN_LOG_T) * plotWidth;
    },
    lumToY(lumSolar: number) {
      const ll = Math.log10(Math.max(1e-5, Math.min(1e7, lumSolar)));
      return pad.top + (MAX_LOG_L - ll) / (MAX_LOG_L - MIN_LOG_L) * plotHeight;
    },
  };
}
const desktopChart = chartLayout(860, 540, 68);
const mobileChart = chartLayout(365, 300, 46);
const mobileQuery = '(max-width: 639px)';
const INITIAL_VIEW = { zoom: 1, panX: 0, panY: 0 };
const clampZoom = (value: number) => Math.max(1, Math.min(3.2, value));
const TAP_SLOP_PX = 5;

type ScreenPoint = { clientX: number; clientY: number };

function gestureAt(first: ScreenPoint, second = first) {
  return {
    x: (first.clientX + second.clientX) / 2,
    y: (first.clientY + second.clientY) / 2,
    span: Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY),
  };
}

const TEMP_TICKS = [40000, 20000, 10000, 6000, 3500, 2200];
const LUM_TICKS = [-4, -2, 0, 2, 4, 6];
const SPECTRAL_HEADER = [
  { label: 'O', temp: 36000, color: '#60a5fa' },
  { label: 'B', temp: 18000, color: '#93c5fd' },
  { label: 'A', temp: 9200, color: '#e0f2fe' },
  { label: 'F', temp: 6800, color: '#fef9c3' },
  { label: 'G', temp: 5600, color: '#fde047' },
  { label: 'K', temp: 4300, color: '#fb923c' },
  { label: 'M', temp: 2900, color: '#f87171' },
];

export const HRDiagram: React.FC = () => {
  const { language: lang, cards, reconstructBody, openCardDetail } = useGameStore();
  const [layout, setLayout] = useState(() => window.matchMedia(mobileQuery).matches ? mobileChart : desktopChart);
  const { width: SVG_W, height: SVG_H, pad: PAD, plotWidth: PLOT_W, plotHeight: PLOT_H, tempToX, lumToY } = layout;
  const compact = layout === mobileChart;
  const svgRef = useRef<SVGSVGElement>(null);
  const suppressStarClick = useRef(false);
  const [view, setView] = useState(INITIAL_VIEW);
  const { zoom, panX, panY } = view;
  const [hovered, setHovered] = useState<CelestialBody | null>(null);

  const stars = useMemo(() => {
    return cards
      .filter((c) => c.category === 'star')
      .map(card => {
        const body = reconstructBody(card);
        const rgb = blackbodyRgb(body.physics.surfaceTempK).map(channel => Math.round(channel * 255));
        return { body, source: card.source, color: `rgb(${rgb.join(',')})` };
      });
  }, [cards, reconstructBody]);

  const realStarsCount = useMemo(() => stars.filter(s => s.body.isReal).length, [stars]);

  useEffect(() => {
    const media = window.matchMedia(mobileQuery);
    const resize = () => {
      setLayout(media.matches ? mobileChart : desktopChart);
      setView(INITIAL_VIEW);
    };
    media.addListener(resize); // Safari 12 MediaQueryList uses addListener.
    return () => media.removeListener(resize);
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const contacts = new Map<number, ScreenPoint>();
    let previous: ReturnType<typeof gestureAt> | null = null;

    const updateGesture = (phase: 'move' | 'rebase') => {
      const [first, second] = contacts.values();
      const before = previous;
      if (!first) {
        previous = null;
        return;
      }
      if (!before) suppressStarClick.current = false;
      if (second) suppressStarClick.current = true;
      const next = gestureAt(first, second);
      if (phase === 'rebase' || !before) {
        previous = next;
        return;
      }
      if (!suppressStarClick.current && Math.hypot(next.x - before.x, next.y - before.y) < TAP_SLOP_PX) return;
      suppressStarClick.current = true;
      previous = next;

      // The SVG uses xMidYMid meet, so portrait phones have space above and below the plot.
      const rect = svg.getBoundingClientRect();
      const scale = Math.min(rect.width / SVG_W, rect.height / SVG_H);
      if (!scale) return;
      const anchorX = (before.x - rect.left - rect.width / 2) / scale;
      const anchorY = (before.y - rect.top - rect.height / 2) / scale;
      const dx = (next.x - before.x) / scale;
      const dy = (next.y - before.y) / scale;
      const ratio = before.span > 1 && next.span > 1 ? next.span / before.span : 1;
      setView(current => {
        const zoom = clampZoom(current.zoom * ratio);
        const factor = zoom / current.zoom;
        // Keep the chart position under the old midpoint beneath the moving fingers.
        return {
          zoom,
          panX: anchorX + dx + (current.panX - anchorX) * factor,
          panY: anchorY + dy + (current.panY - anchorY) * factor,
        };
      });
    };

    if (typeof window.PointerEvent === 'function') {
      const down = (e: PointerEvent) => {
        if (e.button !== 0) return;
        contacts.set(e.pointerId, e);
        updateGesture('rebase');
        // Capture on the original target so a tap on a star still clicks that star.
        try {
          (e.target as Element).setPointerCapture(e.pointerId);
        } catch {
          // The window listeners keep tracking in WebViews that cannot capture this target.
        }
      };
      const move = (e: PointerEvent) => {
        if (!contacts.has(e.pointerId)) return;
        contacts.set(e.pointerId, e);
        updateGesture('move');
      };
      const end = (e: PointerEvent) => {
        if (contacts.delete(e.pointerId)) updateGesture('rebase');
      };
      const reset = () => {
        contacts.clear();
        previous = null;
      };
      svg.addEventListener('pointerdown', down);
      window.addEventListener('pointermove', move, true);
      window.addEventListener('pointerup', end, true);
      window.addEventListener('pointercancel', end, true);
      svg.addEventListener('lostpointercapture', end);
      window.addEventListener('blur', reset);
      return () => {
        svg.removeEventListener('pointerdown', down);
        window.removeEventListener('pointermove', move, true);
        window.removeEventListener('pointerup', end, true);
        window.removeEventListener('pointercancel', end, true);
        svg.removeEventListener('lostpointercapture', end);
        window.removeEventListener('blur', reset);
      };
    }

    // Safari 12 dispatches mouse and touch events without Pointer Events.
    const mouseId = -1;
    const mouseDown = (e: MouseEvent) => {
      if (e.button !== 0 || contacts.size) return;
      contacts.set(mouseId, e);
      updateGesture('rebase');
    };
    const mouseMove = (e: MouseEvent) => {
      if (!contacts.has(mouseId)) return;
      contacts.set(mouseId, e);
      updateGesture('move');
    };
    const mouseUp = () => {
      if (contacts.delete(mouseId)) updateGesture('rebase');
    };
    svg.addEventListener('mousedown', mouseDown);
    window.addEventListener('mousemove', mouseMove, true);
    window.addEventListener('mouseup', mouseUp, true);
    window.addEventListener('blur', mouseUp);
    const touch = (e: TouchEvent) => {
      contacts.clear();
      for (const t of Array.from(e.touches)) {
        if (svg.contains(t.target as Node)) contacts.set(t.identifier, t);
      }
      updateGesture(e.type === 'touchmove' ? 'move' : 'rebase');
      if (suppressStarClick.current && e.cancelable) e.preventDefault();
    };
    const events = ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const;
    for (const type of events) svg.addEventListener(type, touch, { passive: false });
    return () => {
      svg.removeEventListener('mousedown', mouseDown);
      window.removeEventListener('mousemove', mouseMove, true);
      window.removeEventListener('mouseup', mouseUp, true);
      window.removeEventListener('blur', mouseUp);
      for (const type of events) svg.removeEventListener(type, touch);
    };
  }, [SVG_W, SVG_H]);

  const stepZoom = (factor: number) => setView(current => ({
    ...current, zoom: clampZoom(Number((current.zoom * factor).toFixed(2))),
  }));

  const vbW = SVG_W / zoom;
  const vbH = SVG_H / zoom;
  const vbX = (SVG_W - vbW) / 2 - panX / zoom;
  const vbY = (SVG_H - vbH) / 2 - panY / zoom;

  const starPoints = useMemo(() => stars.map(({ body: star, source, color: starColor }) => {
    const x = tempToX(star.physics.surfaceTempK);
    const y = lumToY(star.physics.luminositySolar);
    const isHovered = hovered?.uid === star.uid;
    const inspect = () => {
      audioSynth.playHoverTick();
      openCardDetail(star, source);
    };

    return (
      <g
        key={star.uid}
        data-star-point="true"
        role="button"
        tabIndex={0}
        aria-label={pickText(star.name, lang)}
        onMouseEnter={() => setHovered(star)}
        onMouseLeave={() => setHovered(null)}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inspect();
          }
        }}
        onTouchEnd={e => {
          // A WebView can omit the compatibility click immediately after a pan.
          // Cancel it when present so one tap opens the dossier exactly once.
          if (e.cancelable) e.preventDefault();
          if (e.touches.length || suppressStarClick.current) return;
          suppressStarClick.current = true;
          inspect();
        }}
        onClick={(e) => {
          if (suppressStarClick.current && e.detail > 0) return;
          inspect();
        }}
        className="cursor-pointer"
      >
        {/* Glow halo */}
        <circle
          cx={x}
          cy={y}
          r={(star.isReal ? 11 : 7) / Math.sqrt(zoom)}
          fill={starColor}
          opacity={isHovered ? 0.45 : star.isReal ? 0.28 : 0.16}
        />
        {/* Real Star diamond marker */}
        {star.isReal && (
          <rect
            x={x - 5 / Math.sqrt(zoom)}
            y={y - 5 / Math.sqrt(zoom)}
            width={10 / Math.sqrt(zoom)}
            height={10 / Math.sqrt(zoom)}
            transform={`rotate(45 ${x} ${y})`}
            fill="none"
            stroke="#fbbf24"
            strokeWidth={1.3 / Math.sqrt(zoom)}
          />
        )}
        {/* Star core */}
        <circle
          cx={x}
          cy={y}
          r={(isHovered ? 5.6 : star.isReal ? 4.3 : 3.2) / Math.sqrt(zoom)}
          fill={starColor}
          stroke="#ffffff"
          strokeWidth={(isHovered ? 1.5 : 0.7) / Math.sqrt(zoom)}
        />
        {/* Label for real stars */}
        {star.isReal && (
          <text
            x={x + 8 / Math.sqrt(zoom)}
            y={y - 6 / Math.sqrt(zoom)}
            className="fill-amber-200 font-semibold pointer-events-none"
            style={{ fontSize: `${10 / Math.sqrt(zoom)}px` }}
          >
            {pickText(star.name, lang)}
          </text>
        )}
      </g>
    );
  }), [stars, zoom, hovered, lang, openCardDetail, tempToX, lumToY]);

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 pt-3 pb-28 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-white flex items-center gap-2">
            {pickText(UI_STRINGS.nav.hr, lang)}
            <span className="font-mono-sci text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-400/15 text-amber-200 border border-amber-300/35">
              {stars.length} {lang === 'zh' ? '颗恒星' : 'Stars'}
            </span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {lang === 'zh'
              ? `标准天文对数坐标（表面温度 50,000K → 2,000K · 光度 10⁻⁵ ~ 10⁷ L☉）· 实星点亮 ${realStarsCount} 颗 · 单指拖动，双指缩放，轻点星点查看卡片`
              : `Logarithmic Teff (50,000K → 2,000K) vs Luminosity (10⁻⁵–10⁷ L☉) · ${realStarsCount} real stars · Drag to pan, pinch to zoom, tap a star to inspect`}
          </p>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => stepZoom(1.25)}
            className="p-2 rounded-xl bg-slate-900/80 border border-white/12 text-slate-200 hover:text-white cursor-pointer"
            title={lang === 'zh' ? '放大' : 'Zoom in'}
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => stepZoom(0.8)}
            className="p-2 rounded-xl bg-slate-900/80 border border-white/12 text-slate-200 hover:text-white cursor-pointer"
            title={lang === 'zh' ? '缩小' : 'Zoom out'}
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setView(INITIAL_VIEW)}
            className="px-2.5 py-2 rounded-xl bg-slate-900/80 border border-white/12 text-xs text-slate-200 hover:text-white flex items-center gap-1 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            100%
          </button>
        </div>
      </div>

      {/* Interactive SVG Chart */}
      <div className="glass-panel rounded-2xl p-2 sm:p-4 relative overflow-hidden touch-none">
        <svg
          ref={svgRef}
          width={SVG_W}
          height={SVG_H}
          viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
          onPointerLeave={() => setHovered(null)}
          className="block w-full h-auto sm:h-[520px] touch-none select-none cursor-grab active:cursor-grabbing"
        >
          <defs>
            <linearGradient id="mainSeqBand" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.22" />
              <stop offset="50%" stopColor="#fde047" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#f87171" stopOpacity="0.22" />
            </linearGradient>
            <radialGradient id="superGiantBand" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fb923c" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#fb923c" stopOpacity="0.02" />
            </radialGradient>
            <radialGradient id="whiteDwarfBand" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#7dd3fc" stopOpacity="0.02" />
            </radialGradient>
          </defs>

          {/* Plot background */}
          <rect
            x={PAD.left}
            y={PAD.top}
            width={PLOT_W}
            height={PLOT_H}
            rx={10}
            fill="rgba(5, 9, 20, 0.85)"
            stroke="rgba(148, 163, 184, 0.2)"
          />

          {/* Grid lines */}
          {TEMP_TICKS.map((t) => {
            const x = tempToX(t);
            return (
              <g key={t}>
                <line
                  x1={x}
                  y1={PAD.top}
                  x2={x}
                  y2={PAD.top + PLOT_H}
                  stroke="rgba(148, 163, 184, 0.1)"
                  strokeDasharray="3,4"
                />
                <text
                  x={x}
                  y={PAD.top + PLOT_H + 18}
                  textAnchor="middle"
                  className="font-mono-sci fill-slate-400"
                  style={{ fontSize: '10px' }}
                >
                  {compact ? `${t / 1000}k` : `${t.toLocaleString()}K`}
                </text>
              </g>
            );
          })}

          {LUM_TICKS.map((exp) => {
            const y = lumToY(Math.pow(10, exp));
            return (
              <g key={exp}>
                <line
                  x1={PAD.left}
                  y1={y}
                  x2={PAD.left + PLOT_W}
                  y2={y}
                  stroke="rgba(148, 163, 184, 0.1)"
                  strokeDasharray="3,4"
                />
                <text
                  x={PAD.left - 10}
                  y={y + 3}
                  textAnchor="end"
                  className="font-mono-sci fill-slate-400"
                  style={{ fontSize: '10px' }}
                >
                  10^{exp}
                </text>
              </g>
            );
          })}

          {/* Spectral class top markers */}
          {SPECTRAL_HEADER.map((sp) => (
            <text
              key={sp.label}
              x={tempToX(sp.temp)}
              y={PAD.top - 10}
              textAnchor="middle"
              className="font-mono-sci font-bold"
              style={{ fontSize: '12px', fill: sp.color }}
            >
              {sp.label}
            </text>
          ))}

          {/* Astrophysical Region Shaded Guides */}
          {/* Supergiants */}
          <ellipse
            cx={tempToX(7200)}
            cy={lumToY(2e5)}
            rx={PLOT_W * 0.35}
            ry={PLOT_H * 0.12}
            fill="url(#superGiantBand)"
            stroke="rgba(251, 146, 60, 0.2)"
            strokeDasharray="4,4"
          />
          <text
            x={tempToX(5200)}
            y={lumToY(5e5)}
            textAnchor="middle"
            className="fill-orange-300/70 font-semibold"
            style={{ fontSize: '11px' }}
          >
            {lang === 'zh' ? '超巨星区 (Supergiants)' : 'Supergiants'}
          </text>

          {/* Red Giants */}
          <ellipse
            cx={tempToX(4200)}
            cy={lumToY(300)}
            rx={PLOT_W * 0.14}
            ry={PLOT_H * 0.105}
            transform={`rotate(-14 ${tempToX(4200)} ${lumToY(300)})`}
            fill="rgba(248, 113, 113, 0.1)"
            stroke="rgba(248, 113, 113, 0.25)"
            strokeDasharray="4,4"
          />
          <text
            x={tempToX(4000)}
            y={lumToY(750)}
            textAnchor="middle"
            className="fill-rose-300/75 font-semibold"
            style={{ fontSize: '11px' }}
          >
            {lang === 'zh' ? '红巨星支 (Giants)' : 'Red Giants'}
          </text>

          {/* Main Sequence Band */}
          <path
            d={`M ${tempToX(42000)} ${lumToY(5e5)} Q ${tempToX(9500)} ${lumToY(45)} ${tempToX(2600)} ${lumToY(2e-4)}`}
            fill="none"
            stroke="url(#mainSeqBand)"
            strokeWidth={PLOT_H * 0.1}
            strokeLinecap="round"
          />
          <text
            x={tempToX(7400)}
            y={lumToY(1.8)}
            transform={`rotate(29 ${tempToX(7400)} ${lumToY(1.8)})`}
            textAnchor="middle"
            className="fill-amber-200/70 font-semibold"
            style={{ fontSize: '11px' }}
          >
            {lang === 'zh' ? '主序带 (Main Sequence)' : 'Main Sequence'}
          </text>

          {/* White Dwarfs */}
          <ellipse
            cx={tempToX(14500)}
            cy={lumToY(5e-3)}
            rx={PLOT_W * 0.17}
            ry={PLOT_H * 0.084}
            transform={`rotate(18 ${tempToX(14500)} ${lumToY(5e-3)})`}
            fill="url(#whiteDwarfBand)"
            stroke="rgba(125, 211, 252, 0.25)"
            strokeDasharray="4,4"
          />
          <text
            x={tempToX(15000)}
            y={lumToY(1.8e-3)}
            textAnchor="middle"
            className="fill-sky-300/75 font-semibold"
            style={{ fontSize: '11px' }}
          >
            {lang === 'zh' ? '白矮星区 (White Dwarfs)' : 'White Dwarfs'}
          </text>

          {/* Reference Sun crosshair */}
          <g opacity={0.45}>
            <circle cx={tempToX(5772)} cy={lumToY(1)} r={5.5} fill="none" stroke="#fde047" strokeDasharray="2,2" />
            <text
              x={tempToX(5772) + 8}
              y={lumToY(1) + 4}
              className="font-mono-sci fill-amber-200/80"
              style={{ fontSize: '9px' }}
            >
              ☉ (1 L☉, 5772K)
            </text>
          </g>

          {/* Axis titles */}
          <text
            x={PAD.left + PLOT_W / 2}
            y={SVG_H - 12}
            textAnchor="middle"
            className="fill-slate-300 font-semibold"
            style={{ fontSize: '11px' }}
          >
            {lang === 'zh'
              ? '← 更高表面温度 (Teff / K) 更低 →'
              : '← Higher Effective Temperature (Teff / K) Lower →'}
          </text>
          <text
            x={18}
            y={PAD.top + PLOT_H / 2}
            textAnchor="middle"
            transform={`rotate(-90 18 ${PAD.top + PLOT_H / 2})`}
            className="fill-slate-300 font-semibold"
            style={{ fontSize: '11px' }}
          >
            {lang === 'zh' ? '光度 (L / L☉)' : 'Luminosity (L / L☉)'}
          </text>

          {/* Plotted Observed Stars */}
          {starPoints}
        </svg>

        {/* Empty state prompt overlay */}
        {stars.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="glass-panel rounded-2xl px-5 py-3 text-center">
              <Sparkles className="w-5 h-5 text-amber-300 mx-auto mb-1" />
              <div className="text-xs text-slate-200 font-semibold">
                {lang === 'zh'
                  ? '观测到任意恒星后，将永久点亮赫罗图上的对应星点'
                  : 'Draw any star to permanently illuminate it on the H-R Diagram'}
              </div>
            </div>
          </div>
        )}

        {/* Hover Preview Floating Card */}
        {hovered && (
          <div className="pointer-events-none absolute top-4 right-4 z-20 glass-panel rounded-xl p-3 w-56 space-y-1 border border-amber-300/40">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white truncate">
                {pickText(hovered.name, lang)}
              </span>
              <span
                className="font-mono-sci text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/50"
                style={{ color: RARITY_COLORS[hovered.rarity].hex }}
              >
                {hovered.rarity}
              </span>
            </div>
            <div className="text-[11px] text-slate-300">
              {pickText(SUBTYPE_MAP[hovered.subtype].name, lang)}
              {hovered.physics.spectralClass ? ` · ${hovered.physics.spectralClass}` : ''}
            </div>
            <div className="font-mono-sci text-[10px] text-amber-200">
              Teff: {formatTemp(hovered.physics.surfaceTempK)}
            </div>
            <div className="font-mono-sci text-[10px] text-sky-200">
              Lum: {hovered.physics.luminositySolar.toExponential(2)} L☉
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
