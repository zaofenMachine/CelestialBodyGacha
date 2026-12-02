import React, { useEffect, useState } from 'react';
import { Check, Clock, Sparkles, Store } from 'lucide-react';
import { getCurrentMarketSlot } from '../core/gacha';
import { generateBodyFromIdentity } from '../core/generator';
import { UI_STRINGS, pickText } from '../i18n';
import { useGameStore } from '../store/gameStore';
import { CelestialThumb } from './CelestialThumb';
import { emitFxBurst } from './StarfieldCanvas';
import { audioSynth } from '../render/audioSynth';
import type { PackId } from '../types/celestial';

const MARKET_PREVIEW_REAL: Partial<Record<PackId, number>> = {
  market_orion: 19,
  market_exoplanet: 23,
  market_remnant: 22,
  market_local_group: 4,
  market_comet_swarm: 39,
  market_ancient_giants: 7,
};

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const MarketView: React.FC = () => {
  const {
    language: lang,
    claimedMarketClaims,
    claimMarketPack,
    setActiveTab,
    selectPack,
    tray,
  } = useGameStore();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const slot = getCurrentMarketSlot(nowMs);
  const claimedIds = claimedMarketClaims[slot.slotKey] ?? [];

  const handleClaim = (e: React.MouseEvent<HTMLButtonElement>, packId: PackId, count: number) => {
    const ok = claimMarketPack(packId, count, slot.slotKey);
    if (ok) {
      const rect = e.currentTarget.getBoundingClientRect();
      audioSynth.playChestOpen();
      emitFxBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, 'SR', 26);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-3 sm:px-6 pt-3 pb-28 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-white flex items-center gap-2">
            <Store className="w-6 h-6 text-amber-300" />
            {pickText(UI_STRINGS.nav.market, lang)}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {pickText(UI_STRINGS.marketSubtitle, lang)}
          </p>
        </div>

        {/* 15-Minute Countdown Timer Pill */}
        <div className="glass-panel rounded-2xl px-4 py-2 flex items-center gap-2.5 border border-amber-300/30">
          <Clock className="w-4 h-4 text-amber-300" />
          <div className="text-xs">
            <span className="text-slate-400 mr-2">
              {lang === 'zh' ? '下次星域刷新' : 'Next Sector Refresh'}
            </span>
            <span className="font-mono-sci font-bold text-amber-200 text-sm">
              {formatCountdown(slot.msUntilRefresh)}
            </span>
          </div>
        </div>
      </div>

      {/* 6 Rotating Specialty Sector Packs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {slot.packs.map((pack, idx) => {
          const isClaimed = claimedIds.includes(pack.id);
          const realId = MARKET_PREVIEW_REAL[pack.id] ?? 1;
          const preview = generateBodyFromIdentity({
            isReal: true,
            realCatalogId: realId,
            seedHi: 0,
            seedLo: realId,
            timeSliceIndex: 4,
          });

          return (
            <div
              key={pack.id}
              className="glass-panel rounded-2xl p-4 flex flex-col justify-between gap-4 border border-white/12 hover:border-amber-300/35 transition-all"
            >
              <div className="flex items-center gap-4">
                {/* Swaying Mini-Pack Artwork */}
                <div
                  style={{
                    '--ph': `${idx * 0.5}s`,
                    background: `linear-gradient(155deg, ${pack.accentGradient[0]} 0%, ${pack.accentGradient[1]} 55%, ${pack.accentGradient[2]} 100%)`,
                  } as React.CSSProperties}
                  className="mini-pack-sway relative w-20 h-28 rounded-xl shrink-0 border border-white/25 shadow-[0_12px_28px_rgba(0,0,0,0.6)] flex flex-col items-center justify-center p-2 overflow-hidden"
                >
                  <div className="pack-crimp-top absolute top-0 left-0 right-0 h-2.5 opacity-80" />
                  <CelestialThumb
                    cacheKey={`mkt-emblem-${pack.id}`}
                    visual={preview.visual}
                    size={120}
                    className="w-12 h-12 rounded-full border border-white/30"
                  />
                  <span className="font-mono-sci text-[10px] font-bold text-white bg-black/50 px-1.5 rounded-full mt-1.5">
                    ×{pack.cardCount}
                  </span>
                  <div className="pack-crimp-bottom absolute bottom-0 left-0 right-0 h-2 opacity-80" />
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-[10px] font-mono-sci uppercase tracking-wider text-amber-200/90">
                    {pickText(pack.subtitle, lang)}
                  </div>
                  <div className="text-base font-bold text-white leading-tight">
                    {pickText(pack.name, lang)}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {pickText(pack.description, lang)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isClaimed}
                onClick={(e) => handleClaim(e, pack.id, pack.cardCount)}
                className={`w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  isClaimed
                    ? 'bg-slate-800/70 text-slate-500 border border-white/6 cursor-default'
                    : 'bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 hover:brightness-110 active:scale-98 cursor-pointer shadow-[0_6px_20px_rgba(251,191,36,0.25)]'
                }`}
              >
                {isClaimed ? (
                  <>
                    <Check className="w-4 h-4" />
                    {pickText(UI_STRINGS.claimed, lang)}
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    {pickText(UI_STRINGS.claimFree, lang)} ×{pack.cardCount}
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Quick shortcut to open claimed tray packs */}
      {tray.length > 0 && (
        <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 border border-amber-300/30">
          <div className="text-xs text-slate-200">
            {lang === 'zh'
              ? `你的观测卡槽中当前有 ${tray.length} 个专属卡包待撕开`
              : `You have ${tray.length} specialty pack(s) waiting in your Stage Tray`}
          </div>
          <button
            type="button"
            onClick={() => {
              const latest = tray[tray.length - 1];
              selectPack(latest.packId, latest.instanceId);
              setActiveTab('stage');
            }}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-400/20 border border-amber-300/60 text-amber-200 hover:bg-amber-400/30 cursor-pointer"
          >
            {lang === 'zh' ? '立即前往观测台开启 →' : 'Open on Stage →'}
          </button>
        </div>
      )}
    </div>
  );
};
