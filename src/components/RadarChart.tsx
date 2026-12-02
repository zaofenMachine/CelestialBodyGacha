import React from 'react';
import {
  DIMENSION_KEYS,
  type DimensionKey,
  type DimensionScore,
  type Language,
  type Rarity,
} from '../types/celestial';
import { DIMENSION_LABELS, RARITY_COLORS, pickText } from '../i18n';

interface RadarChartProps {
  dimensions: Record<DimensionKey, DimensionScore>;
  rarity: Rarity;
  lang: Language;
  selectedKey?: DimensionKey | null;
  onSelectAxis?: (key: DimensionKey) => void;
  compact?: boolean;
}

export const RadarChart: React.FC<RadarChartProps> = ({
  dimensions,
  rarity,
  lang,
  selectedKey,
  onSelectAxis,
  compact = false,
}) => {
  const size = compact ? 186 : 230;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = compact ? 54 : 68;

  const angleFor = (idx: number) => -Math.PI / 2 + (idx * Math.PI * 2) / 6;

  // Map score (0..180) smoothly onto radius (0.14..1.0)
  const normScore = (score: number) => Math.max(0.14, Math.min(1, score / 172));

  const ringPoints = (scale: number) =>
    DIMENSION_KEYS.map((_, i) => {
      const a = angleFor(i);
      return `${(cx + Math.cos(a) * maxR * scale).toFixed(1)},${(cy + Math.sin(a) * maxR * scale).toFixed(1)}`;
    }).join(' ');

  const dataCoords = DIMENSION_KEYS.map((key, i) => {
    const a = angleFor(i);
    const r = maxR * normScore(dimensions[key].score);
    return {
      key,
      dim: dimensions[key],
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * r,
      lx: cx + Math.cos(a) * (maxR + (compact ? 25 : 32)),
      ly: cy + Math.sin(a) * (maxR + (compact ? 21 : 26)),
      ax: cx + Math.cos(a) * maxR,
      ay: cy + Math.sin(a) * maxR,
    };
  });

  const accent = RARITY_COLORS[rarity].hex;

  return (
    <div className="relative flex items-center justify-center select-none">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="overflow-visible"
      >
        <defs>
          <radialGradient id={`radarFill-${rarity}`} cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor={accent} stopOpacity="0.45" />
            <stop offset="100%" stopColor={accent} stopOpacity="0.12" />
          </radialGradient>
        </defs>

        {/* Hexagonal grid rings */}
        {[0.33, 0.66, 1].map((s) => (
          <polygon
            key={s}
            points={ringPoints(s)}
            fill="none"
            stroke="rgba(148, 163, 184, 0.22)"
            strokeWidth={s === 1 ? 1.1 : 0.75}
            strokeDasharray={s === 0.66 ? '2,2' : undefined}
          />
        ))}

        {/* Axis spokes */}
        {dataCoords.map((pt) => (
          <line
            key={pt.key}
            x1={cx}
            y1={cy}
            x2={pt.ax}
            y2={pt.ay}
            stroke={selectedKey === pt.key ? accent : 'rgba(148, 163, 184, 0.18)'}
            strokeWidth={selectedKey === pt.key ? 1.4 : 0.8}
          />
        ))}

        {/* Data polygon */}
        <polygon
          points={dataCoords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
          fill={`url(#radarFill-${rarity})`}
          stroke={accent}
          strokeWidth={1.8}
          strokeLinejoin="round"
        />

        {/* Vertices + interactive labels */}
        {dataCoords.map((pt) => {
          const dimColor = RARITY_COLORS[pt.dim.rarity].hex;
          const isHigh = pt.dim.rarity !== 'N';
          const isSelected = selectedKey === pt.key;
          return (
            <g
              key={pt.key}
              onClick={(e) => {
                e.stopPropagation();
                onSelectAxis?.(pt.key);
              }}
              className={onSelectAxis ? 'cursor-pointer group' : ''}
            >
              {/* Vertex dot */}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isSelected ? 4.4 : isHigh ? 3.2 : 2.4}
                fill={dimColor}
                stroke="#060913"
                strokeWidth="1.2"
              />

              {/* Invisible larger hit area on label */}
              <rect
                x={pt.lx - 30}
                y={pt.ly - 14}
                width={60}
                height={28}
                rx={6}
                fill={isSelected ? 'rgba(255,255,255,0.1)' : 'transparent'}
              />

              <text
                x={pt.lx}
                y={pt.ly - 3}
                textAnchor="middle"
                className="fill-slate-300 group-hover:fill-white transition-colors"
                style={{ fontSize: compact ? '10px' : '11px', fontWeight: 500 }}
              >
                {pickText(DIMENSION_LABELS[pt.key], lang)}
              </text>
              <text
                x={pt.lx}
                y={pt.ly + 10}
                textAnchor="middle"
                className="font-mono-sci"
                style={{
                  fontSize: compact ? '10.5px' : '11.5px',
                  fontWeight: 700,
                  fill: isHigh ? dimColor : '#cbd5e1',
                }}
              >
                {Math.round(pt.dim.score)}
                {pt.dim.rarity !== 'N' ? ` ${pt.dim.rarity}` : ''}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
