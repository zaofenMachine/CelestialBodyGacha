import { displayScore } from '../core/scoring';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Dna,
  Gift,
  Grid2x2,
  Info,
  Layers,
  RotateCcw,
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
import { planTrayBatchOpen } from '../store/tray';
import { CelestialThumb } from './CelestialThumb';
import { CelestialCard } from './CelestialCard';
import { emitFxBurst } from './StarfieldCanvas';
import { audioSynth } from '../render/audioSynth';

type StagePhase = 'idle' | 'tearing' | 'splash' | 'stack' | 'grid';

type PullAction =
  | { kind: 'standard'; count: 1 | 10 }
  | { kind: 'tray-single'; packId: PackId; trayInstanceId: string; cardCount: number }
  | { kind: 'tray-batch'; packId: PackId; trayInstanceId: string; packCount: number; cardCount: number };

const MAX_PREFETCH_THUMBS = 12;

function gridColumnsClass(cardCount: number): string {
  if (cardCount === 3 || cardCount === 6 || cardCount === 9) {
    return 'grid-cols-2 sm:grid-cols-3 md:grid-cols-3';
  }
  if (cardCount === 4 || cardCount === 8 || cardCount === 12) {
    return 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4';
  }
  return 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5';
}

export const PackOpener: React.FC = () => {
  const {
    language: lang,
    level,
    xp,
    xpPips,
    pendingChests,
    totalPulls,
    packEnergy, lastEnergyRefillAt, syncPackEnergy,
    setActiveTab,
    tray,
    selectedPackId,
    activeTrayInstanceId,
    recentTrayLandingId,
    cards,
    selectPack,
    performPull,
    performTrayBatchPull,
    openPendingChest,
    setShowOddsModal,
    setShowNamingModal,
    openCardDetail,
    toggleFavorite,
    openShareModal,
  } = useGameStore();

  const [phase, setPhase] = useState<StagePhase>('idle');
  const [tearProgress, setTearProgress] = useState(0); // 0..1
  const [pendingAction, setPendingAction] = useState<PullAction | null>(null);
  const [outcomes, setOutcomes] = useState<PullOutcomeItem[]>([]);
  const [lastOpenedMeta, setLastOpenedMeta] = useState<{ kind: 'standard' | 'tray'; packCount: number } | null>(null);
  const [preferGridReveal, setPreferGridReveal] = useState(false);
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
  const activeTrayBatchPlan = useMemo(
    () => (activeTrayItem ? planTrayBatchOpen(activeTrayItem) : null),
    [activeTrayItem],
  );
  const canBatchOpenTray = Boolean(activeTrayItem && activeTrayBatchPlan && activeTrayBatchPlan.packCount >= 2);
  const canPull = (count: number) => activeTrayItem ? activeTrayItem.cardCount === count : packEnergy >= count;
  const buildSingleAction = (): PullAction | null => {
    if (activeTrayItem) {
      return {
        kind: 'tray-single',
        packId: activeTrayItem.packId,
        trayInstanceId: activeTrayItem.instanceId,
        cardCount: activeTrayItem.cardCount,
      };
    }
    return packEnergy >= 1 ? { kind: 'standard', count: 1 } : null;
  };
  const buildTrayBatchAction = (): PullAction | null => {
    if (!activeTrayItem || !activeTrayBatchPlan || activeTrayBatchPlan.packCount < 2) return null;
    return {
      kind: 'tray-batch',
      packId: activeTrayItem.packId,
      trayInstanceId: activeTrayItem.instanceId,
      packCount: activeTrayBatchPlan.packCount,
      cardCount: activeTrayBatchPlan.cardCount,
    };
  };
  const canExecuteAction = (action: PullAction | null): boolean => {
    if (!action) return false;
    if (action.kind === 'standard') return !activeTrayItem && packEnergy >= action.count;
    if (!activeTrayItem || activeTrayItem.instanceId !== action.trayInstanceId || activeTrayItem.packId !== action.packId) {
      return false;
    }
    if (action.kind === 'tray-single') return activeTrayItem.cardCount === action.cardCount;
    return Boolean(activeTrayBatchPlan && action.packCount >= 2 && action.packCount <= activeTrayBatchPlan.packCount);
  };
  const emptyStock = !activeTrayItem && packEnergy === 0;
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
  const executeOpen = (actionOverride?: PullAction | null) => {
    const action = actionOverride ?? pendingAction ?? buildSingleAction();
    if (!action) {
      setPhase('idle');
      setTearProgress(0);
      setPendingAction(null);
      return;
    }
    const pulled =
      action.kind === 'tray-batch'
        ? performTrayBatchPull(action.packId, action.trayInstanceId, action.packCount)
        : action.kind === 'tray-single'
          ? performPull(action.packId, action.cardCount, action.trayInstanceId)
          : performPull('deep_basic', action.count, null);
    setPendingAction(null);
    if (pulled.length === 0) {
      setPhase('idle');
      setTearProgress(0);
      return;
    }
    const openInGrid = action.kind === 'tray-batch' || pulled.length >= 10;
    const visibleResults = openInGrid ? pulled.slice(0, MAX_PREFETCH_THUMBS) : pulled.slice(0, 1);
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
    setLastOpenedMeta({
      kind: action.kind === 'standard' ? 'standard' : 'tray',
      packCount: action.kind === 'tray-batch' ? action.packCount : 1,
    });
    setPreferGridReveal(openInGrid);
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
      setPhase(openInGrid ? 'grid' : 'stack');
    }, splashMs);
  };

  // Smooth automated foil tear animation (on single click or Spacebar)
  const triggerAutoTear = (actionOverride?: PullAction | null) => {
    if (phase !== 'idle' && phase !== 'grid') return;
    const action = actionOverride ?? buildSingleAction();
    if (!canExecuteAction(action) || !action) return;
    setPendingAction(action);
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
        executeOpen(action);
      }
    };
    tearFrameRef.current = requestAnimationFrame(step);
  };

  // Interactive horizontal drag-to-tear across pack wrapper
  const handlePackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const action = buildSingleAction();
    if (phase !== 'idle' || !canExecuteAction(action) || !action) return;
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    tearDragRef.current = {
      active: true,
      startX: e.clientX,
      width: Math.max(160, rect.width * 0.8),
      moved: false,
    };
    setPendingAction(action);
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
      executeOpen(pendingAction);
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
      triggerAutoTear(buildSingleAction());
    } else if (tearProgress >= 0.52) {
      // Finish tear automatically past halfway
      executeOpen(pendingAction);
    } else {
      // Spring seal back
      setTearProgress(0);
      setPendingAction(null);
      setPhase('idle');
    }
  };

  const skipSplash = () => {
    if (phase !== 'splash') return;
    if (splashTimerRef.current) window.clearTimeout(splashTimerRef.current);
    if (outcomes[0]) audioSynth.playRarityReveal(outcomes[0].body.rarity);
    setPhase(preferGridReveal || outcomes.length >= 10 ? 'grid' : 'stack');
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
    emitFxBurst(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
      pendingChests >= 3 ? 'UR' : 'SSR',
      Math.min(80, 36 + pendingChests * 6),
    );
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

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [phase]);

  const stockPanel = (
    <>
      <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-[11px] sm:text-xs text-sky-200">
        <span className="text-slate-400 inline-flex items-center gap-1">
          <Sparkles className="w-3 h-3 text-amber-300 shrink-0" />
          {pickText(UI_STRINGS.tearHint, lang)}
        </span>
        <span className="text-slate-600 hidden min-[360px]:inline">·</span>
        <span className="whitespace-nowrap">
          {activeTrayItem
            ? (lang === 'zh'
                ? <>当前卡槽余 <b className="font-mono-sci">{activeTrayItem.quantity}</b> 包 · 本包 {activeCardCount} 张</>
                : <>Tray stack <b className="font-mono-sci">{activeTrayItem.quantity}</b> left · {activeCardCount} {activeCardCount === 1 ? 'card' : 'cards'} next</>)
            : (lang === 'zh'
                ? <>基础巡天能量 <b className="font-mono-sci">{packEnergy + ' / ' + MAX_PACK_ENERGY}</b></>
                : <>Survey energy <b className="font-mono-sci">{packEnergy + ' / ' + MAX_PACK_ENERGY}</b></>)}
        </span>
        {emptyStock && <span className="font-mono-sci whitespace-nowrap">{lang === 'zh' ? '下次自动补给' : 'Next refill'} 00:{String(refillSeconds).padStart(2, '0')}</span>}
      </div>
      {emptyStock && (
        <div className="mt-1.5 flex flex-wrap justify-center gap-2 text-xs">
          <button type="button" onClick={() => setActiveTab('market')} className="rounded-full border border-sky-400/40 bg-sky-950 px-3 py-1.5 text-sky-200 cursor-pointer">
            {lang === 'zh' ? '前往星域市场免费领包' : 'Claim a free market pack'}
          </button>
          <button type="button" disabled={pendingChests <= 0} onClick={handleChestClick} className="rounded-full border border-amber-400/40 bg-amber-950 px-3 py-1.5 text-amber-200 cursor-pointer disabled:opacity-40">
            {lang === 'zh' ? '一键领取补给箱' : 'Claim all chests'} ({pendingChests})
          </button>
        </div>
      )}
    </>
  );

  const isIdle = phase === 'idle' || phase === 'tearing';

  return (
    <div
      className={`relative w-full max-w-5xl mx-auto flex flex-col items-center px-2.5 sm:px-6 ${
        phase === 'stack'
          ? 'pt-0.5 pb-[76px]'
          : phase === 'grid'
            ? 'pt-0.5 pb-0 overflow-hidden'
            : 'pt-0.5 sm:pt-2 pb-[74px] sm:pb-28 justify-between'
      }`}
      style={
        isIdle
          ? { minHeight: 'calc(100dvh - var(--hb-content-top, 40px) - var(--hb-safe-bottom, 0px))' }
          : undefined
      }
    >
      {/* Top Observatory Title + Level Pips + Supply Chest (compact single-row on mobile) */}
      {isIdle && <header className="w-full shrink-0 flex flex-col items-center text-center mb-1 sm:mb-3">
        <div className="flex items-center gap-2">
          <h1 className="text-xl sm:text-4xl font-black tracking-tight bg-gradient-to-r from-amber-200 via-white to-sky-200 bg-clip-text text-transparent leading-tight">
            {pickText(UI_STRINGS.appTitle, lang)}
          </h1>
        </div>
        <p className="hidden sm:block text-sm text-slate-400 mt-1 max-w-lg">
          {pickText(UI_STRINGS.appSubtitle, lang)}
        </p>

        {/* Rarity-Colored XP Pip Bar + Odds Info + Supply Chest (always 1 single line) */}
        <div className="mt-1.5 sm:mt-3 flex flex-nowrap items-center justify-center gap-1.5 sm:gap-2.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-2xl glass-panel max-w-full">
          <button
            type="button"
            onClick={() => {
              audioSynth.playHoverTick();
              setShowOddsModal(true);
            }}
            className="flex items-center gap-1 sm:gap-1.5 text-xs font-bold text-amber-200 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <span className="font-mono-sci px-1.5 sm:px-2 py-0.5 rounded-lg bg-amber-400/15 border border-amber-300/35 whitespace-nowrap">
              Lv.{level}
            </span>
            <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>

          {/* Individual Rarity-Tinted Rounded Pips */}
          <div
            className="flex items-center gap-[3px] sm:gap-1 min-w-0"
            title={`EXP ${xp} / ${xpRequired}`}
          >
            {Array.from({ length: visiblePipSlots }).map((_, idx) => {
              const isFilled = idx < filledPipSlots;
              const pipRarity = xpPips[xpPips.length - filledPipSlots + idx] ?? 'R';
              const color = RARITY_COLORS[pipRarity].hex;
              return (
                <span
                  key={idx}
                  className="w-1.5 h-1.5 sm:w-2.5 sm:h-2 rounded-full transition-all duration-300 shrink-0"
                  style={{
                    backgroundColor: isFilled ? color : 'rgba(148, 163, 184, 0.18)',
                    boxShadow: isFilled ? `0 0 8px ${color}88` : 'none',
                  }}
                />
              );
            })}
          </div>

          <span className="font-mono-sci text-[10px] sm:text-[11px] text-slate-400 whitespace-nowrap shrink-0">
            {xp}/{xpRequired}
          </span>

          {/* Supply Chest Button */}
          <button
            type="button"
            onClick={handleChestClick}
            disabled={pendingChests <= 0}
            aria-label={pickText(UI_STRINGS.chestReady, lang)}
            title={pickText(UI_STRINGS.chestReady, lang)}
            className={`relative flex items-center gap-1 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-xl text-xs font-semibold border transition-all shrink-0 ${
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

          <span className="hidden sm:inline font-mono-sci text-[11px] text-slate-400 pl-1 border-l border-white/10 whitespace-nowrap">
            {pickText(UI_STRINGS.packsOpened, lang)} {totalPulls}
          </span>
        </div>
      </header>}

      {/* ====================================================================
          PHASE: IDLE / TEARING — 3D Foil Cosmic Booster Pack Stage
         ==================================================================== */}
      {isIdle && (
        <div className="w-full flex-1 flex flex-col items-center justify-evenly gap-2 sm:gap-3">
          {/* Center 3D Pack Stage */}
          <div className="pack-stage-perspective relative flex flex-col items-center justify-center my-0.5 sm:my-2">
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
                setPendingAction(null);
                setPhase('idle');
              }}
              role="button"
              aria-disabled={!canPull(activeCardCount)}
              tabIndex={canPull(activeCardCount) ? 0 : -1}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  triggerAutoTear(buildSingleAction());
                }
              }}
              aria-label={pickText(activePack.name, lang)}
              className={`pack-3d-shell relative w-auto select-none touch-none cursor-grab active:cursor-grabbing ${
                phase === 'tearing' ? 'pack-tearing' : ''
              }`}
              style={{
                height: 'clamp(210px, calc(100dvh - var(--hb-content-top, 40px) - var(--hb-safe-bottom, 0px) - 384px), 392px)',
                aspectRatio: '266 / 382',
                transform:
                  phase === 'tearing'
                    ? `scale(${1 + tearProgress * 0.05}) rotateZ(${-tearProgress * 2.5}deg)`
                    : undefined,
              }}
            >
              {/* Tearable Crimped Top Foil Strip that curls away as --tear increases */}
              <div
                className="pack-crimp-top absolute top-0 left-0 right-0 h-8 sm:h-9 rounded-t-xl z-30 border-b border-dashed border-white/40 origin-right overflow-hidden flex items-center justify-between px-3"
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
                  {phase === 'tearing' && pendingAction?.kind === 'tray-batch'
                    ? (lang === 'zh'
                        ? `${pendingAction.packCount} 包 · ${pendingAction.cardCount} 张`
                        : `${pendingAction.packCount}× · ${pendingAction.cardCount}`)
                    : phase === 'tearing' && pendingAction?.kind === 'standard' && pendingAction.count === 10
                      ? (lang === 'zh' ? '10 张' : '10 ×')
                      : `${activeCardCount} ${lang === 'zh' ? '张' : '×'}`}
                </span>
              </div>

              {/* Inner glowing tear slit visible underneath top strip */}
              <div
                className="absolute top-6 sm:top-7 left-1 right-1 h-4 z-10 rounded-full blur-[4px] transition-opacity"
                style={{
                  opacity: Math.min(1, tearProgress * 1.8),
                  background: `linear-gradient(90deg, ${activePack.foilTint}, #ffffff, ${activePack.foilTint})`,
                }}
              />

              {/* Main Foil Pack Body */}
              <div
                className="absolute top-7 sm:top-8 bottom-0 left-0 right-0 rounded-b-2xl overflow-hidden border border-white/25 shadow-[0_24px_60px_rgba(0,0,0,0.75)] flex flex-col items-center justify-between pt-3 pb-4 sm:pt-5 sm:pb-6 px-2.5 sm:px-4"
                style={{
                  background: `linear-gradient(155deg, ${activePack.accentGradient[0]} 0%, ${activePack.accentGradient[1]} 52%, ${activePack.accentGradient[2]} 100%)`,
                }}
              >
                {/* Foil metallic sheen */}
                <div className="pack-foil-sheen absolute inset-0 pointer-events-none z-20" />

                {/* Subtle observatory reticle ring behind emblem */}
                <div className="pointer-events-none absolute top-[44%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-[66%] aspect-square rounded-full border border-white/15 border-dashed" />

                {/* Top subtitle pill */}
                <div className="relative z-10 font-mono-sci text-[9px] sm:text-[10px] tracking-wider sm:tracking-widest uppercase px-2 sm:px-2.5 py-0.5 rounded-full bg-black/35 border border-white/20 text-white/90 max-w-full truncate">
                  {pickText(activePack.subtitle, lang)}
                </div>

                {/* Procedural Celestial Sphere Preview Emblem */}
                <div className="relative z-10 w-[54%] aspect-square rounded-full p-1 bg-gradient-to-br from-white/35 via-white/10 to-transparent shadow-[0_0_40px_rgba(255,255,255,0.22)]">
                  <PackCover
                    packId={selectedPackId}
                    size={220}
                    className="w-full h-full rounded-full"
                    alt={pickText(activePack.name, lang)}
                  />
                </div>

                {/* Pack Name & Rarity Indicators */}
                <div className="relative z-10 text-center space-y-1 sm:space-y-2 w-full">
                  <div className="text-base sm:text-2xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)] leading-tight truncate">
                    {pickText(activePack.name, lang)}
                  </div>
                  <div className="flex items-center justify-center gap-1 sm:gap-1.5">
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
                <div className="pack-crimp-bottom absolute bottom-0 left-0 right-0 h-4 sm:h-5 border-t border-white/20 opacity-85" />
              </div>
            </div>

            {/* Grounded Floating Pack Shadow */}
            <div
              className="mt-1.5 sm:mt-4 w-32 sm:w-44 h-2.5 sm:h-4 rounded-full bg-black/70 blur-md"
              style={{ animation: 'shadowPulse 5.2s ease-in-out infinite' }}
            />
          </div>

          <div className="w-full flex flex-col items-center">
            {stockPanel}

            {/* Primary Pull Action Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-3 mt-2 sm:mt-3 w-full max-w-md sm:max-w-none">
              <button
                type="button"
                disabled={phase !== 'idle' || !canPull(activeCardCount)}
                onClick={() => triggerAutoTear(buildSingleAction())}
                className="disabled:opacity-40 disabled:cursor-not-allowed dock-pill px-3.5 sm:px-6 py-2.5 sm:py-3 rounded-full text-xs sm:text-sm font-bold text-amber-100 hover:text-white hover:scale-[1.03] active:scale-95 transition-all flex items-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300 shrink-0" />
                {activeTrayItem
                  ? canBatchOpenTray
                    ? (lang === 'zh' ? '单开 1 包' : 'Open ×1')
                    : (lang === 'zh' ? `开启卡槽包 ×1（${activeCardCount} 张）` : `Open Pack ×1 (${activeCardCount})`)
                  : pickText(UI_STRINGS.singlePull, lang)}
              </button>

              {activeTrayItem && canBatchOpenTray && activeTrayBatchPlan && (
                <button
                  type="button"
                  disabled={phase !== 'idle'}
                  onClick={() => triggerAutoTear(buildTrayBatchAction())}
                  title={
                    lang === 'zh'
                      ? `一次开启 ${activeTrayBatchPlan.packCount} 包（共 ${activeTrayBatchPlan.cardCount} 张，每包卡数不变，当前余 ${activeTrayItem.quantity} 包）`
                      : `Open ${activeTrayBatchPlan.packCount} packs at once (${activeTrayBatchPlan.cardCount} cards total, ${activeTrayItem.quantity} packs in stack)`
                  }
                  className="disabled:opacity-40 disabled:cursor-not-allowed px-3.5 sm:px-6 py-2.5 sm:py-3 rounded-full text-xs sm:text-sm font-bold bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-slate-950 shadow-[0_10px_28px_rgba(251,191,36,0.35)] hover:brightness-110 hover:scale-[1.03] active:scale-95 transition-all flex items-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  {activeTrayBatchPlan.packCount === 10 && activeTrayBatchPlan.cardCount === 10
                    ? (lang === 'zh' ? '十连开包 · 10 张' : 'Open ×10 · 10')
                    : activeTrayBatchPlan.opensAll
                      ? (lang === 'zh'
                          ? `全开 ${activeTrayBatchPlan.packCount} 包 · ${activeTrayBatchPlan.cardCount} 张`
                          : `Open All ${activeTrayBatchPlan.packCount} · ${activeTrayBatchPlan.cardCount}`)
                      : (lang === 'zh'
                          ? `连开 ${activeTrayBatchPlan.packCount} 包 · ${activeTrayBatchPlan.cardCount} 张`
                          : `Open ×${activeTrayBatchPlan.packCount} · ${activeTrayBatchPlan.cardCount}`)}
                </button>
              )}

              {!activeTrayItem && activePack.allowTenPull && (
                <button
                  type="button"
                  disabled={!canPull(10) || phase === 'tearing'}
                  onClick={() => triggerAutoTear({ kind: 'standard', count: 10 })}
                  className="disabled:opacity-40 disabled:cursor-not-allowed px-3.5 sm:px-6 py-2.5 sm:py-3 rounded-full text-xs sm:text-sm font-bold bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-slate-950 shadow-[0_10px_28px_rgba(251,191,36,0.35)] hover:brightness-110 hover:scale-[1.03] active:scale-95 transition-all flex items-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  {pickText(UI_STRINGS.tenPull, lang)}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  audioSynth.playHoverTick();
                  setShowNamingModal(true);
                }}
                className="px-3 sm:px-4 py-2.5 sm:py-3 rounded-full text-xs sm:text-sm font-semibold bg-fuchsia-500/15 hover:bg-fuchsia-500/25 border border-fuchsia-400/40 text-fuchsia-200 transition-all flex items-center gap-1 sm:gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Wand2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                {pickText(UI_STRINGS.namingPackBtn, lang)}
              </button>
            </div>
          </div>

          {/* Specialty Pack Tray (#tray — Supply Chest & Sector Market packs!) */}
          {tray.length > 0 && (
            <div className="w-full max-w-2xl">
              <div className="flex items-center justify-between gap-2 px-1 mb-1.5 sm:mb-2">
                <span className="text-[11px] uppercase tracking-wider text-amber-200/90 font-semibold flex items-center gap-1.5 min-w-0 truncate">
                  <Gift className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{formatTraySummary(tray, lang)}</span>
                </span>
                {activeTrayItem && (
                  <button
                    type="button"
                    onClick={() => {
                      audioSynth.playHoverTick();
                      selectPack('deep_basic', null);
                    }}
                    className="shrink-0 px-3 py-1.5 rounded-full text-xs font-bold bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/55 text-sky-100 shadow-[0_0_16px_rgba(56,189,248,0.22)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap active:scale-95 transition-all"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                    {lang === 'zh' ? '切换回常驻卡包' : 'Switch to Standard Packs'}
                  </button>
                )}
              </div>
              <div className="flex gap-2 sm:gap-2.5 overflow-x-auto pb-1.5 px-1">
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
                      className={`mini-pack-sway shrink-0 rounded-xl px-2.5 py-2 sm:p-2.5 w-32 sm:w-36 text-left border transition-all cursor-pointer ${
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
                        {(() => {
                          const minCards = item.cardQueue ? Math.min(...item.cardQueue) : item.cardCount;
                          const maxCards = item.cardQueue ? Math.max(...item.cardQueue) : item.cardCount;
                          if (minCards !== maxCards) {
                            return lang === 'zh' ? `每包 ${minCards}–${maxCards} 张` : `${minCards}–${maxCards} cards / pack`;
                          }
                          return lang === 'zh'
                            ? `每包 ${item.cardCount} 张`
                            : `${item.cardCount} ${item.cardCount === 1 ? 'card' : 'cards'} per pack`;
                        })()}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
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
        <div className="w-full flex flex-col items-center">
          {/* Progress Pill + Grid Switcher */}
          <div className="flex items-center gap-3 mb-2">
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
          <div className="mt-3 flex items-center gap-3">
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
        <div
          className="w-full flex flex-col overflow-hidden"
          style={{ height: 'calc(100dvh - var(--hb-content-top, 40px) - var(--hb-safe-bottom, 0px) - 72px)' }}
        >
          {/* Pinned Top Control Bar (never scrolls; only the planet grid below scrolls) */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-1 pb-2.5 border-b border-white/10">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="text-xs sm:text-sm font-bold text-white whitespace-nowrap">
                {lastOpenedMeta?.kind === 'tray' && lastOpenedMeta.packCount > 1
                  ? (lang === 'zh'
                      ? `巡天结果 (${lastOpenedMeta.packCount} 包 · ${outcomes.length} 张)`
                      : `Results (${lastOpenedMeta.packCount} packs · ${outcomes.length})`)
                  : `${lang === 'zh' ? '巡天结果' : 'Results'} (${outcomes.length})`}
              </span>
              <span
                className="font-mono-sci text-[11px] sm:text-xs font-bold px-2 py-0.5 rounded-full bg-black/50 border whitespace-nowrap"
                style={{
                  color: RARITY_COLORS[highestGridRarity].hex,
                  borderColor: `${RARITY_COLORS[highestGridRarity].hex}66`,
                }}
              >
                MAX {highestGridRarity}
              </span>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2">
              {!activeTrayItem && lastOpenedMeta?.kind !== 'tray' && (
                <button
                  type="button"
                  disabled={!canPull(10)}
                  onClick={() => triggerAutoTear({ kind: 'standard', count: 10 })}
                  className="disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold px-3 sm:px-4 py-1.5 rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 hover:brightness-110 shadow-[0_6px_18px_rgba(251,191,36,0.28)] cursor-pointer flex items-center gap-1 whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  {lang === 'zh' ? '再来十连巡天' : 'Survey ×10 Again'}
                </button>
              )}
              {activeTrayItem && canBatchOpenTray && activeTrayBatchPlan && (
                <button
                  type="button"
                  onClick={() => triggerAutoTear(buildTrayBatchAction())}
                  className="text-xs font-bold px-3 sm:px-4 py-1.5 rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 hover:brightness-110 shadow-[0_6px_18px_rgba(251,191,36,0.28)] cursor-pointer flex items-center gap-1 whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  {activeTrayBatchPlan.opensAll
                    ? (lang === 'zh'
                        ? `开完余下 ${activeTrayBatchPlan.packCount} 包 · ${activeTrayBatchPlan.cardCount} 张`
                        : `Open Rest ${activeTrayBatchPlan.packCount} · ${activeTrayBatchPlan.cardCount}`)
                    : (lang === 'zh'
                        ? `继续连开 ${activeTrayBatchPlan.packCount} 包 · ${activeTrayBatchPlan.cardCount} 张`
                        : `Open Next ${activeTrayBatchPlan.packCount} · ${activeTrayBatchPlan.cardCount}`)}
                </button>
              )}
              {activeTrayItem && !canBatchOpenTray && (
                <button
                  type="button"
                  onClick={() => triggerAutoTear(buildSingleAction())}
                  className="text-xs font-bold px-3 sm:px-4 py-1.5 rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 hover:brightness-110 shadow-[0_6px_18px_rgba(251,191,36,0.28)] cursor-pointer flex items-center gap-1 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  {lang === 'zh' ? `开最后 1 包 · ${activeCardCount} 张` : `Open Last ×1 · ${activeCardCount}`}
                </button>
              )}
              {!activeTrayItem && lastOpenedMeta?.kind === 'tray' && (
                <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 whitespace-nowrap">
                  {lang === 'zh' ? '该叠卡包已开完' : 'Stack Complete'}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setStackIndex(0);
                  setPhase('stack');
                }}
                className="text-xs px-2.5 sm:px-3 py-1.5 rounded-full bg-slate-800/80 border border-white/12 text-slate-200 hover:text-white cursor-pointer whitespace-nowrap"
              >
                {lang === 'zh' ? '逐张翻阅' : 'Flip Stack'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPhase('idle');
                  setOutcomes([]);
                }}
                className="text-xs font-semibold px-3 py-1.5 rounded-full bg-slate-900/90 border border-amber-300/40 text-amber-200 hover:text-white cursor-pointer whitespace-nowrap"
              >
                {pickText(UI_STRINGS.backToStage, lang)}
              </button>
            </div>
          </div>

          {emptyStock && <div className="shrink-0 flex flex-col items-center pt-2">{stockPanel}</div>}

          {/* Independently Scrollable Planet Grid */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pt-2.5 pb-4 pr-0.5">
            <div className={`grid ${gridColumnsClass(outcomes.length)} gap-2 sm:gap-3`}>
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
                  style={{ animationDelay: `${Math.min(idx, 12) * 35}ms` }}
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
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-400/90 text-slate-950" title={pickText(item.body.catalogCandidate ? UI_STRINGS.candidateBadge : UI_STRINGS.realBadge, lang)}>
                            {item.body.catalogCandidate ? '☆' : '★'}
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
                          {displayScore(item.body.score)}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
