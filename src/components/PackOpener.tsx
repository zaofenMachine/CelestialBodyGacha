import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Dna,
  Gift,
  Grid2x2,
  Info,
  Layers,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { PackId, Rarity } from '../types/celestial';
import { RARITY_ORDER } from '../types/celestial';
import { PACK_CATALOG, getXpRequiredForLevel } from '../core/gacha';
import { SUBTYPE_MAP } from '../data/taxonomy';
import { LIFE_COMPLEXITY_LABELS } from '../data/biosphere';
import { GRID_THUMB_SIZE, requestThumbnail } from '../render/thumbnails';
import { PackCover } from './PackCover';
import { RARITY_COLORS, UI_STRINGS, formatTraySummary, pickText } from '../i18n';
import { ENERGY_REFILL_MS, MAX_PACK_ENERGY, useGameStore, type PullOutcomeItem } from '../store/gameStore';
import { CelestialThumb } from './CelestialThumb';
import { CelestialCard } from './CelestialCard';
import { emitFxBurst } from './StarfieldCanvas';
import { audioSynth } from '../render/audioSynth';

const PERMANENT_PACK_IDS: PackId[] = [
  'deep_basic',
  'solar_nostalgia',
  'deep_rare',
  'goldilocks_habitable',
  'fictional_multiverse',
  'compact_abyss',
  'legendary_gravwave',
];

type StagePhase = 'idle' | 'tearing' | 'splash' | 'stack' | 'grid';

