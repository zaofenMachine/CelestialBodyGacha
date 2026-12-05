import React, { useEffect } from 'react';
import { ArrowRight, Sparkles, TrendingUp, X } from 'lucide-react';
import { RARITY_ORDER } from '../types/celestial';
import { getLevelProbabilities, PACK_CATALOG, PITY_LIMITS } from '../core/gacha';
import { RARITY_COLORS, UI_STRINGS, pickText } from '../i18n';
import { useGameStore } from '../store/gameStore';
import { audioSynth } from '../render/audioSynth';

export const LevelOddsModal: React.FC = () => {
  const {
    language: lang,
    level,
    pity,
    selectedPackId,
    showOddsModal,
    setShowOddsModal,
    levelUpModal,
    dismissLevelUpModal,
  } = useGameStore();

  const isLevelUp = Boolean(levelUpModal);
  const open = showOddsModal || isLevelUp;

  useEffect(() => {
    if (levelUpModal) {
      audioSynth.playLevelUp();
    }
  }, [levelUpModal]);

  if (!open) return null;

  const packId = isLevelUp ? 'deep_basic' : selectedPackId;
  const fromLv = levelUpModal ? levelUpModal.fromLevel : level;
  const toLv = levelUpModal ? levelUpModal.toLevel : level + 1;

  const beforeProbs = getLevelProbabilities(fromLv, packId);
  const afterProbs = getLevelProbabilities(toLv, packId);

  const handleClose = () => {
    if (levelUpModal) dismissLevelUpModal();
    if (showOddsModal) setShowOddsModal(false);
  };

  return (
    <div
      onClick={handleClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-panel relative overflow-hidden rounded-3xl w-full max-w-md p-6 border border-amber-300/45 shadow-[0_24px_80px_rgba(251,191,36,0.28)] space-y-5"
      >
        {/* Rotating radial sunburst rays behind Level-Up modal (100bcards tribute) */}
        {isLevelUp && (
          <div
            className="god-ray-spin pointer-events-none absolute top-1/2 left-1/2 w-[540px] h-[540px] opacity-20"
            style={{
              background:
                'repeating-conic-gradient(from 0deg, #fbbf24 0deg 10deg, transparent 10deg 26deg)',
            }}
          />
        )}

        <button
          type="button"
          onClick={handleClose}
          className="absolute top-4 right-4 z-10 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-200 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="relative z-10 text-center space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono-sci font-bold px-3 py-1 rounded-full bg-amber-400/20 text-amber-200 border border-amber-300/45">
            {isLevelUp ? <Sparkles className="w-3.5 h-3.5" /> : <TrendingUp className="w-3.5 h-3.5" />}
            {isLevelUp
              ? `Lv.${fromLv} → Lv.${toLv}`
              : `${pickText(PACK_CATALOG[packId].name, lang)} · Lv.${level}`}
          </div>
          <h3 className="text-xl font-black text-white">
            {isLevelUp
              ? pickText(UI_STRINGS.levelUpTitle, lang)
              : pickText(UI_STRINGS.oddsInfo, lang)}
          </h3>
          <p className="text-xs text-slate-300">
            {isLevelUp
              ? pickText(UI_STRINGS.levelUpSubtitle, lang)
              : lang === 'zh'
                ? `升级至 Lv.${toLv} 后的概率预览（Lv.1 → Lv.100 持续对数优化）`
                : `Previewing discovery rates at Lv.${level} → Lv.${toLv}`}
          </p>
        </div>

        {/* Before -> After Odds Delta Table */}
        <div className="relative z-10 space-y-2">
          {RARITY_ORDER.map((r) => {
            const p0 = beforeProbs[r] * 100;
            const p1 = afterProbs[r] * 100;
            const delta = p1 - p0;
            const color = RARITY_COLORS[r].hex;
            return (
              <div
                key={r}
                className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-slate-950/75 border border-white/8"
              >
                <span className="font-mono-sci text-xs font-extrabold w-10" style={{ color }}>
                  {r}
                </span>
                <div className="flex items-center gap-2 font-mono-sci text-xs">
                  <span className="text-slate-400">{p0.toFixed(4)}%</span>
                  <ArrowRight className="w-3 h-3 text-slate-500" />
                  <span className="text-white font-bold">{p1.toFixed(4)}%</span>
                </div>
                <span
                  className={`font-mono-sci text-[11px] font-semibold w-20 text-right ${
                    delta > 0.00005
                      ? 'text-emerald-300'
                      : delta < -0.00005
                        ? 'text-slate-400'
                        : 'text-slate-500'
                  }`}
                >
                  {delta > 0.00005
                    ? `+${delta.toFixed(4)}%`
                    : delta < -0.00005
                      ? `${delta.toFixed(4)}%`
                      : '—'}
                </span>
              </div>
            );
          })}
        </div>

        {/* Pity Tracker */}
        {!isLevelUp && (
          <div className="relative z-10 rounded-xl bg-slate-950/65 border border-white/8 p-3 text-[11px] text-slate-300 space-y-1">
            <div className="font-semibold text-slate-200 mb-1">
              {lang === 'zh' ? '当前观测保底进度' : 'Active Pity Counters'}
            </div>
            <div className="flex justify-between font-mono-sci">
              <span>SR+ {lang === 'zh' ? '保底' : 'Pity'}:</span>
              <span className="text-purple-300">
                {pity.sinceSR} / {PITY_LIMITS.sinceSR}
              </span>
            </div>
            <div className="flex justify-between font-mono-sci">
              <span>SSR+ {lang === 'zh' ? '保底' : 'Pity'}:</span>
              <span className="text-amber-300">
                {pity.sinceSSR} / {PITY_LIMITS.sinceSSR}
              </span>
            </div>
            <div className="flex justify-between font-mono-sci">
              <span>UR {lang === 'zh' ? '保底' : 'Pity'}:</span>
              <span className="text-pink-300">
                {pity.sinceUR} / {PITY_LIMITS.sinceUR}
              </span>
            </div>
          </div>
        )}

        {isLevelUp && levelUpModal && levelUpModal.chestsAwarded > 0 && (
          <div className="relative z-10 rounded-xl bg-amber-400/15 border border-amber-300/45 p-3 text-center text-xs text-amber-100 font-semibold">
            {lang === 'zh'
              ? `获得 ${levelUpModal.chestsAwarded} 个观测补给箱！点击顶部礼盒图标可一键全部领取`
              : `Awarded ${levelUpModal.chestsAwarded} Supply Chest(s)! Click the top gift icon to claim all`}
          </div>
        )}

        <button
          type="button"
          onClick={handleClose}
          className="relative z-10 w-full py-2.5 rounded-2xl text-sm font-bold bg-amber-400 text-slate-950 hover:brightness-110 transition-all cursor-pointer"
        >
          {lang === 'zh' ? '继续深空观测' : 'Continue Survey'}
        </button>
      </div>
    </div>
  );
};
