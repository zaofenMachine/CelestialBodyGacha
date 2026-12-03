import { useGameStore } from '../store/gameStore';
import React, { useMemo, useRef, useState } from 'react';
import {
  Clock,
  Compass,
  Dna,
  Heart,
  Orbit,
  RotateCcw,
  Ruler,
  Share2,
  Skull,
  Sparkles,
  Waves,
  Wind,
  X,
} from 'lucide-react';
import type {
  CelestialBody,
  CompactCardRecord,
  DimensionKey,
  Language,
  RecordKey,
} from '../types/celestial';
import {
  CATEGORY_LABELS,
  DIMENSION_LABELS,
  RARITY_COLORS,
  RECORD_LABELS,
  UI_STRINGS,
  formatCosmicRank,
  formatDensity,
  formatDistance,
  formatMass,
  formatRadius,
  formatSpinPeriod,
  formatTemp,
  formatTimeGyrCN,
  pickText,
} from '../i18n';
import { SUBTYPE_MAP } from '../data/taxonomy';
import { BIOCHEMISTRY_LABELS, LIFE_COMPLEXITY_LABELS, SOLVENT_LABELS } from '../data/biosphere';
import { previewBodyAtEvolutionProgress } from '../core/generator';
import { LiveCelestialCanvas } from './LiveCelestialCanvas';
import { CelestialThumb } from './CelestialThumb';
import { RadarChart } from './RadarChart';
import { audioSynth } from '../render/audioSynth';

interface CelestialCardProps {
  body: CelestialBody;
  lang: Language;
  mode: 'stack' | 'modal';
  source?: CompactCardRecord['source'] | null;
  isNew?: boolean;
  brokenRecords?: RecordKey[];
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onShare?: () => void;
  onClose?: () => void;
  onInspectFull?: () => void;
  useLiveWebGL?: boolean;
}

const SCALE_ANCHORS = [
  { key: 'everest', radiusKm: 8.848, zh: '珠穆朗玛峰', en: 'Mt. Everest' },
  { key: 'moon', radiusKm: 1737.4, zh: '月球', en: 'Moon' },
  { key: 'earth', radiusKm: 6371, zh: '地球', en: 'Earth' },
  { key: 'jupiter', radiusKm: 69911, zh: '木星', en: 'Jupiter' },
  { key: 'sun', radiusKm: 696340, zh: '太阳', en: 'Sun' },
  { key: 'au', radiusKm: 149597871, zh: '1 天文单位', en: '1 AU' },
] as const;

const SURVIVAL_BADGE_STYLES: Record<CelestialBody['survival']['tier'], string> = {
  instant_vaporize: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
  seconds: 'bg-orange-500/20 text-orange-200 border-orange-400/40',
  minutes: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
  hours_days: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
  habitable_harsh: 'bg-teal-500/20 text-teal-200 border-teal-400/40',
  paradise: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45',
};

