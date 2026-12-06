import React, { useMemo, useState } from 'react';
import { Sparkles, Wand2, X } from 'lucide-react';
import { hashStringToSeed64 } from '../core/prng';
import { UI_STRINGS, pickText } from '../i18n';
import { useGameStore } from '../store/gameStore';
import { emitFxBurst } from './StarfieldCanvas';
import { audioSynth } from '../render/audioSynth';

export const NamingPackModal: React.FC = () => {
  const {
    language: lang,
    showNamingModal,
    setShowNamingModal,
    performNamingPack,
    openCardDetail,
  } = useGameStore();
  const [text, setText] = useState('');

  const previewHash = useMemo(() => {
    const t = text.trim();
    if (!t) return null;
    return hashStringToSeed64(t);
  }, [text]);

  if (!showNamingModal) return null;

  const handleSubmit = () => {
    const prompt = text.trim();
    if (!prompt) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const outcome = performNamingPack(prompt);
    audioSynth.playRarityReveal(outcome.body.rarity);
    emitFxBurst(window.innerWidth / 2, window.innerHeight / 2, outcome.body.rarity, 48);
    setShowNamingModal(false);
    setText('');
    openCardDetail(outcome.body, 'naming');
  };

  return (
    <div
      onClick={() => setShowNamingModal(false)}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-panel rounded-3xl w-full max-w-md p-6 border border-fuchsia-400/40 shadow-[0_24px_80px_rgba(168,85,247,0.3)] space-y-5 relative"
      >
        <button
          type="button"
          onClick={() => setShowNamingModal(false)}
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/8 hover:bg-white/15 flex items-center justify-center text-slate-300 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono-sci uppercase tracking-widest text-fuchsia-300 bg-fuchsia-500/15 border border-fuchsia-400/35 px-2.5 py-0.5 rounded-full">
            <Wand2 className="w-3.5 h-3.5" />
            {pickText(UI_STRINGS.namingPackBtn, lang)}
          </div>
          <h3 className="text-xl font-black text-white">
            {lang === 'zh' ? '哈希锁定你的宇宙专属天体' : 'Hash-Lock Your Personal Celestial Twin'}
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            {lang === 'zh'
              ? '输入任意姓名、生日或词组，引擎将通过确定性 64 位哈希从 10²⁴ 颗天体中锁定唯一一颗馈赠给你。相同文本在任何设备上都对应完全同一颗天体。'
              : 'Enter any name, birthday, or phrase. A deterministic 64-bit hash locks onto one unique world out of 10²⁴—identical on every device.'}
          </p>
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <input
              type="text"
              maxLength={48}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={lang === 'zh' ? '例如：林星河 / 1999-07-20 / Pale Blue Dot' : 'e.g. Carl Sagan / 1999-07-20 / Pale Blue Dot'}
              autoFocus
              className="w-full rounded-2xl bg-slate-950/90 border border-white/15 focus:border-fuchsia-400/70 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none"
            />

            {/* Live deterministic 64-bit cosmic coordinate readout */}
            <div className="rounded-xl bg-slate-950/70 border border-white/8 px-3 py-2 flex items-center justify-between text-[11px]">
              <span className="text-slate-400">
                {lang === 'zh' ? '宇宙槽位哈希坐标' : 'Cosmic 64-bit Slot'}
              </span>
              <span className="font-mono-sci text-fuchsia-200">
                {previewHash ? `0x${previewHash.idHex}` : '0x----------------'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={!text.trim()}
            className="w-full py-3 rounded-2xl text-sm font-bold bg-gradient-to-r from-fuchsia-500 via-purple-500 to-sky-400 text-white shadow-[0_10px_30px_rgba(192,132,252,0.35)] hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {lang === 'zh' ? '立即定向观测并收入图鉴' : 'Lock Coordinate & Observe'}
          </button>
        </div>
      </div>
    </div>
  );
};
