import { displayScore } from '../core/scoring';
import { useGameStore } from '../store/gameStore';
import React, { useRef, useState } from 'react';
import {
  Compass,
  Dna,
  Heart,
  Orbit,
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
  Language,
  RecordKey,
} from '../types/celestial';
import {
  CATEGORY_LABELS,
  RARITY_COLORS,
  RECORD_LABELS,
  UI_STRINGS,
  formatCosmicRank,
  formatDensity,
  formatMass,
  formatRadius,
  formatSpinPeriod,
  formatTemp,
  formatTimeGyrCN,
  pickText,
} from '../i18n';
import { SUBTYPE_MAP } from '../data/taxonomy';
import { BIOCHEMISTRY_LABELS, LIFE_COMPLEXITY_LABELS, SOLVENT_LABELS } from '../data/biosphere';
import { LiveCelestialCanvas } from './LiveCelestialCanvas';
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
}

const SURVIVAL_BADGE_STYLES: Record<CelestialBody['survival']['tier'], string> = {
  undetermined: 'bg-slate-700/30 text-slate-200 border-slate-400/30',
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
}) => {
  const paused = useGameStore(s => Boolean(s.shareTarget || s.levelUpModal || s.showOddsModal || s.showNamingModal ||
    (mode === 'stack' && s.selectedCard)));
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [tilting, setTilting] = useState(false);

  const [mappedVisual, setMappedVisual] = useState<CelestialBody['visual'] | null>(null);
  const activeVisual = body.visual;
  const orbital = body.orbitalDetail;
  const activePhysics = body.physics;
  const activeSurvival = body.survival;
  const activeStageLabel = body.timeSlice.stageLabel;
  const moons = body.companions.moonCount;
  const moonSummary = moons === undefined ? (lang === 'zh' ? '卫星数量未定' : 'Moon count unknown')
    : lang === 'zh' ? `${moons} 颗卫星` : `${moons} Moon(s)`;

  const companions = body.companions;
  let companionSummary = lang === 'zh' ? '数量未定' : 'Count unknown';
  if (companions.kind === 'stellar_system' && companions.planetCount !== undefined) {
    companionSummary = lang === 'zh' ? `${companions.planetCount} 颗行星` : `${companions.planetCount} planet(s)`;
  } else if (companions.kind === 'planetary_system') {
    companionSummary = moonSummary;
  } else if (companions.parentName) {
    companionSummary = (lang === 'zh' ? '绕行 ' : 'Orbits ') + pickText(companions.parentName, lang);
  } else if (companions.kind === 'solitary') {
    companionSummary = moons ? moonSummary : lang === 'zh' ? '孤立天体' : 'Solitary';
  }

  const subtypeDef = SUBTYPE_MAP[body.subtype];
  const bio = body.biosphere;
  const compMeta = LIFE_COMPLEXITY_LABELS[bio.complexity];
  const solvMeta = SOLVENT_LABELS[bio.solvent];
  const solventFormula = bio.solvent === 'supercritical_ocean' && !body.isFictional && !body.isReal
    ? body.oceanDetail.composition[0]?.formula ?? solvMeta.formula : solvMeta.formula;
  const chemMeta = BIOCHEMISTRY_LABELS[bio.biochemistry];
  const rarityMeta = RARITY_COLORS[body.rarity];

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const el = cardRef.current;
    if (!el) return;
    // Allow hovering over the 3D planet preview to drive card tilt & lower-card holo glare,
    // while keeping active canvas dragging steady for orbiting the planet.
    if (e.buttons !== 0 && (e.target as HTMLElement).closest('canvas')) {
      return;
    }
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const maxY = 4.5;
    const maxX = 3.5;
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

  const isModal = mode === 'modal';

  return (
    <div className={`card-3d-stage relative w-full ${isModal ? 'max-w-[450px]' : 'max-w-[436px]'}`}>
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

        {isModal && onClose && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label={pickText(UI_STRINGS.close, lang)}
            className="absolute top-3 right-3 z-30 w-8 h-8 rounded-full flex items-center justify-center bg-black/60 border border-white/15 text-slate-300 hover:text-white hover:bg-white/15 backdrop-blur-md transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {/* Inner Specimen Card Body */}
        <div
          className="dossier-scroll relative rounded-[21px] bg-[#0a0f1e] overflow-x-hidden overflow-y-auto overscroll-contain"
          style={
            isModal
              ? { maxHeight: 'calc(100dvh - var(--hb-content-top, 24px) - var(--hb-safe-bottom, 0px) - 36px)' }
              : { height: 'clamp(260px, calc(100dvh - var(--hb-content-top, 40px) - var(--hb-safe-bottom, 0px) - 186px), 74dvh)' }
          }
        >
          <div className="relative w-full h-[196px] min-[400px]:h-[218px] sm:h-[245px] overflow-hidden border-b border-white/10 bg-[#03050c]">
            <LiveCelestialCanvas
              visual={activeVisual}
              previewIdentity={body.uid}
              onSurfaceMapRendered={setMappedVisual}
              interactive={true}
              paused={paused}
            />

            {/* Top-left telemetry badges */}
            <div className={`absolute top-2.5 left-2.5 z-10 flex flex-wrap gap-1.5 pointer-events-none ${isModal ? 'right-[120px]' : 'right-[82px]'}`}>
              <span
                className="font-mono-sci text-[10px] font-bold px-2 py-0.5 rounded-full bg-black/65 border backdrop-blur-md"
                style={{ color: rarityMeta.hex, borderColor: `${rarityMeta.hex}66` }}
              >
                {body.rarity}
              </span>
              {body.isReal && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 border border-amber-300/45 backdrop-blur-md">
                  {body.catalogCandidate ? '☆' : '★'} {pickText(body.catalogCandidate ? UI_STRINGS.candidateBadge : UI_STRINGS.realBadge, lang)}
                </span>
              )}
              {body.isFictional && <span className="fictional-badge">✦ {lang === 'zh' ? '虚构星界' : 'FICTIONAL'}</span>}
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
            <div className={`absolute top-2.5 z-20 flex items-center gap-1.5 ${isModal ? 'right-12' : 'right-2.5'}`}>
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
            </div>

            {/* Bottom-left serial ID & orbital hint */}
            <div className="absolute bottom-2 left-2.5 right-2.5 z-10 flex items-end justify-between gap-2 pointer-events-none">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-mono-sci text-[10px] text-slate-300/80 bg-black/55 px-2 py-0.5 rounded backdrop-blur-sm truncate">
                  {body.serialDisplay}
                </span>
                {mappedVisual === activeVisual && (
                  <span className="font-mono-sci text-[9px] text-sky-200/90 bg-sky-500/20 border border-sky-400/35 px-1.5 py-0.5 rounded backdrop-blur-sm shrink-0">
                    {lang === 'zh' ? '真实测绘贴图' : 'Real Map'}
                  </span>
                )}
              </div>
              <span className="text-[10px] text-slate-300/75 bg-black/50 px-2 py-0.5 rounded backdrop-blur-sm flex items-center gap-1 whitespace-nowrap shrink-0">
                <Compass className="w-3 h-3 shrink-0" />
                {lang === 'zh' ? '拖拽 · 双指缩放 · 双击重置' : 'Drag · Pinch · Dbl-tap'}
              </span>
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
          <div className="relative isolate overflow-hidden p-3.5 sm:p-4 space-y-3">
            <div className="card-holo-overlay absolute inset-0 z-10" aria-hidden="true" />
            {/* Identity Header */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-lg sm:text-xl font-bold text-white leading-tight truncate">
                    {pickText(body.name, lang)}
                  </h2>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <span className="text-slate-200 font-medium">{pickText(body.catalogClass ?? subtypeDef.name, lang)}</span>
                  {body.isFictional && body.fictionalWork && (
                    <span className="rounded border border-fuchsia-400/40 bg-fuchsia-950/70 px-1.5 text-fuchsia-200"
                      title={body.fictionalMedium && pickText(body.fictionalMedium, lang)}>{pickText(body.fictionalWork, lang)}</span>
                  )}
                  <span>·</span>
                  <span>{pickText(CATEGORY_LABELS[body.category], lang)}</span>
                  {activePhysics.spectralClass && (
                    <>
                      <span>·</span>
                      <span className="font-mono-sci text-sky-300">{activePhysics.spectralClass}</span>
                    </>
                  )}
                  {body.companions.kind === 'stellar_system' && body.companions.planetCount !== undefined && (
                    <>
                      <span>·</span>
                      <span className="font-mono-sci text-indigo-300">
                        {lang === 'zh'
                          ? `${body.companions.planetCount} 行星`
                          : `${body.companions.planetCount} planets`}
                      </span>
                    </>
                  )}
                  {body.companions.kind === 'planetary_system' && body.companions.moonCount !== undefined && (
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
                  {displayScore(body.score)}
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
                    {body.timeSlice.futureProjection
                      ? (lang === 'zh' ? '未来推演年龄' : 'Projected future age') : (lang === 'zh' ? '观测年龄' : 'Observed Age')}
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

            {/* Biosphere dossier */}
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
                  <span>{body.isReal && !bio.hasLife ? (lang === 'zh' ? '生命尚未确认' : 'Life unconfirmed') : pickText(compMeta.name, lang)}</span>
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
              {bio.hasLife && <div className="flex flex-wrap gap-1.5 text-[10px]">
                <span className="px-2 py-0.5 rounded-md bg-slate-950/75 border border-white/12 text-sky-200 font-medium">
                  {pickText(solvMeta.name, lang)} ({solventFormula})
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
                    {lang === 'zh' ? '沉寂遗迹 · 历史最高 L5' : 'Silent relic · historical L5'}
                  </span>
                )}
              </div>}

              {bio.hasLife && <div className="text-xs font-bold text-white">
                {pickText(bio.archetypeName, lang)}
              </div>}
              <p className="text-[11px] text-slate-300 leading-relaxed">
                {pickText(bio.ecologySummary, lang)}
              </p>
              <div className="text-[10px] font-mono-sci text-slate-400 pt-1 border-t border-white/8">
                <span className="text-slate-300">{lang === 'zh' ? '光谱特征：' : 'Biosignature: '}</span>
                {pickText(bio.biosignature, lang)}
              </div>
            </div>

            {/* Anomalies & Civilization Spark Pills */}
            {body.anomalies.length === 0 ? (
              <p className="text-[11px] text-slate-400">{lang === 'zh' ? '未观测到物理奇观' : 'No anomalous traits detected'}</p>
            ) : (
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
                <div className="space-y-1 pt-0.5">
                  {body.anomalies.map((tag) => (
                    <p key={`${tag.id}-desc`} className="text-[11px] text-slate-400 leading-snug">
                      • <span className="text-slate-200">{pickText(tag.name, lang)}:</span>{' '}
                      {pickText(tag.description, lang)}
                    </p>
                  ))}
                </div>
              </div>
            )}

            <dl className="grid grid-cols-2 gap-2 text-[11px]">
              {[
                [lang === 'zh' ? '质量' : 'Mass', formatMass(activePhysics.massKg, activePhysics.massEarth, activePhysics.massSolar, lang)],
                [lang === 'zh' ? '半径' : 'Radius', formatRadius(activePhysics.radiusKm, lang)],
                [body.category === 'black_hole' ? (lang === 'zh' ? '吸积流温度' : 'Accretion-flow temperature') : (lang === 'zh' ? '表面温度' : 'Temperature'),
                  body.category === 'black_hole' && body.visual.accretionIntensity === 0 ? (lang === 'zh' ? '盘已熄灭' : 'Disk inactive') : formatTemp(activePhysics.surfaceTempK), 'ESI ' + activePhysics.esi.toFixed(2)],
                [pickText(orbital.distanceLabel, lang), pickText(orbital.distanceDisplay, lang),
                  [orbital.equilibriumTempK !== undefined && (lang === 'zh' ? '辐照平衡 ' : 'Irradiation ') + Math.round(orbital.equilibriumTempK) + ' K',
                    orbital.orbitalPeriodDisplay && pickText(orbital.orbitalPeriodDisplay, lang), pickText(orbital.zoneTag, lang)].filter(Boolean).join(' · ')],
                [lang === 'zh' ? '密度 / 重力' : 'Density / Gravity', formatDensity(activePhysics.densityGcm3),
                  activePhysics.surfaceGravityG.toLocaleString(lang, { maximumSignificantDigits: 3 }) + ' g'],
                [lang === 'zh' ? '逃逸速度' : 'Escape velocity',
                  orbital.escapeVelocityKmS.toLocaleString(lang, { maximumSignificantDigits: 4 }) + ' km/s'],
                [body.category === 'black_hole' ? (lang === 'zh' ? '内盘轨道周期 / 轴向' : 'ISCO period / axis') : (lang === 'zh' ? '自转 / 轴倾角' : 'Spin / Axial tilt'), formatSpinPeriod(activePhysics.rotationPeriodHours, lang),
                  pickText(orbital.axialTiltDisplay, lang)],
                [orbital.kind === 'stellar_hz' ? (lang === 'zh' ? '星系邻域' : 'Galactic neighborhood')
                  : (lang === 'zh' ? '母体系统' : 'Host system'), pickText(orbital.hostSummary, lang)],
              ].map(([label, value, detail]) => (
                <div key={label} className="rounded-lg bg-slate-950/75 border border-white/8 px-2.5 py-2">
                  <dt className="text-slate-400">{label}</dt>
                  <dd className="font-mono-sci text-slate-100 font-semibold mt-0.5">{value}</dd>
                  {detail && <dd className="text-[10px] text-sky-200/85 mt-0.5">{detail}</dd>}
                </div>
              ))}
            </dl>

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
                  {companionSummary}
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
                  {body.atmosphereDetail.pressureReference === 'cloud_layer' && (lang === 'zh' ? '云层参考 · ' : 'Cloud reference · ')}
                  {body.atmosphereDetail.pressureReference === 'unmeasured' ? (lang === 'zh' ? '气压未测定' : 'Pressure unmeasured')
                    : body.atmosphereDetail.pressureReference === 'not_applicable' ? (lang === 'zh' ? '不适用' : 'Not applicable')
                    : body.atmosphereDetail.hasAtmosphere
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
                    {!body.isReal && !body.isFictional && (lang === 'zh' ? '（等温估算）' : ' (isothermal estimate)')}
                  </span>
                )}
              </p>
              {body.atmosphereDetail.composition.length > 0 && (
                <>
                  <div className="h-2 rounded-full overflow-hidden flex bg-slate-800">
                    {body.atmosphereDetail.composition.map((c) => (
                      <div
                        key={c.formula}
                        style={{ flex: c.percent, backgroundColor: c.color }}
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
                  {body.oceanDetail.evidence === 'model' && (lang === 'zh' ? '估算 · ' : 'Estimate · ')}
                  {body.oceanDetail.evidence === 'unconfirmed' ? (lang === 'zh' ? '尚未确认' : 'Unconfirmed') : body.oceanDetail.hasOcean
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
                        style={{ flex: c.percent, backgroundColor: c.color }}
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

            {body.lore && (
              <div className="rounded-xl bg-amber-500/8 border border-amber-300/20 p-3 text-xs text-slate-200 leading-relaxed">
                <div className="text-[10px] uppercase tracking-wider text-amber-300/90 font-semibold mb-1">
                  {body.isFictional && body.fictionalWork
                    ? (lang === 'zh' ? '虚构星界档案 · 出自' : 'Fictional Dossier · From ') + pickText(body.fictionalWork, lang)
                    : lang === 'zh' ? '天文档案' : 'Astronomical Dossier'}
                </div>
                {pickText(body.lore, lang)}
                {body.parameterNotes && <p className="mt-2 text-slate-400">{pickText(body.parameterNotes, lang)}</p>}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