export const CelestialCard: React.FC<CelestialCardProps> = ({
  body,
  lang,
  mode,
  source,
  isNew = false,
  brokenRecords = [],
  isFavorite = false,
  onToggleFavorite,
  onShare,
  onClose,
  onInspectFull,
  useLiveWebGL = true,
}) => {
  const paused = useGameStore(s => Boolean(s.shareTarget || s.levelUpModal || s.showOddsModal || s.showNamingModal ||
    (mode === 'stack' && s.selectedCard)));
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [tilting, setTilting] = useState(false);
  const [selectedDim, setSelectedDim] = useState<DimensionKey | null>(null);
  const [showScale, setShowScale] = useState(false);
  const [showEvolution, setShowEvolution] = useState(false);
  const [evoProgress, setEvoProgress] = useState<number>(body.physics.lifeProgress);

  const isEvolutionModified =
    showEvolution && Math.abs(evoProgress - body.physics.lifeProgress) > 0.015;

  const evoPreview = useMemo(() => {
    if (!isEvolutionModified) return null;
    return previewBodyAtEvolutionProgress(body, evoProgress);
  }, [body, evoProgress, isEvolutionModified]);

  const visualIdentity = isEvolutionModified ? body.uid + ':evolution:' + evoProgress : body.uid;
  const activeVisual = evoPreview ? evoPreview.visual : body.visual;
  const activePhysics = evoPreview ? evoPreview.physics : body.physics;
  const activeSurvival = evoPreview ? evoPreview.survival : body.survival;
  const activeStageLabel = evoPreview ? evoPreview.stageLabel : body.timeSlice.stageLabel;

  const subtypeDef = SUBTYPE_MAP[body.subtype];
  const rarityMeta = RARITY_COLORS[body.rarity];

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const el = cardRef.current;
    if (!el) return;
    if ((e.target as HTMLElement).closest('button, input')) {
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
      if (tilting) setTilting(false);
      return;
    }
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const maxY = mode === 'modal' ? 4.5 : 13;
    const maxX = mode === 'modal' ? 3.5 : 10;
    const ry = (px - 0.5) * maxY;
    const rx = (0.5 - py) * maxX;
    el.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
    el.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
    el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
    if (!tilting) setTilting(true);
  };

  const handlePointerLeave = () => {
    const el = cardRef.current;
    if (el) {
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
      el.style.setProperty('--mx', '50%');
      el.style.setProperty('--my', '50%');
    }
    setTilting(false);
  };

  // Scale comparator position on log10 ruler from 0.1 km (-1) to 1e9 km (9)
  const logToPercent = (radiusKm: number) => {
    const val = Math.log10(Math.max(0.05, radiusKm));
    return Math.max(2, Math.min(98, ((val + 1.3) / 10.6) * 100));
  };

  const isModal = mode === 'modal';

  return (
    <div className={`card-3d-stage relative ${isModal ? 'w-full max-w-[440px]' : 'w-[344px] sm:w-[374px]'}`}>
      <div
        ref={cardRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className={`card-3d-body relative rounded-[24px] p-[3px] rarity-frame-${body.rarity} ${
          tilting ? 'is-tilting' : ''
        }`}
      >
        {/* Physical cardstock thickness edges inspired by 100bcards */}
        <i className="card-thickness-edge" style={{ '--z': '-1px' } as React.CSSProperties} />
        <i className="card-thickness-edge" style={{ '--z': '-2px' } as React.CSSProperties} />
        <i className="card-thickness-edge" style={{ '--z': '-3px' } as React.CSSProperties} />

        {/* Inner Specimen Card Body */}
        <div
          className={`relative rounded-[21px] bg-[#0a0f1e] overflow-hidden flex flex-col ${
            isModal ? 'max-h-[86vh] overflow-y-auto' : ''
          }`}
        >
          {/* Holographic glare sheen overlay */}
          <div className="card-holo-overlay absolute inset-0 z-20 rounded-[21px]" />

          {/* Top Visual Viewport (Live 60fps WebGL2 or baked thumbnail) */}
          <div
            className={`relative w-full ${
              isModal ? 'h-[230px] sm:h-[250px]' : 'h-[195px]'
            } bg-[#03050c] shrink-0 overflow-hidden border-b border-white/10`}
          >
            {useLiveWebGL ? (
              <LiveCelestialCanvas visual={activeVisual} previewIdentity={isEvolutionModified ? undefined : body.uid} interactive={isModal} paused={paused} />
            ) : (
              <CelestialThumb
                cacheKey={visualIdentity}
                visual={activeVisual}
                size={320}
                className="w-full h-full"
                alt={pickText(body.name, lang)}
              />
            )}

            {/* Top-left telemetry badges */}
            <div className="absolute top-2.5 left-2.5 z-10 flex flex-wrap gap-1.5 pointer-events-none">
              <span
                className="font-mono-sci text-[10px] font-bold px-2 py-0.5 rounded-full bg-black/65 border backdrop-blur-md"
                style={{ color: rarityMeta.hex, borderColor: `${rarityMeta.hex}66` }}
              >
                {body.rarity}
              </span>
              {body.isReal && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 border border-amber-300/45 backdrop-blur-md">
                  ★ {pickText(UI_STRINGS.realBadge, lang)}
                </span>
              )}
              {body.visual.dysonSwarmIntensity > 0.05 && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/25 text-cyan-100 border border-cyan-300/60 backdrop-blur-md shadow-[0_0_10px_rgba(34,211,238,0.45)]">
                  ☀ {lang === 'zh' ? '戴森云' : 'Dyson Swarm'}
                </span>
              )}
              {body.visual.supercriticalSheen > 0.05 ? (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-fuchsia-500/25 text-fuchsia-100 border border-cyan-300/50 backdrop-blur-md">
                  ◈ {lang === 'zh' ? '超临界流体海' : 'Supercritical'}
                </span>
              ) : body.oceanDetail.hasOcean &&
                !body.oceanDetail.isSubsurface &&
                body.oceanDetail.composition[0] &&
                body.oceanDetail.composition[0].formula !== 'H₂O' ? (
                <span className="font-mono-sci text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-500/25 text-teal-100 border border-teal-300/50 backdrop-blur-md">
                  ≈ {body.oceanDetail.composition[0].formula} {lang === 'zh' ? '异海' : 'Sea'}
                </span>
              ) : null}
              {body.biosphere.hasLife && (
                <span
                  className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-black/70 border backdrop-blur-md flex items-center gap-1"
                  style={{
                    color: LIFE_COMPLEXITY_LABELS[body.biosphere.complexity].color,
                    borderColor: `${LIFE_COMPLEXITY_LABELS[body.biosphere.complexity].color}77`,
                  }}
                >
                  <Dna className="w-2.5 h-2.5" />
                  L{body.biosphere.complexityLevel} · {pickText(LIFE_COMPLEXITY_LABELS[body.biosphere.complexity].short, lang)}
                </span>
              )}
              {isNew && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-400/25 text-emerald-200 border border-emerald-300/50 animate-pulse">
                  {pickText(UI_STRINGS.newBadge, lang)}
                </span>
              )}
              {source === 'shared' && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-cyan-400/20 text-cyan-200 border border-cyan-300/45">
                  {pickText(UI_STRINGS.sharedBadge, lang)}
                </span>
              )}
              {source === 'naming' && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-fuchsia-400/25 text-fuchsia-200 border border-fuchsia-300/45">
                  {pickText(UI_STRINGS.namingBadge, lang)}
                </span>
              )}
            </div>

            {/* Top-right action controls */}
            <div className="absolute top-2.5 right-2.5 z-30 flex items-center gap-1.5">
              {onToggleFavorite && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    audioSynth.playHoverTick();
                    onToggleFavorite();
                  }}
                  title={pickText(UI_STRINGS.favorite, lang)}
                  className={`w-8 h-8 rounded-full flex items-center justify-center border backdrop-blur-md transition-all cursor-pointer ${
                    isFavorite
                      ? 'bg-rose-500/30 border-rose-400/60 text-rose-300'
                      : 'bg-black/55 border-white/15 text-slate-300 hover:text-white hover:bg-black/75'
                  }`}
                >
                  <Heart className="w-3.5 h-3.5" fill={isFavorite ? 'currentColor' : 'none'} />
                </button>
              )}
              {onShare && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    audioSynth.playHoverTick();
                    onShare();
                  }}
                  title={pickText(UI_STRINGS.shareCard, lang)}
                  className="w-8 h-8 rounded-full flex items-center justify-center bg-black/55 border border-white/15 text-slate-300 hover:text-amber-200 hover:border-amber-300/40 backdrop-blur-md transition-all cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                </button>
              )}
              {isModal && onClose && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClose();
                  }}
                  aria-label="Close"
                  className="w-8 h-8 rounded-full flex items-center justify-center bg-black/60 border border-white/15 text-slate-300 hover:text-white hover:bg-white/15 backdrop-blur-md transition-all cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Bottom-left serial ID & orbital hint */}
            <div className="absolute bottom-2 left-2.5 right-2.5 z-10 flex items-end justify-between pointer-events-none">
              <div className="flex items-center gap-1.5">
                <span className="font-mono-sci text-[10px] text-slate-300/80 bg-black/55 px-2 py-0.5 rounded backdrop-blur-sm">
                  {body.serialDisplay}
                </span>
                {body.visual.surfaceTextureKey && (
                  <span className="font-mono-sci text-[9px] text-sky-200/90 bg-sky-500/20 border border-sky-400/35 px-1.5 py-0.5 rounded backdrop-blur-sm">
                    {lang === 'zh' ? '真实测绘贴图' : 'Real Map'}
                  </span>
                )}
              </div>
              {isModal && (
                <span className="text-[10px] text-slate-300/75 bg-black/50 px-2 py-0.5 rounded backdrop-blur-sm flex items-center gap-1">
                  <Compass className="w-3 h-3" />
                  {lang === 'zh' ? '自由拖拽看南北极 · 双击重置' : 'Drag over poles · Dbl-click reset'}
                </span>
              )}
            </div>
          </div>

          {/* Broken Record Celebratory Banner */}
          {brokenRecords.length > 0 && (
            <div className="px-3.5 py-1.5 bg-gradient-to-r from-amber-500/25 via-yellow-400/20 to-amber-500/25 border-b border-amber-400/35 flex items-center gap-2 text-xs text-amber-200 font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="truncate">
                {pickText(UI_STRINGS.recordBadge, lang)}{' '}
                {brokenRecords.map((rk) => pickText(RECORD_LABELS[rk].title, lang)).join(' · ')}
              </span>
            </div>
          )}

          {/* Main Card Content */}
          <div className="p-3.5 sm:p-4 space-y-3 relative z-10">
            {/* Identity Header */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-lg sm:text-xl font-bold text-white leading-tight truncate">
                    {pickText(body.name, lang)}
                  </h2>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <span className="text-slate-200 font-medium">{pickText(subtypeDef.name, lang)}</span>
                  <span>·</span>
                  <span>{pickText(CATEGORY_LABELS[body.category], lang)}</span>
                  {activePhysics.spectralClass && (
                    <>
                      <span>·</span>
                      <span className="font-mono-sci text-sky-300">{activePhysics.spectralClass}</span>
                    </>
                  )}
                  {body.companions.kind === 'stellar_system' && (
                    <>
                      <span>·</span>
                      <span className="font-mono-sci text-indigo-300">
                        {lang === 'zh'
                          ? `${body.companions.planetCount ?? 0} 行星`
                          : `${body.companions.planetCount ?? 0} planets`}
                      </span>
                    </>
                  )}
                  {body.companions.kind === 'planetary_system' && (
                    <>
                      <span>·</span>
                      <span className="font-mono-sci text-indigo-300">
                        {lang === 'zh'
                          ? `${body.companions.moonCount ?? 0} 卫星`
                          : `${body.companions.moonCount ?? 0} moons`}
                      </span>
                    </>
                  )}
                </p>
              </div>
              <div className="text-right shrink-0">
                <div
                  className="font-mono-sci text-2xl font-extrabold leading-none"
                  style={{ color: rarityMeta.hex }}
                >
                  {Math.round(body.score)}
                </div>
                <div className="font-mono-sci text-[10px] text-slate-400 mt-0.5">
                  {formatCosmicRank(body.combinedRank, lang)}
                </div>
              </div>
            </div>

            {/* Cosmic Lifecycle Bar (100bcards-style Temporal Snapshot) */}
            <div className="rounded-xl bg-slate-900/75 border border-white/8 p-2.5">
              <div className="grid grid-cols-3 gap-1.5 text-center mb-2">
                <div>
                  <div className="text-[10px] text-slate-400">
                    {lang === 'zh' ? '观测年龄' : 'Observed Age'}
                  </div>
                  <div className="font-mono-sci text-xs font-semibold text-slate-100">
                    {formatTimeGyrCN(activePhysics.ageGyr, lang)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">
                    {lang === 'zh' ? '预计余生' : 'Remaining'}
                  </div>
                  <div className="font-mono-sci text-xs font-semibold text-sky-200">
                    {formatTimeGyrCN(activePhysics.remainingLifeGyr, lang)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">
                    {lang === 'zh' ? '总寿命' : 'Lifespan'}
                  </div>
                  <div className="font-mono-sci text-xs font-semibold text-slate-200">
                    {formatTimeGyrCN(activePhysics.totalLifespanGyr, lang)}
                  </div>
                </div>
              </div>
              <div
                className="relative h-1.5 rounded-full bg-slate-800 overflow-hidden"
                role="progressbar"
                aria-valuenow={Math.round(activePhysics.lifeProgress * 100)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(3, Math.min(100, activePhysics.lifeProgress * 100))}%`,
                    background: `linear-gradient(90deg, ${rarityMeta.hex}, #fde68a)`,
                  }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-amber-200/90 font-medium truncate">
                  {pickText(activeStageLabel, lang)}
                </span>
                <span className="text-slate-400 truncate max-w-[58%] text-right">
                  {pickText(body.timeSlice.narrative, lang)}
                </span>
              </div>
            </div>

            {/* 6-Axis Interactive Radar Chart + Cosmic Percentile Drill-Down */}
            <div className="rounded-xl bg-slate-900/55 border border-white/8 p-2.5">
              <div className="flex items-center justify-between px-1 mb-0.5">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  {lang === 'zh' ? '六维全宇宙评分' : '6-Axis Cosmic Rank'}
                </span>
                <span className="text-[10px] text-slate-500">
                  {pickText(UI_STRINGS.radarHint, lang)}
                </span>
              </div>
              <RadarChart
                dimensions={body.dimensions}
                rarity={body.rarity}
                lang={lang}
                selectedKey={selectedDim}
                onSelectAxis={(k) => {
                  audioSynth.playHoverTick();
                  setSelectedDim((prev) => (prev === k ? null : k));
                }}
                compact={!isModal}
              />

              {/* Selected Axis Percentile Drill-Down Box */}
              {selectedDim && (
                <div className="mt-1.5 rounded-lg bg-slate-950/90 border border-amber-300/30 p-2.5 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">
                      {pickText(DIMENSION_LABELS[selectedDim], lang)} ·{' '}
                      <span
                        className="font-mono-sci"
                        style={{ color: RARITY_COLORS[body.dimensions[selectedDim].rarity].hex }}
                      >
                        {body.dimensions[selectedDim].score.toFixed(1)} ({body.dimensions[selectedDim].rarity})
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedDim(null);
                      }}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="font-mono-sci text-[11px] text-amber-200">
                    {formatCosmicRank(body.dimensions[selectedDim].rank, lang)} / 10²⁴ ·{' '}
                    {lang === 'zh'
                      ? `超越 ${body.dimensions[selectedDim].percentile.toFixed(4)}% 天体`
                      : `Top ${(100 - body.dimensions[selectedDim].percentile).toFixed(4)}%`}
                  </div>
                  <div className="text-[11px] text-slate-300">
                    {pickText(body.dimensions[selectedDim].measurement, lang)}
                  </div>
                </div>
              )}
            </div>

            {/* Human Drop-In Survival Assessment */}
            <div className="rounded-xl bg-slate-900/75 border border-white/10 p-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <Skull className="w-3.5 h-3.5 text-rose-400" />
                  <span>{pickText(UI_STRINGS.survivalTitle, lang)}</span>
                </div>
                <span
                  className={`font-mono-sci text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                    SURVIVAL_BADGE_STYLES[activeSurvival.tier]
                  }`}
                >
                  {pickText(activeSurvival.durationText, lang)}
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {pickText(activeSurvival.verdict, lang)}
              </p>
            </div>

            {/* Exotic Astrobiology & Biosphere Dossier (for all life-bearing worlds!) */}
            {body.biosphere.hasLife && (() => {
              const bio = body.biosphere;
              const compMeta = LIFE_COMPLEXITY_LABELS[bio.complexity];
              const solvMeta = SOLVENT_LABELS[bio.solvent];
              const chemMeta = BIOCHEMISTRY_LABELS[bio.biochemistry];
              return (
                <div
                  className="rounded-xl p-3 space-y-2 border"
                  style={{
                    background: `linear-gradient(135deg, ${compMeta.color}16 0%, rgba(10, 15, 30, 0.92) 70%)`,
                    borderColor: `${compMeta.color}55`,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: compMeta.color }}>
                      <Dna className="w-3.5 h-3.5 shrink-0" />
                      <span>{pickText(compMeta.name, lang)}</span>
                    </div>
                    {/* 6-pip complexity progression meter (L1–L6 Transcendent) */}
                    <div className="flex items-center gap-1 shrink-0" title={`Complexity L${bio.complexityLevel}/6`}>
                      {[1, 2, 3, 4, 5, 6].map((lv) => (
                        <span
                          key={lv}
                          className={`w-2 h-2 ${lv === 6 ? 'rotate-45 rounded-[2px]' : 'rounded-full'}`}
                          style={{
                            backgroundColor: lv <= bio.complexityLevel ? compMeta.color : 'rgba(148,163,184,0.22)',
                            boxShadow: lv <= bio.complexityLevel ? `0 0 ${lv === 6 ? 9 : 6}px ${compMeta.color}` : 'none',
                          }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Solvent + Biochemistry + Kardashev + Dyson Capture pills */}
                  <div className="flex flex-wrap gap-1.5 text-[10px]">
                    <span className="px-2 py-0.5 rounded-md bg-slate-950/75 border border-white/12 text-sky-200 font-medium">
                      {pickText(solvMeta.name, lang)} ({solvMeta.formula})
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-950/75 border border-white/12 text-emerald-200 font-medium">
                      {pickText(chemMeta.name, lang)}
                    </span>
                    {bio.kardashev !== undefined && (
                      <span
                        className={`font-mono-sci px-2 py-0.5 rounded-md font-bold border ${
                          bio.complexityLevel === 6
                            ? 'bg-cyan-500/25 border-cyan-300/60 text-cyan-100'
                            : 'bg-pink-500/20 border-pink-400/45 text-pink-200'
                        }`}
                      >
                        K-{bio.kardashev.toFixed(2)}
                      </span>
                    )}
                    {bio.dysonCoverage !== undefined && (
                      <span className="font-mono-sci px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-300/50 text-amber-100 font-bold">
                        {lang === 'zh'
                          ? `戴森遮蔽 ${Math.round(bio.dysonCoverage * 100)}%`
                          : `Dyson ${Math.round(bio.dysonCoverage * 100)}%`}
                      </span>
                    )}
                    {bio.civStatus === 'extinct_relic' && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/40 text-amber-200">
                        {lang === 'zh' ? '沉寂遗迹' : 'Silent Relic'}
                      </span>
                    )}
                  </div>

                  <div className="text-xs font-bold text-white">
                    {pickText(bio.archetypeName, lang)}
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    {pickText(bio.ecologySummary, lang)}
                  </p>
                  {isModal && (
                    <div className="text-[10px] font-mono-sci text-slate-400 pt-1 border-t border-white/8">
                      <span className="text-slate-300">{lang === 'zh' ? '光谱特征：' : 'Biosignature: '}</span>
                      {pickText(bio.biosignature, lang)}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Anomalies & Civilization Spark Pills */}
            {body.anomalies.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  {pickText(UI_STRINGS.anomaliesTitle, lang)}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {body.anomalies.map((tag) => {
                    const c = RARITY_COLORS[tag.rarity].hex;
                    return (
                      <div
                        key={tag.id}
                        title={pickText(tag.description, lang)}
                        className={`text-[11px] px-2.5 py-1 rounded-lg border flex items-center gap-1.5 ${
                          tag.isCivilization
                            ? 'bg-gradient-to-r from-cyan-500/20 via-fuchsia-500/20 to-amber-400/20 border-cyan-300/60 text-cyan-100'
                            : 'bg-slate-900/80 border-white/12 text-slate-200'
                        }`}
                      >
                        <span
                          className="font-mono-sci text-[9px] font-bold px-1 py-0.2 rounded"
                          style={{ backgroundColor: `${c}28`, color: c }}
                        >
                          {tag.isCivilization ? '✦ CIV' : tag.rarity}
                        </span>
                        <span className="font-medium">{pickText(tag.name, lang)}</span>
                      </div>
                    );
                  })}
                </div>
                {isModal && (
                  <div className="space-y-1 pt-0.5">
                    {body.anomalies.map((tag) => (
                      <p key={`${tag.id}-desc`} className="text-[11px] text-slate-400 leading-snug">
                        • <span className="text-slate-200">{pickText(tag.name, lang)}:</span>{' '}
                        {pickText(tag.description, lang)}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Modal-only deep astrophysics telemetry, Scale Comparator, Evolution Scrubber & Lore */}
            {isModal && (
              <>
                {/* Physical Telemetry Readout Grid */}
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-lg bg-slate-950/75 border border-white/8 px-2.5 py-2">
                    <div className="text-slate-400">{lang === 'zh' ? '质量' : 'Mass'}</div>
                    <div className="font-mono-sci text-slate-100 font-semibold mt-0.5">
                      {formatMass(
                        activePhysics.massKg,
                        activePhysics.massEarth,
                        activePhysics.massSolar,
                        lang,
                      )}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-950/75 border border-white/8 px-2.5 py-2">
                    <div className="text-slate-400">{lang === 'zh' ? '半径' : 'Radius'}</div>
                    <div className="font-mono-sci text-slate-100 font-semibold mt-0.5">
                      {formatRadius(activePhysics.radiusKm, lang)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-950/75 border border-white/8 px-2.5 py-2">
                    <div className="text-slate-400">{lang === 'zh' ? '表面温度' : 'Temperature'}</div>
                    <div className="font-mono-sci text-slate-100 font-semibold mt-0.5">
                      {formatTemp(activePhysics.surfaceTempK)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-950/75 border border-white/8 px-2.5 py-2">
                    <div className="text-slate-400">{lang === 'zh' ? '距地距离' : 'Distance'}</div>
                    <div className="font-mono-sci text-slate-100 font-semibold mt-0.5">
                      {formatDistance(activePhysics.distanceLy, lang)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-950/75 border border-white/8 px-2.5 py-2">
                    <div className="text-slate-400">{lang === 'zh' ? '密度 / 重力' : 'Density / Gravity'}</div>
                    <div className="font-mono-sci text-slate-100 font-semibold mt-0.5">
                      {formatDensity(activePhysics.densityGcm3)} · {activePhysics.surfaceGravityG.toFixed(2)}g
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-950/75 border border-white/8 px-2.5 py-2">
                    <div className="text-slate-400">{lang === 'zh' ? '自转 / ESI' : 'Spin / ESI'}</div>
                    <div className="font-mono-sci text-slate-100 font-semibold mt-0.5">
                      {formatSpinPeriod(activePhysics.rotationPeriodHours, lang)} · ESI{' '}
                      {activePhysics.esi.toFixed(2)}
                    </div>
                  </div>
                </div>

                {/* System & Companion Hierarchy (Star -> Planets, Planet -> Moons, Moon -> Parent) */}
                <div className="rounded-xl bg-slate-950/80 border border-indigo-400/25 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-200">
                      <Orbit className="w-3.5 h-3.5 text-indigo-300" />
                      <span>
                        {body.companions.kind === 'stellar_system'
                          ? lang === 'zh'
                            ? '行星系与伴星'
                            : 'Planetary System'
                          : body.companions.kind === 'planetary_system'
                            ? lang === 'zh'
                              ? '天然卫星系统'
                              : 'Satellite System'
                            : body.companions.kind === 'satellite'
                              ? lang === 'zh'
                                ? '所属主星'
                                : 'Parent World'
                              : lang === 'zh'
                                ? '伴随天体'
                                : 'Orbital Companions'}
                      </span>
                    </div>
                    <span className="font-mono-sci text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-100 border border-indigo-400/35">
                      {body.companions.kind === 'stellar_system'
                        ? lang === 'zh'
                          ? `${body.companions.planetCount ?? 0} 颗行星`
                          : `${body.companions.planetCount ?? 0} Planet(s)`
                        : body.companions.kind === 'planetary_system'
                          ? lang === 'zh'
                            ? `${body.companions.moonCount ?? 0} 颗卫星`
                            : `${body.companions.moonCount ?? 0} Moon(s)`
                          : body.companions.kind === 'satellite' && body.companions.parentName
                            ? `${lang === 'zh' ? '绕行 ' : 'Orbits '}${pickText(body.companions.parentName, lang)}`
                            : body.companions.moonCount
                              ? lang === 'zh'
                                ? `${body.companions.moonCount} 颗伴星`
                                : `${body.companions.moonCount} Moonlet`
                              : lang === 'zh'
                                ? '孤立天体'
                                : 'Solitary'}
                    </span>
                  </div>
                  {body.companions.note && (
                    <p className="text-[11px] text-slate-300">{pickText(body.companions.note, lang)}</p>
                  )}
                </div>

                {/* Detailed Atmosphere Composition & Pressure */}
                <div className="rounded-xl bg-slate-950/80 border border-sky-400/20 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-200">
                      <Wind className="w-3.5 h-3.5 text-sky-300" />
                      <span>{lang === 'zh' ? '大气层与气体成分' : 'Atmosphere & Gas Mix'}</span>
                    </div>
                    <span className="font-mono-sci text-[11px] font-bold text-sky-100">
                      {body.atmosphereDetail.hasAtmosphere
                        ? body.atmosphereDetail.pressureAtm >= 100
                          ? `${Math.round(body.atmosphereDetail.pressureAtm).toLocaleString()} atm`
                          : body.atmosphereDetail.pressureAtm >= 0.01
                            ? `${body.atmosphereDetail.pressureAtm.toFixed(2)} atm`
                            : `${body.atmosphereDetail.pressureAtm.toExponential(1)} atm`
                        : lang === 'zh'
                          ? '近真空'
                          : 'Vacuum'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300">
                    {pickText(body.atmosphereDetail.summary, lang)}
                    {body.atmosphereDetail.scaleHeightKm > 0 && (
                      <span className="font-mono-sci text-slate-400">
                        {' '}
                        · {lang === 'zh' ? '标高' : 'Scale H'} {body.atmosphereDetail.scaleHeightKm} km
                      </span>
                    )}
                  </p>
                  {body.atmosphereDetail.composition.length > 0 && (
                    <>
                      <div className="h-2 rounded-full overflow-hidden flex bg-slate-800">
                        {body.atmosphereDetail.composition.map((c) => (
                          <div
                            key={c.formula}
                            style={{ width: `${Math.max(2, c.percent)}%`, backgroundColor: c.color }}
                            title={`${c.formula} ${c.percent}%`}
                          />
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {body.atmosphereDetail.composition.map((c) => (
                          <span
                            key={c.formula}
                            className="font-mono-sci text-[10px] px-2 py-0.5 rounded-md bg-slate-900/90 border border-white/10 text-slate-200 flex items-center gap-1"
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: c.color }}
                            />
                            <span>{c.formula}</span>
                            <span className="text-slate-400">{c.percent}%</span>
                          </span>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {/* Detailed Ocean Composition, Depth & Coverage */}
                {(body.category === 'terrestrial' || body.oceanDetail.hasOcean) && (
                  <div
                    className={`rounded-xl bg-slate-950/80 border p-3 space-y-2 ${
                      body.visual.supercriticalSheen > 0.05 ? 'border-fuchsia-400/40' : 'border-cyan-400/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={`flex items-center gap-1.5 text-xs font-semibold ${
                          body.visual.supercriticalSheen > 0.05 ? 'text-fuchsia-200' : 'text-cyan-200'
                        }`}
                      >
                        <Waves
                          className={`w-3.5 h-3.5 ${
                            body.visual.supercriticalSheen > 0.05 ? 'text-fuchsia-300' : 'text-cyan-300'
                          }`}
                        />
                        <span>
                          {body.visual.supercriticalSheen > 0.05
                            ? lang === 'zh'
                              ? '超临界流体海洋与深度'
                              : 'Supercritical Fluid Ocean'
                            : body.oceanDetail.isSubsurface
                              ? lang === 'zh'
                                ? '冰下海洋与深度'
                                : 'Subsurface Ocean & Depth'
                              : lang === 'zh'
                                ? '海洋成分与深度'
                                : 'Ocean Chemistry & Depth'}
                        </span>
                      </div>
                      <span className="font-mono-sci text-[11px] font-bold text-cyan-100">
                        {body.oceanDetail.hasOcean
                          ? lang === 'zh'
                            ? `均深 ${body.oceanDetail.avgDepthKm} km · 覆盖 ${body.oceanDetail.coveragePercent}%`
                            : `Avg ${body.oceanDetail.avgDepthKm} km · ${body.oceanDetail.coveragePercent}%`
                          : lang === 'zh'
                            ? '无液态海'
                            : 'Dry'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      {pickText(body.oceanDetail.summary, lang)}
                      {body.oceanDetail.hasOcean && body.oceanDetail.maxDepthKm > 0 && (
                        <span className="font-mono-sci text-slate-400">
                          {' '}
                          · {lang === 'zh' ? '最深' : 'Max'} {body.oceanDetail.maxDepthKm} km
                        </span>
                      )}
                    </p>
                    {body.oceanDetail.composition.length > 0 && (
                      <>
                        <div className="h-2 rounded-full overflow-hidden flex bg-slate-800">
                          {body.oceanDetail.composition.map((c) => (
                            <div
                              key={c.formula}
                              style={{ width: `${Math.max(2, c.percent)}%`, backgroundColor: c.color }}
                              title={`${c.formula} ${c.percent}%`}
                            />
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {body.oceanDetail.composition.map((c) => (
                            <span
                              key={c.formula}
                              className="font-mono-sci text-[10px] px-2 py-0.5 rounded-md bg-slate-900/90 border border-white/10 text-slate-200 flex items-center gap-1"
                            >
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: c.color }}
                              />
                              <span>{c.formula}</span>
                              <span className="text-slate-400">{c.percent}%</span>
                            </span>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* Interactive Creative Tool Toggles: Cosmic Scale Comparator & Evolution Time Machine */}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      audioSynth.playHoverTick();
                      setShowScale((v) => !v);
                    }}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-medium border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      showScale
                        ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                        : 'bg-slate-900/70 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <Ruler className="w-3.5 h-3.5" />
                    {pickText(UI_STRINGS.scaleComparator, lang)}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audioSynth.playHoverTick();
                      setShowEvolution((v) => !v);
                    }}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-medium border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      showEvolution
                        ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                        : 'bg-slate-900/70 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    {pickText(UI_STRINGS.evolutionScrubber, lang)}
                  </button>
                </div>

                {/* Cosmic Scale Comparator Panel */}
                {showScale && (
                  <div className="rounded-xl bg-slate-950/85 border border-sky-400/25 p-3 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-sky-200 font-semibold">
                        {lang === 'zh' ? '对数尺度标尺 (km)' : 'Logarithmic Radius Scale'}
                      </span>
                      <span className="font-mono-sci text-slate-300">
                        {(activePhysics.radiusKm / 6371).toExponential(2)} R⊕
                      </span>
                    </div>
                    <div className="relative h-10 flex items-center">
                      <div className="w-full h-1.5 rounded-full bg-slate-800 relative">
                        {SCALE_ANCHORS.map((a) => (
                          <div
                            key={a.key}
                            style={{ left: `${logToPercent(a.radiusKm)}%` }}
                            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                          >
                            <div className="w-1.5 h-3 rounded-full bg-slate-500" />
                            <span className="text-[9px] text-slate-400 mt-4 whitespace-nowrap">
                              {lang === 'zh' ? a.zh : a.en}
                            </span>
                          </div>
                        ))}
                        {/* Current celestial body marker */}
                        <div
                          style={{
                            left: `${logToPercent(activePhysics.radiusKm)}%`,
                            backgroundColor: rarityMeta.hex,
                            boxShadow: `0 0 12px ${rarityMeta.hex}`,
                          }}
                          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full border-2 border-white transition-all duration-300"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Cosmic Time Machine Evolution Scrubber */}
                {showEvolution && (
                  <div className="rounded-xl bg-slate-950/85 border border-amber-400/30 p-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-amber-200 font-semibold">
                        {lang === 'zh' ? '拖动推演该天体的过去与未来（实时着色器）' : 'Scrub cosmic past & future (live shader)'}
                      </span>
                      {isEvolutionModified && (
                        <button
                          type="button"
                          onClick={() => setEvoProgress(body.physics.lifeProgress)}
                          className="text-amber-300 hover:text-amber-100 flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          {pickText(UI_STRINGS.resetSlice, lang)}
                        </button>
                      )}
                    </div>
                    <input
                      type="range"
                      min={0.01}
                      max={0.99}
                      step={0.01}
                      value={evoProgress}
                      onChange={(e) => setEvoProgress(Number(e.target.value))}
                      className="w-full accent-amber-400 cursor-pointer"
                    />
                    <div className="flex justify-between font-mono-sci text-[10px] text-slate-400">
                      <span>{lang === 'zh' ? '诞生初期' : 'Birth'}</span>
                      <span className="text-amber-200">{Math.round(evoProgress * 100)}%</span>
                      <span>{lang === 'zh' ? '演化终末' : 'Endgame'}</span>
                    </div>
                  </div>
                )}

                {/* Real Catalog Astronomy Lore */}
                {body.lore && (
                  <div className="rounded-xl bg-amber-500/8 border border-amber-300/20 p-3 text-xs text-slate-200 leading-relaxed">
                    <div className="text-[10px] uppercase tracking-wider text-amber-300/90 font-semibold mb-1">
                      {lang === 'zh' ? '天文档案' : 'Astronomical Dossier'}
                    </div>
                    {pickText(body.lore, lang)}
                  </div>
                )}
              </>
            )}

            {/* In stack mode, offer quick "Inspect Full Telemetry" button */}
            {!isModal && onInspectFull && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onInspectFull();
                }}
                className="w-full py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                {lang === 'zh' ? '查看完整实时 3D 档案 · 尺度对比 · 演化推演' : 'Open Full Live 3D Dossier · Scale · Evolution'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