export const PackOpener: React.FC = () => {
  const {
    language: lang,
    level,
    xp,
    xpPips,
    pendingChests,
    totalPulls,
    gmMode, packEnergy, lastEnergyRefillAt, syncPackEnergy,
    gmAddChests, gmRefillEnergy, gmResetMarketClaims, setActiveTab,
    tray,
    selectedPackId,
    activeTrayInstanceId,
    recentTrayLandingId,
    cards,
    selectPack,
    performPull,
    openPendingChest,
    setShowOddsModal,
    setShowNamingModal,
    openCardDetail,
    toggleFavorite,
    openShareModal,
  } = useGameStore();

  const [phase, setPhase] = useState<StagePhase>('idle');
  const [tearProgress, setTearProgress] = useState(0); // 0..1
  const [pendingCount, setPendingCount] = useState<number>(1);
  const [outcomes, setOutcomes] = useState<PullOutcomeItem[]>([]);
  const [stackIndex, setStackIndex] = useState(0);
  const [splashRarity, setSplashRarity] = useState<Rarity>('N');
  const [chestPopping, setChestPopping] = useState(false);
  const [clock, setClock] = useState(Date.now);

  // Pack hover shine & drag-to-tear refs
  const packRef = useRef<HTMLDivElement | null>(null);
  const tearDragRef = useRef({ active: false, startX: 0, width: 230, moved: false });
  const splashTimerRef = useRef<number | null>(null);
  const tearFrameRef = useRef(0);

  // Stack card drag/flick refs
  const stackCardRef = useRef<HTMLDivElement | null>(null);
  const swipeRef = useRef<{ pointer: number; startX: number; startY: number; horizontal: boolean } | null>(null);
  const [isSwiping, setIsSwiping] = useState(false);
  const [isDismissing, setIsDismissing] = useState(false);

  const activeTrayItem = useMemo(
    () => tray.find((t) => t.instanceId === activeTrayInstanceId) ?? null,
    [tray, activeTrayInstanceId],
  );

  const activePack = PACK_CATALOG[selectedPackId];
  const activeCardCount = activeTrayItem ? activeTrayItem.cardCount : activePack.cardCount;
  const canPull = (count: number) => activeTrayItem ? activeTrayItem.cardCount === count : gmMode || packEnergy >= count;
  const emptyStock = !activeTrayItem && !gmMode && packEnergy === 0;
  const refillSeconds = Math.min(10, Math.max(0, Math.ceil((lastEnergyRefillAt + ENERGY_REFILL_MS - clock) / 1000)));

  const xpRequired = getXpRequiredForLevel(level);
  const favSet = useMemo(() => new Set(cards.filter((c) => c.favorite).map((c) => c.uid)), [cards]);

  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      syncPackEnergy(now);
      if (useGameStore.getState().packEnergy === 0) setClock(now);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => {
      window.clearInterval(timer);
      cancelAnimationFrame(tearFrameRef.current);
      if (splashTimerRef.current) window.clearTimeout(splashTimerRef.current);
      audioSynth.stopTearSound();
    };
  }, [syncPackEnergy]);

  useEffect(() => {
    if (phase === 'stack' || phase === 'grid') window.scrollTo(0, 0);
  }, [phase]);

  // Trigger actual pack roll and transition through rarity anticipation splash
  const executeOpen = (countOverride?: number) => {
    const count = countOverride ?? activeCardCount;
    const pulled = performPull(selectedPackId, count, activeTrayItem?.instanceId ?? null);
    if (pulled.length === 0) {
      setPhase('idle');
      setTearProgress(0);
      return;
    }
    const visibleResults = pulled.length >= 10 ? pulled : pulled.slice(0, 1);
    for (const { body } of visibleResults) {
      void requestThumbnail(body.uid, body.visual, GRID_THUMB_SIZE).catch(() => {});
    }

    const highest = pulled.reduce<Rarity>(
      (best, item) =>
        RARITY_ORDER.indexOf(item.body.rarity) > RARITY_ORDER.indexOf(best) ? item.body.rarity : best,
      'N',
    );
    const anyRecord = pulled.some((p) => p.brokenRecords.length > 0);

    setOutcomes(pulled);
    setStackIndex(0);
    setSplashRarity(highest);
    setPhase('splash');
    setTearProgress(0);

    audioSynth.playPackBurst(highest);
    if (anyRecord) {
      window.setTimeout(() => audioSynth.playRecordBreak(), 550);
    }

    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.44;
    emitFxBurst(cx, cy, highest, highest === 'UR' ? 75 : highest === 'SSR' ? 54 : 30);

    const splashMs =
      highest === 'UR' ? 1750 : highest === 'SSR' ? 1350 : highest === 'SR' ? 850 : 480;

    if (splashTimerRef.current) window.clearTimeout(splashTimerRef.current);
    splashTimerRef.current = window.setTimeout(() => {
      audioSynth.playRarityReveal(pulled[0].body.rarity);
      setPhase(pulled.length >= 10 ? 'grid' : 'stack');
    }, splashMs);
  };

  // Smooth automated foil tear animation (on single click or Spacebar)
  const triggerAutoTear = (countOverride?: number) => {
    if (phase !== 'idle' && phase !== 'grid') return;
    const count = countOverride ?? activeCardCount;
    if (!canPull(count)) return;
    setPendingCount(count);
    setPhase('tearing');
    audioSynth.startTearSound();

    const startTs = performance.now();
    const duration = 420;
    const step = (now: number) => {
      const p = Math.min(1, (now - startTs) / duration);
      const eased = 1 - Math.pow(1 - p, 2.2);
      setTearProgress(eased);
      audioSynth.updateTearSound(eased);
      if (p < 1) {
        tearFrameRef.current = requestAnimationFrame(step);
      } else {
        audioSynth.stopTearSound();
        executeOpen(count);
      }
    };
    tearFrameRef.current = requestAnimationFrame(step);
  };

  // Interactive horizontal drag-to-tear across pack wrapper
  const handlePackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== 'idle' || !canPull(activeCardCount)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    tearDragRef.current = {
      active: true,
      startX: e.clientX,
      width: Math.max(160, rect.width * 0.8),
      moved: false,
    };
    setPendingCount(activeCardCount);
    audioSynth.startTearSound();
  };

  const handlePackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = packRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const sx = ((e.clientX - rect.left) / rect.width - 0.5) * 100;
      const sy = ((e.clientY - rect.top) / rect.height - 0.5) * 100;
      el.style.setProperty('--shine-x', `${sx.toFixed(1)}%`);
      el.style.setProperty('--shine-y', `${sy.toFixed(1)}%`);
    }

    if (!tearDragRef.current.active || phase === 'splash' || phase === 'stack' || phase === 'grid') {
      return;
    }

    const dx = e.clientX - tearDragRef.current.startX;
    if (Math.abs(dx) > 6) {
      tearDragRef.current.moved = true;
      if (phase === 'idle') setPhase('tearing');
    }
    const p = Math.max(0, Math.min(1, dx / tearDragRef.current.width));
    setTearProgress(p);
    audioSynth.updateTearSound(p);

    if (p >= 0.88) {
      tearDragRef.current.active = false;
      audioSynth.stopTearSound();
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      executeOpen(pendingCount);
    }
  };

  const handlePackPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!tearDragRef.current.active) return;
    const wasMoved = tearDragRef.current.moved;
    tearDragRef.current.active = false;
    audioSynth.stopTearSound();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (!wasMoved) {
      // Single click -> crisp auto-tear!
      triggerAutoTear(activeCardCount);
    } else if (tearProgress >= 0.52) {
      // Finish tear automatically past halfway
      executeOpen(pendingCount);
    } else {
      // Spring seal back
      setTearProgress(0);
      setPhase('idle');
    }
  };

  const skipSplash = () => {
    if (phase !== 'splash') return;
    if (splashTimerRef.current) window.clearTimeout(splashTimerRef.current);
    if (outcomes[0]) audioSynth.playRarityReveal(outcomes[0].body.rarity);
    setPhase(outcomes.length >= 10 ? 'grid' : 'stack');
  };

  // Multi-card stack flick/advance mechanics (100bcards feel!)
  const advanceStack = (dir: -1 | 1 = -1) => {
    if (isDismissing) return;
    audioSynth.playCardSwipe();
    setIsDismissing(true);
    const el = stackCardRef.current;
    if (el) {
      el.style.setProperty('--swipe-x', `${dir * 420}px`);
      el.style.setProperty('--swipe-y', '-34px');
      el.style.setProperty('--swipe-angle', `${dir * 18}deg`);
      el.style.opacity = '0';
    }

    window.setTimeout(() => {
      if (el) {
        el.style.setProperty('--swipe-x', '0px');
        el.style.setProperty('--swipe-y', '0px');
        el.style.setProperty('--swipe-angle', '0deg');
        el.style.opacity = '1';
      }
      setIsDismissing(false);

      if (stackIndex + 1 < outcomes.length) {
        const nextIdx = stackIndex + 1;
        setStackIndex(nextIdx);
        audioSynth.playRarityReveal(outcomes[nextIdx].body.rarity);
      } else {
        setPhase('idle');
        setOutcomes([]);
      }
    }, 230);
  };

  const cancelSwipe = () => {
    const el = stackCardRef.current;
    const gesture = swipeRef.current;
    swipeRef.current = null;
    if (!el || !gesture) return;
    if (el.hasPointerCapture(gesture.pointer)) el.releasePointerCapture(gesture.pointer);
    el.style.removeProperty('--swipe-x');
    el.style.removeProperty('--swipe-y');
    el.style.removeProperty('--swipe-angle');
    setIsSwiping(false);
  };

  const handleStackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDismissing || !e.isPrimary || e.button !== 0) return;
    if ((e.target as Element).closest('canvas, button, input, select, textarea, a, [role="button"]')) return;
    swipeRef.current = { pointer: e.pointerId, startX: e.clientX, startY: e.clientY, horizontal: false };
  };

  const handleStackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const gesture = swipeRef.current;
    if (!gesture || gesture.pointer !== e.pointerId) return;
    const dx = e.clientX - gesture.startX;
    const dy = e.clientY - gesture.startY;
    if (!gesture.horizontal) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.5) { cancelSwipe(); return; }
      gesture.horizontal = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsSwiping(true);
    }
    e.currentTarget.style.setProperty('--swipe-x', dx + 'px');
    e.currentTarget.style.setProperty('--swipe-y', dy * 0.25 + 'px');
    e.currentTarget.style.setProperty('--swipe-angle', dx * 0.045 + 'deg');
  };

  const handleStackPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const gesture = swipeRef.current;
    if (!gesture || gesture.pointer !== e.pointerId) return;
    const dx = e.clientX - gesture.startX;
    const dy = e.clientY - gesture.startY;
    cancelSwipe();
    if (gesture.horizontal && Math.abs(dx) > 95 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      advanceStack(dx < 0 ? -1 : 1);
    }
  };

  const handleChestClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (pendingChests <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setChestPopping(true);
    audioSynth.playChestOpen();
    emitFxBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, 'SSR', 40);
    openPendingChest();
    window.setTimeout(() => setChestPopping(false), 450);
  };

  // Determine how many visible pips to show in the level bar (capped neatly to 16 pips)
  const visiblePipSlots = Math.min(16, xpRequired);
  const filledPipSlots = Math.min(
    visiblePipSlots,
    Math.round((xp / Math.max(1, xpRequired)) * visiblePipSlots),
  );

  const currentOutcome = outcomes[stackIndex];
  const highestGridRarity = useMemo(() => {
    return outcomes.reduce<Rarity>(
      (best, item) =>
        RARITY_ORDER.indexOf(item.body.rarity) > RARITY_ORDER.indexOf(best) ? item.body.rarity : best,
      'N',
    );
  }, [outcomes]);

  const stockPanel = (
    <>
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-sky-200">
        <span>{lang === 'zh' ? '基础巡天能量' : 'Survey energy'} <b className="font-mono-sci">{gmMode ? '∞' : packEnergy + ' / ' + MAX_PACK_ENERGY}</b></span>
        {emptyStock && <span className="font-mono-sci">{lang === 'zh' ? '下次自动补给' : 'Next refill'} 00:{String(refillSeconds).padStart(2, '0')}</span>}
      </div>
      {emptyStock && (
        <div className="mt-2 flex flex-wrap justify-center gap-2 text-xs">
          <button type="button" onClick={() => setActiveTab('market')} className="rounded-full border border-sky-400/40 bg-sky-950 px-3 py-2 text-sky-200 cursor-pointer">
            {lang === 'zh' ? '前往星域市场免费领包' : 'Claim a free market pack'}
          </button>
          <button type="button" disabled={pendingChests <= 0} onClick={handleChestClick} className="rounded-full border border-amber-400/40 bg-amber-950 px-3 py-2 text-amber-200 cursor-pointer disabled:opacity-40">
            {lang === 'zh' ? '开启补给箱' : 'Open supply chest'} ({pendingChests})
          </button>
        </div>
      )}
    </>
  );

  return (
    <div className={`relative w-full max-w-5xl mx-auto flex flex-col items-center pt-2 px-3 sm:px-6 min-h-[calc(100vh-88px)] ${phase === 'stack' ? 'pb-[72px]' : 'pb-28'}`}>
      {/* Top Observatory Title + Level Pips + Supply Chest (100bcards signature header) */}
      {phase !== 'stack' && <header className="w-full flex flex-col items-center text-center mb-4">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight bg-gradient-to-r from-amber-200 via-white to-sky-200 bg-clip-text text-transparent">
            {pickText(UI_STRINGS.appTitle, lang)}
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-lg">
          {pickText(UI_STRINGS.appSubtitle, lang)}
        </p>

        {/* Rarity-Colored XP Pip Bar + Odds Info + Supply Chest */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5 px-3.5 py-2 rounded-2xl glass-panel">
          <button
            type="button"
            onClick={() => {
              audioSynth.playHoverTick();
              setShowOddsModal(true);
            }}
            className="flex items-center gap-1.5 text-xs font-bold text-amber-200 hover:text-white transition-colors cursor-pointer"
          >
            <span className="font-mono-sci px-2 py-0.5 rounded-lg bg-amber-400/15 border border-amber-300/35">
              Lv.{level}
            </span>
            <Info className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {/* Individual Rarity-Tinted Rounded Pips */}
          <div
            className="flex items-center gap-1"
            title={`EXP ${xp} / ${xpRequired}`}
          >
            {Array.from({ length: visiblePipSlots }).map((_, idx) => {
              const isFilled = idx < filledPipSlots;
              const pipRarity = xpPips[xpPips.length - filledPipSlots + idx] ?? 'R';
              const color = RARITY_COLORS[pipRarity].hex;
              return (
                <span
                  key={idx}
                  className="w-2.5 h-2 rounded-full transition-all duration-300"
                  style={{
                    backgroundColor: isFilled ? color : 'rgba(148, 163, 184, 0.18)',
                    boxShadow: isFilled ? `0 0 8px ${color}88` : 'none',
                  }}
                />
              );
            })}
          </div>

          <span className="font-mono-sci text-[11px] text-slate-400">
            {xp}/{xpRequired}
          </span>

          {/* Supply Chest Button */}
          <button
            type="button"
            onClick={handleChestClick}
            disabled={pendingChests <= 0}
            title={pickText(UI_STRINGS.chestReady, lang)}
            className={`relative flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-semibold border transition-all ${
              pendingChests > 0
                ? 'bg-gradient-to-r from-amber-500/30 to-orange-500/30 border-amber-300/65 text-amber-100 cursor-pointer hover:scale-105 shadow-[0_0_20px_rgba(251,191,36,0.35)]'
                : 'bg-slate-900/50 border-white/8 text-slate-500 cursor-default'
            } ${chestPopping ? 'scale-125' : ''}`}
          >
            <Gift className={`w-3.5 h-3.5 ${pendingChests > 0 ? 'animate-bounce' : ''}`} />
            {pendingChests > 0 && (
              <span className="font-mono-sci text-[10px] font-bold bg-rose-500 text-white px-1.5 rounded-full">
                {pendingChests}
              </span>
            )}
          </button>

          <span className="hidden sm:inline font-mono-sci text-[11px] text-slate-400 pl-1 border-l border-white/10">
            {pickText(UI_STRINGS.packsOpened, lang)} {totalPulls}
          </span>
        </div>
      </header>}

      {/* ====================================================================
          PHASE: IDLE / TEARING — 3D Foil Cosmic Booster Pack Stage
         ==================================================================== */}
      {(phase === 'idle' || phase === 'tearing') && (
        <div className="w-full flex flex-col items-center">
          {/* Center 3D Pack Stage */}
          <div className="pack-stage-perspective relative flex flex-col items-center justify-center my-2 sm:my-4">
            {/* Volumetric Light Beams erupting from tear slit */}
            <div
              className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[300px] h-[220px] flex justify-center gap-4 transition-opacity duration-150"
              style={{ opacity: Math.min(1, tearProgress * 1.45) }}
            >
              {[0, 1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="tear-ribbon w-8 h-full rounded-full"
                  style={{
                    animationDelay: `${i * 0.16}s`,
                    background: `linear-gradient(180deg, transparent 0%, ${activePack.foilTint}88 55%, #ffffffdd 100%)`,
                    transform: `rotate(${(i - 2) * 8}deg) scaleY(${0.35 + tearProgress * 0.9})`,
                  }}
                />
              ))}
            </div>

            {/* Interactive 3D Booster Pack Shell */}
            <div
              ref={packRef}
              onPointerDown={handlePackPointerDown}
              onPointerMove={handlePackPointerMove}
              onPointerUp={handlePackPointerUp}
              onPointerCancel={() => {
                if (!tearDragRef.current.active) return;
                tearDragRef.current.active = false;
                audioSynth.stopTearSound();
                setTearProgress(0);
                setPhase('idle');
              }}
              role="button"
              aria-disabled={!canPull(activeCardCount)}
              tabIndex={canPull(activeCardCount) ? 0 : -1}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  triggerAutoTear(activeCardCount);
                }
              }}
              aria-label={pickText(activePack.name, lang)}
              className={`pack-3d-shell relative w-[238px] sm:w-[266px] h-[346px] sm:h-[382px] select-none touch-none cursor-grab active:cursor-grabbing ${
                phase === 'tearing' ? 'pack-tearing' : ''
              }`}
              style={{
                transform:
                  phase === 'tearing'
                    ? `scale(${1 + tearProgress * 0.05}) rotateZ(${-tearProgress * 2.5}deg)`
                    : undefined,
              }}
            >
              {/* Tearable Crimped Top Foil Strip that curls away as --tear increases */}
              <div
                className="pack-crimp-top absolute top-0 left-0 right-0 h-9 rounded-t-xl z-30 border-b border-dashed border-white/40 origin-right overflow-hidden flex items-center justify-between px-3"
                style={{
                  backgroundColor: activePack.accentGradient[0],
                  transform: `translateX(${tearProgress * 78}px) translateY(${-tearProgress * 44}px) rotateZ(${
                    tearProgress * 36
                  }deg) skewX(${-tearProgress * 18}deg)`,
                  opacity: Math.max(0, 1 - tearProgress * 0.65),
                  boxShadow: '0 4px 14px rgba(0,0,0,0.45)',
                }}
              >
                <span className="font-mono-sci text-[9px] uppercase tracking-widest text-white/75">
                  TEAR ▸▸▸
                </span>
                <span className="font-mono-sci text-[10px] font-bold bg-black/45 text-white px-2 py-0.5 rounded-full">
                  {activeCardCount} {lang === 'zh' ? '张' : '×'}
                </span>
              </div>

              {/* Inner glowing tear slit visible underneath top strip */}
              <div
                className="absolute top-7 left-1 right-1 h-4 z-10 rounded-full blur-[4px] transition-opacity"
                style={{
                  opacity: Math.min(1, tearProgress * 1.8),
                  background: `linear-gradient(90deg, ${activePack.foilTint}, #ffffff, ${activePack.foilTint})`,
                }}
              />

              {/* Main Foil Pack Body */}
              <div
                className="absolute top-8 bottom-0 left-0 right-0 rounded-b-2xl overflow-hidden border border-white/25 shadow-[0_24px_60px_rgba(0,0,0,0.75)] flex flex-col items-center justify-between pt-5 pb-6 px-4"
                style={{
                  background: `linear-gradient(155deg, ${activePack.accentGradient[0]} 0%, ${activePack.accentGradient[1]} 52%, ${activePack.accentGradient[2]} 100%)`,
                }}
              >
                {/* Foil metallic sheen */}
                <div className="pack-foil-sheen absolute inset-0 pointer-events-none z-20" />

                {/* Subtle observatory reticle ring behind emblem */}
                <div className="pointer-events-none absolute top-[43%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-44 h-44 rounded-full border border-white/15 border-dashed" />

                {/* Top subtitle pill */}
                <div className="relative z-10 font-mono-sci text-[10px] tracking-widest uppercase px-2.5 py-0.5 rounded-full bg-black/35 border border-white/20 text-white/90">
                  {pickText(activePack.subtitle, lang)}
                </div>

                {/* Procedural Celestial Sphere Preview Emblem */}
                <div className="relative z-10 w-32 h-32 sm:w-36 sm:h-36 rounded-full p-1 bg-gradient-to-br from-white/35 via-white/10 to-transparent shadow-[0_0_40px_rgba(255,255,255,0.22)]">
                  <PackCover
                    packId={selectedPackId}
                    size={220}
                    className="w-full h-full rounded-full"
                    alt={pickText(activePack.name, lang)}
                  />
                </div>

                {/* Pack Name & Rarity Indicators */}
                <div className="relative z-10 text-center space-y-2 w-full">
                  <div className="text-xl sm:text-2xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
                    {pickText(activePack.name, lang)}
                  </div>
                  <div className="flex items-center justify-center gap-1.5">
                    {RARITY_ORDER.map((r) => {
                      const minIdx = activePack.minRarity
                        ? RARITY_ORDER.indexOf(activePack.minRarity)
                        : 0;
                      const enabled = RARITY_ORDER.indexOf(r) >= minIdx;
                      return (
                        <span
                          key={r}
                          className={`font-mono-sci text-[9px] font-bold px-1.5 py-0.5 rounded ${
                            enabled ? 'bg-black/45 border border-white/20' : 'opacity-20 bg-black/30'
                          }`}
                          style={{ color: enabled ? RARITY_COLORS[r].hex : '#64748b' }}
                        >
                          {r}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* Bottom Crimp */}
                <div className="pack-crimp-bottom absolute bottom-0 left-0 right-0 h-5 border-t border-white/20 opacity-85" />
              </div>
            </div>

            {/* Grounded Floating Pack Shadow */}
            <div
              className="mt-5 w-44 h-4 rounded-full bg-black/70 blur-md"
              style={{ animation: 'shadowPulse 5.2s ease-in-out infinite' }}
            />

            {/* Tear Progress / Hint */}
            <p className="mt-2 text-xs text-slate-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              {pickText(UI_STRINGS.tearHint, lang)}
            </p>
          </div>

          {stockPanel}

          {/* Primary Pull Action Buttons */}
          <div className="flex flex-wrap items-center justify-center gap-3 mt-3">
            <button
              type="button"
              disabled={phase !== 'idle' || !canPull(activeCardCount)}
              onClick={() => triggerAutoTear(activeCardCount)}
              className="disabled:opacity-40 disabled:cursor-not-allowed dock-pill px-6 py-3 rounded-full text-sm font-bold text-amber-100 hover:text-white hover:scale-[1.03] active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              {activeTrayItem
                ? lang === 'zh' ? `开启卡槽包 ×1（余 ${activeTrayItem.quantity} 包）` : `Open Tray Pack ×1 (${activeTrayItem.quantity} left)`
                : pickText(UI_STRINGS.singlePull, lang)}
            </button>

            {!activeTrayItem && activePack.allowTenPull && (
              <button
                type="button"
                disabled={!canPull(10) || phase === 'tearing'}
                onClick={() => triggerAutoTear(10)}
                className="disabled:opacity-40 disabled:cursor-not-allowed px-6 py-3 rounded-full text-sm font-bold bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-slate-950 shadow-[0_10px_28px_rgba(251,191,36,0.35)] hover:brightness-110 hover:scale-[1.03] active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
              >
                <Layers className="w-4 h-4" />
                {pickText(UI_STRINGS.tenPull, lang)}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                audioSynth.playHoverTick();
                setShowNamingModal(true);
              }}
              className="px-4 py-3 rounded-full text-xs sm:text-sm font-semibold bg-fuchsia-500/15 hover:bg-fuchsia-500/25 border border-fuchsia-400/40 text-fuchsia-200 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Wand2 className="w-4 h-4" />
              {pickText(UI_STRINGS.namingPackBtn, lang)}
            </button>
          </div>

          {/* Specialty Pack Tray (#tray — Supply Chest & Sector Market packs!) */}
          {tray.length > 0 && (
            <div className="w-full max-w-2xl mt-5">
              <div className="flex items-center justify-between px-1 mb-2">
                <span className="text-[11px] uppercase tracking-wider text-amber-200/90 font-semibold flex items-center gap-1.5">
                  <Gift className="w-3.5 h-3.5" />
                  {formatTraySummary(tray, lang)}
                </span>
                {activeTrayItem && (
                  <button
                    type="button"
                    onClick={() => selectPack('deep_basic', null)}
                    className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    {lang === 'zh' ? '切换回常驻卡包' : 'Switch to Standard Packs'}
                  </button>
                )}
              </div>
              <div className="flex gap-2.5 overflow-x-auto pb-2 px-1">
                {tray.map((item, idx) => {
                  const pDef = PACK_CATALOG[item.packId];
                  const isSel = activeTrayInstanceId === item.instanceId;
                  const isNewLanded = recentTrayLandingId === item.instanceId;
                  return (
                    <button
                      key={item.instanceId}
                      type="button"
                      aria-pressed={isSel}
                      title={item.label && pickText(item.label, lang)}
                      onClick={() => {
                        audioSynth.playHoverTick();
                        selectPack(item.packId, item.instanceId);
                      }}
                      style={{ '--ph': `${idx * 0.45}s` } as React.CSSProperties}
                      className={`mini-pack-sway shrink-0 rounded-xl p-2.5 w-36 text-left border transition-all cursor-pointer ${
                        isSel
                          ? 'border-amber-300 bg-amber-400/15 shadow-[0_0_20px_rgba(251,191,36,0.28)]'
                          : 'border-white/12 bg-slate-900/75 hover:border-white/30'
                      } ${item.quantity > 1 ? 'tray-stacked' : ''} ${isNewLanded ? 'tray-landed' : ''}`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: pDef.foilTint }}
                        />
                        <span className={`rounded-full px-1.5 border font-mono-sci text-[10px] font-bold ${item.quantity > 1
                          ? 'border-amber-300/70 bg-amber-400/20 text-amber-100 shadow-[0_0_8px_#fbbf2455]' : 'border-slate-600 text-slate-300'}`}>
                          ×{item.quantity} {lang === 'zh' ? '包' : item.quantity === 1 ? 'pack' : 'packs'}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-white truncate">
                        {pickText(pDef.name, lang)}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">
                        {lang === 'zh' ? `每包 ${item.cardCount} 张` : `${item.cardCount} ${item.cardCount === 1 ? 'card' : 'cards'} per pack`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {gmMode && (
            <section className="w-full max-w-3xl mt-5 p-3 rounded-2xl border border-violet-400/35 bg-violet-950/35">
              <h2 className="text-xs text-violet-200 font-semibold mb-2">
                {lang === 'zh' ? 'GM 模式 · 天文观测科技树卡包' : 'GM Mode · Observatory Tech-Tree Packs'}
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {PERMANENT_PACK_IDS.map(id => {
                  const pack = PACK_CATALOG[id];
                  const selected = !activeTrayItem && id === selectedPackId;
                  return (
                    <button key={id} type="button" aria-pressed={selected} onClick={() => selectPack(id)}
                      className={'rounded-xl p-2.5 text-left border cursor-pointer ' + (selected
                        ? 'border-amber-300/75 bg-slate-900' : 'border-white/10 bg-slate-900/65 hover:border-violet-300/50')}>
                      <span className="flex items-center gap-2 text-xs font-bold text-white">
                        <i className="w-2 h-2 shrink-0 rounded-full" style={{ backgroundColor: pack.foilTint }} />
                        {pickText(pack.name, lang)}
                      </span>
                      <span className="mt-1 block text-[10px] text-slate-400">{pickText(pack.subtitle, lang)}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-2 mt-3">
                {[
                  { label: lang === 'zh' ? '+3 补给箱' : '+3 supply chests', action: gmAddChests },
                  { label: lang === 'zh' ? '补满能量' : 'Refill energy', action: gmRefillEnergy },
                  { label: lang === 'zh' ? '重置市场领取' : 'Reset market claims', action: gmResetMarketClaims },
                ].map(({ label, action }) => (
                  <button key={label} type="button" onClick={action} className="text-xs text-violet-100 rounded-full border border-violet-300/30 px-3 py-1 hover:bg-violet-400/20 cursor-pointer">{label}</button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ====================================================================
          PHASE: SPLASH — Tiered Rarity Anticipation Choreography
         ==================================================================== */}
      {phase === 'splash' && (
        <div
          onClick={skipSplash}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center cursor-pointer overflow-hidden select-none"
          style={{
            background:
              splashRarity === 'UR'
                ? 'radial-gradient(circle at center, rgba(244,114,182,0.45) 0%, rgba(56,189,248,0.28) 38%, rgba(6,9,19,0.97) 78%)'
                : splashRarity === 'SSR'
                  ? 'radial-gradient(circle at center, rgba(251,191,36,0.46) 0%, rgba(180,83,9,0.24) 40%, rgba(6,9,19,0.96) 78%)'
                  : splashRarity === 'SR'
                    ? 'radial-gradient(circle at center, rgba(192,132,252,0.42) 0%, rgba(88,28,135,0.22) 40%, rgba(6,9,19,0.95) 78%)'
                    : 'radial-gradient(circle at center, rgba(56,189,248,0.28) 0%, rgba(6,9,19,0.94) 70%)',
          }}
        >
          {/* Rotating God-Ray Sunburst */}
          {(splashRarity === 'SSR' || splashRarity === 'UR' || splashRarity === 'SR') && (
            <div
              className="god-ray-spin pointer-events-none absolute top-1/2 left-1/2 w-[780px] h-[780px] opacity-40"
              style={{
                background: `repeating-conic-gradient(from 0deg, ${RARITY_COLORS[splashRarity].hex}55 0deg 8deg, transparent 8deg 24deg)`,
              }}
            />
          )}

          {/* Gravitational Lensing Expanding Rings */}
          <div
            className="lens-ring-expand pointer-events-none absolute top-1/2 left-1/2 w-56 h-56 rounded-full border-2"
            style={{ borderColor: RARITY_COLORS[splashRarity].hex }}
          />
          {splashRarity === 'UR' && (
            <div
              className="lens-ring-expand pointer-events-none absolute top-1/2 left-1/2 w-40 h-40 rounded-full border-2 border-cyan-300"
              style={{ animationDelay: '0.18s' }}
            />
          )}

          {/* Vertical God-Ray Pillar for SSR/UR */}
          {(splashRarity === 'SSR' || splashRarity === 'UR') && (
            <div
              className="pointer-events-none absolute inset-y-0 w-44 blur-2xl opacity-55"
              style={{
                background: `linear-gradient(180deg, transparent, ${RARITY_COLORS[splashRarity].hex}, transparent)`,
              }}
            />
          )}

          <div className="relative z-10 text-center space-y-3 animate-pulse">
            <div className="font-mono-sci text-xs uppercase tracking-[0.35em] text-white/80">
              {lang === 'zh' ? '深空信号锁定' : 'DEEP-SPACE SIGNAL LOCKED'}
            </div>
            <div
              className="font-mono-sci text-6xl sm:text-8xl font-black tracking-wider drop-shadow-[0_0_38px_rgba(255,255,255,0.55)]"
              style={{ color: RARITY_COLORS[splashRarity].hex }}
            >
              {splashRarity}
            </div>
            <div className="text-xs text-slate-300/80">
              {lang === 'zh' ? '点击任意处跳过' : 'Click anywhere to skip'}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          PHASE: STACK — Tactile Flick-to-Swipe Card Stack with Starry Back
         ==================================================================== */}
      {phase === 'stack' && currentOutcome && (
        <div className="w-full flex flex-col items-center mt-1">
          {/* Progress Pill + Grid Switcher */}
          <div className="flex items-center gap-3 mb-3">
            <span className="font-mono-sci text-xs text-slate-300 px-3 py-1 rounded-full bg-slate-900/80 border border-white/12">
              {stackIndex + 1} / {outcomes.length}
            </span>
            {outcomes.length > 1 && (
              <button
                type="button"
                onClick={() => setPhase('grid')}
                className="text-xs text-amber-200 hover:text-white px-3 py-1 rounded-full bg-amber-400/15 border border-amber-300/35 flex items-center gap-1.5 cursor-pointer"
              >
                <Grid2x2 className="w-3.5 h-3.5" />
                {pickText(UI_STRINGS.skipAnim, lang)}
              </button>
            )}
          </div>

          {/* Stacked Cards Container */}
          <div className="relative w-full max-w-[436px] flex items-center justify-center">
            {/* Peeking Starry Astronomical Card-Backs underneath */}
            {outcomes.length - stackIndex > 2 && (
              <div
                className="card-back-starry pointer-events-none absolute inset-0 rounded-[24px] opacity-70"
                style={{ transform: 'translate(16px, 22px) scale(0.95)' }}
              />
            )}
            {outcomes.length - stackIndex > 1 && (
              <div
                className="card-back-starry pointer-events-none absolute inset-0 rounded-[24px] flex items-center justify-center"
                style={{ transform: 'translate(8px, 11px) scale(0.98)' }}
              >
                <div className="w-28 h-28 rounded-full border border-amber-300/35 flex items-center justify-center">
                  <span className="font-mono-sci text-xs tracking-widest text-amber-200/75">10²⁴</span>
                </div>
              </div>
            )}

            {/* Active Draggable Top Card */}
            <div
              key={currentOutcome.body.uid + '-' + stackIndex}
              ref={stackCardRef}
              onPointerDown={handleStackPointerDown}
              onPointerMove={handleStackPointerMove}
              onPointerUp={handleStackPointerUp}
              onPointerCancel={cancelSwipe}
              onLostPointerCapture={e => { if (e.target === e.currentTarget) cancelSwipe(); }}
              onPointerLeave={() => { if (!swipeRef.current?.horizontal) cancelSwipe(); }}
              onScrollCapture={cancelSwipe}
              className={`stack-swipe card-enter-pop w-full relative z-10 touch-pan-y select-none ${
                isSwiping ? 'is-dragging' : ''
              } ${isDismissing ? 'is-dismissing' : ''}`}
            >
              <CelestialCard
                body={currentOutcome.body}
                lang={lang}
                mode="stack"
                isNew={currentOutcome.isNew}
                brokenRecords={currentOutcome.brokenRecords}
                isFavorite={favSet.has(currentOutcome.body.uid)}
                onToggleFavorite={() => toggleFavorite(currentOutcome.body.uid)}
                onShare={() => openShareModal(currentOutcome.body)}
              />
            </div>
          </div>

          {/* 100bcards-style Bottom Dark Pill CTA (`下一张` / `下一包`) */}
          <div className="mt-5 flex items-center gap-3">
            <button
              type="button"
              onClick={() => advanceStack(-1)}
              className="dock-pill min-w-[220px] px-5 py-2.5 rounded-full flex items-center justify-between gap-4 text-sm font-bold text-white hover:scale-[1.03] active:scale-95 transition-all cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <div className="flex flex-col items-center">
                <span>
                  {stackIndex + 1 < outcomes.length
                    ? pickText(UI_STRINGS.nextCard, lang)
                    : pickText(UI_STRINGS.nextPack, lang)}
                </span>
                {outcomes.length > 1 && (
                  <div className="flex gap-1 mt-1">
                    {outcomes.map((o, idx) => (
                      <span
                        key={idx}
                        className="w-1.5 h-1.5 rounded-full transition-all"
                        style={{
                          backgroundColor:
                            idx === stackIndex
                              ? RARITY_COLORS[o.body.rarity].hex
                              : idx < stackIndex
                                ? 'rgba(255,255,255,0.45)'
                                : 'rgba(255,255,255,0.18)',
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
              <span className="w-7 h-7 rounded-full bg-amber-300 text-slate-950 flex items-center justify-center">
                <ArrowRight className="w-4 h-4" />
              </span>
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          PHASE: GRID — Ten-Pull Observatory Survey Grid (Zero WebGL leaks!)
         ==================================================================== */}
      {phase === 'grid' && outcomes.length > 0 && (
        <div className="w-full mt-1 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-white">
                {lang === 'zh' ? '巡天观测结果' : 'Survey Results'} ({outcomes.length})
              </span>
              <span
                className="font-mono-sci text-xs font-bold px-2.5 py-0.5 rounded-full bg-black/50 border"
                style={{
                  color: RARITY_COLORS[highestGridRarity].hex,
                  borderColor: `${RARITY_COLORS[highestGridRarity].hex}66`,
                }}
              >
                MAX {highestGridRarity}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setStackIndex(0);
                  setPhase('stack');
                }}
                className="text-xs px-3 py-1.5 rounded-full bg-slate-800/80 border border-white/12 text-slate-200 hover:text-white cursor-pointer"
              >
                {lang === 'zh' ? '逐张翻阅' : 'Flip Stack'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPhase('idle');
                  setOutcomes([]);
                }}
                className="text-xs font-bold px-4 py-1.5 rounded-full bg-amber-400 text-slate-950 hover:brightness-110 cursor-pointer"
              >
                {pickText(UI_STRINGS.backToStage, lang)}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {outcomes.map((item, idx) => {
              const rColor = RARITY_COLORS[item.body.rarity].hex;
              const isBest = item.body.rarity === highestGridRarity && RARITY_ORDER.indexOf(highestGridRarity) >= 2;
              return (
                <button
                  key={`${item.body.uid}-${idx}`}
                  type="button"
                  onClick={() => {
                    audioSynth.playHoverTick();
                    openCardDetail(item.body, 'pack');
                  }}
                  style={{ animationDelay: `${idx * 45}ms` }}
                  className={`card-enter-pop group relative rounded-2xl p-[2px] text-left transition-transform hover:-translate-y-1.5 cursor-pointer rarity-frame-${item.body.rarity} ${
                    isBest ? 'ring-2 ring-amber-300/60' : ''
                  }`}
                >
                  <div className="rounded-[14px] bg-[#0a0f1e] overflow-hidden h-full flex flex-col">
                    <div className="relative aspect-square w-full overflow-hidden">
                      <CelestialThumb
                        cacheKey={item.body.uid}
                        visual={item.body.visual}
                        size={GRID_THUMB_SIZE}
                        className="w-full h-full group-hover:scale-105 transition-transform duration-300"
                        alt={pickText(item.body.name, lang)}
                      />
                      <span
                        className="absolute top-1.5 left-1.5 font-mono-sci text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-black/70 border"
                        style={{ color: rColor, borderColor: `${rColor}55` }}
                      >
                        {item.body.rarity}
                      </span>
                      <div className="absolute top-1.5 right-1.5 flex flex-col items-end gap-1">
                        {item.body.isFictional && <span className="fictional-badge" title={lang === 'zh' ? '虚构星界' : 'Fictional'}>✦</span>}
                        {item.body.isReal && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-400/90 text-slate-950" title={lang === 'zh' ? '真实天体' : 'Real'}>
                            ★
                          </span>
                        )}
                        {item.isNew && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/85 text-slate-950">
                            NEW
                          </span>
                        )}
                        {item.brokenRecords.length > 0 && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-400 text-slate-950">
                            {lang === 'zh' ? '破纪录!' : 'REC!'}
                          </span>
                        )}
                        {item.body.visual.dysonSwarmIntensity > 0.05 && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-cyan-400 text-slate-950">
                            ☀ {lang === 'zh' ? '戴森云' : 'DYSON'}
                          </span>
                        )}
                        {item.body.biosphere.hasLife && (
                          <span
                            className="font-mono-sci text-[9px] font-bold px-1.5 py-0.5 rounded bg-black/75 border flex items-center gap-0.5"
                            style={{
                              color: LIFE_COMPLEXITY_LABELS[item.body.biosphere.complexity].color,
                              borderColor: `${LIFE_COMPLEXITY_LABELS[item.body.biosphere.complexity].color}77`,
                            }}
                          >
                            <Dna className="w-2.5 h-2.5" />
                            L{item.body.biosphere.complexityLevel}
                          </span>
                        )}
                      </div>
                      {item.body.visual.supercriticalSheen > 0.05 ? (
                        <span className="absolute bottom-1.5 left-1.5 text-[9px] font-semibold px-1.5 py-0.5 rounded bg-fuchsia-500/40 text-fuchsia-100 border border-cyan-300/45 backdrop-blur-sm">
                          ◈ {lang === 'zh' ? '超临界海' : 'Supercritical'}
                        </span>
                      ) : item.body.oceanDetail.hasOcean &&
                        !item.body.oceanDetail.isSubsurface &&
                        item.body.oceanDetail.composition[0] &&
                        item.body.oceanDetail.composition[0].formula !== 'H₂O' ? (
                        <span className="absolute bottom-1.5 left-1.5 font-mono-sci text-[9px] font-semibold px-1.5 py-0.5 rounded bg-black/70 text-cyan-200 border border-cyan-400/40 backdrop-blur-sm">
                          {item.body.oceanDetail.composition[0].formula} {lang === 'zh' ? '海' : 'Sea'}
                        </span>
                      ) : null}
                    </div>
                    <div className="p-2 flex-1 flex flex-col justify-between">
                      <div className="text-xs font-bold text-white truncate">
                        {pickText(item.body.name, lang)}
                      </div>
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-[10px] text-slate-400 truncate max-w-[68%]">
                          {pickText(SUBTYPE_MAP[item.body.subtype].name, lang)}
                        </span>
                        <span className="font-mono-sci text-xs font-bold" style={{ color: rColor }}>
                          {Math.round(item.body.score)}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {emptyStock && <div className="flex flex-col items-center">{stockPanel}</div>}

          {/* Quick Re-pull CTA */}
          {!activeTrayItem && (
            <div className="flex justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={!canPull(10)}
                onClick={() => triggerAutoTear(10)}
                className="disabled:opacity-40 disabled:cursor-not-allowed px-6 py-2.5 rounded-full text-sm font-bold bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 hover:brightness-110 shadow-[0_8px_24px_rgba(251,191,36,0.3)] cursor-pointer flex items-center gap-2"
              >
                <Layers className="w-4 h-4" />
                {lang === 'zh' ? '再来十连巡天' : 'Survey ×10 Again'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
