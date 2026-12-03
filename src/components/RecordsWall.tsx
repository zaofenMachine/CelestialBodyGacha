import React, { useMemo, useState } from 'react';
import { Award, Crown, Lock, Sparkles, Trophy } from 'lucide-react';
import type { RecordKey } from '../types/celestial';
import {
  CATEGORY_LABELS,
  RARITY_COLORS,
  RECORD_LABELS,
  formatDensity,
  formatMass,
  formatRadius,
  formatSpinPeriod,
  formatTemp,
  pickText,
} from '../i18n';
import { SUBTYPES } from '../data/taxonomy';
import { reconstructBodyCached, useGameStore } from '../store/gameStore';
import { CelestialThumb } from './CelestialThumb';
import { audioSynth } from '../render/audioSynth';

const RECORD_ORDER: RecordKey[] = [
  'maxMass',
  'minRadius',
  'maxTemp',
  'minTemp',
  'maxDensity',
  'fastestSpin',
  'highestEsi',
  'deepestOcean',
];

export const RecordsWall: React.FC = () => {
  const { language: lang, records, cards, reconstructBody, openCardDetail, getTrophyList } =
    useGameStore();
  const [subTab, setSubTab] = useState<'records' | 'subtypes' | 'trophies'>('records');

  const discoveredSubtypes = useMemo(() => {
    const map = new Map<string, (typeof cards)[number]>();
    for (const c of cards) {
      if (!map.has(c.subtype)) map.set(c.subtype, c);
    }
    return map;
  }, [cards]);

  const trophies = useMemo(() => getTrophyList(), [getTrophyList, cards, records]);
  const totalTrophyStars = useMemo(
    () => trophies.reduce((sum, t) => sum + t.completedTier, 0),
    [trophies],
  );
  const maxTrophyStars = useMemo(
    () => trophies.reduce((sum, t) => sum + t.tiers.length, 0),
    [trophies],
  );

  const formatRecordValue = (key: RecordKey, value: number): string => {
    switch (key) {
      case 'maxMass':
        return formatMass(value, value / 5.9722e24, value / 1.98847e30, lang);
      case 'minRadius':
        return formatRadius(value, lang);
      case 'maxTemp':
      case 'minTemp':
        return formatTemp(value);
      case 'maxDensity':
        return formatDensity(value);
      case 'fastestSpin':
        return formatSpinPeriod(value, lang);
      case 'highestEsi':
        return `ESI ${value.toFixed(3)}`;
      case 'deepestOcean':
        return `${value.toLocaleString(lang, { maximumFractionDigits: 2 })} km`;
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 pt-3 pb-28 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-white flex items-center gap-2">
            {lang === 'zh' ? '宇宙之最 · 亚型墙 · 奖杯' : 'Cosmic Records · 36 Subtypes · Trophies'}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {lang === 'zh'
              ? `亚型收集 ${discoveredSubtypes.size}/36 · 奖杯星级 ${totalTrophyStars}/${maxTrophyStars}`
              : `Subtypes ${discoveredSubtypes.size}/36 · Trophy Stars ${totalTrophyStars}/${maxTrophyStars}`}
          </p>
        </div>

        {/* Sub-tab switcher */}
        <div className="flex items-center gap-1 p-1 rounded-2xl glass-panel">
          {[
            { id: 'records', icon: Crown, zh: '吉尼斯极值', en: 'Guinness' },
            { id: 'subtypes', icon: Sparkles, zh: `36 亚型墙 (${discoveredSubtypes.size}/36)`, en: `36 Subtypes` },
            { id: 'trophies', icon: Trophy, zh: `天文奖杯 (${totalTrophyStars})`, en: `Trophies` },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  audioSynth.playHoverTick();
                  setSubTab(tab.id as typeof subTab);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                  active
                    ? 'bg-amber-400/20 text-amber-200 border border-amber-300/50'
                    : 'text-slate-400 hover:text-white border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {lang === 'zh' ? tab.zh : tab.en}
              </button>
            );
          })}
        </div>
      </div>

      {/* SUBTAB 1: 8 Personal Guinness Extremes */}
      {subTab === 'records' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {RECORD_ORDER.map((rk) => {
            const entry = records[rk];
            const meta = RECORD_LABELS[rk];
            const body = entry ? reconstructBodyCached(entry) : null;
            return (
              <div
                key={rk}
                onClick={() => {
                  if (body) {
                    audioSynth.playHoverTick();
                    openCardDetail(body, 'pack');
                  }
                }}
                className={`glass-panel rounded-2xl p-3.5 flex flex-col justify-between gap-3 transition-all ${
                  body ? 'hover:border-amber-300/45 hover:-translate-y-0.5 cursor-pointer' : 'opacity-65'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-amber-200">{pickText(meta.title, lang)}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{pickText(meta.desc, lang)}</div>
                  </div>
                  <Crown className={`w-4 h-4 shrink-0 ${body ? 'text-amber-300' : 'text-slate-600'}`} />
                </div>

                {entry && body ? (
                  <div className="flex items-center gap-3 pt-1 border-t border-white/8">
                    <CelestialThumb
                      cacheKey={body.uid}
                      visual={body.visual}
                      size={110}
                      className="w-12 h-12 rounded-xl shrink-0 border border-white/15"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-mono-sci text-sm font-extrabold text-white truncate">
                        {formatRecordValue(rk, entry.value)}
                      </div>
                      <div className="text-xs text-slate-300 truncate flex items-center gap-1.5 mt-0.5">
                        <span
                          className="font-mono-sci text-[10px] font-bold"
                          style={{ color: RARITY_COLORS[entry.rarity].hex }}
                        >
                          {entry.rarity}
                        </span>
                        <span className="truncate">{pickText(entry.bodyName, lang)}</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 pt-2 border-t border-white/8">
                    {lang === 'zh' ? '尚无观测纪录' : 'No record yet'}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* SUBTAB 2: 36 Subtype Discovery Wall */}
      {subTab === 'subtypes' && (
        <div className="space-y-4">
          <div className="glass-panel rounded-2xl p-3.5 flex items-center gap-4">
            <div className="flex-1">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-semibold text-white">
                  {lang === 'zh' ? '宇宙天体亚型图谱完成度' : '36-Subtype Discovery Progress'}
                </span>
                <span className="font-mono-sci text-amber-200 font-bold">
                  {discoveredSubtypes.size} / {SUBTYPES.length} (
                  {Math.round((discoveredSubtypes.size / SUBTYPES.length) * 100)}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 via-fuchsia-400 to-amber-300 transition-all duration-500"
                  style={{ width: `${(discoveredSubtypes.size / SUBTYPES.length) * 100}%` }}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {SUBTYPES.map((sub) => {
              const rec = discoveredSubtypes.get(sub.id);
              const body = rec ? reconstructBody(rec) : null;
              return (
                <button
                  key={sub.id}
                  type="button"
                  disabled={!body}
                  onClick={() => {
                    if (body) {
                      audioSynth.playHoverTick();
                      openCardDetail(body, rec?.source ?? 'pack');
                    }
                  }}
                  className={`rounded-2xl p-2.5 text-left border transition-all flex flex-col gap-2 ${
                    body
                      ? 'glass-panel border-amber-300/35 hover:-translate-y-0.5 hover:border-amber-300/70 cursor-pointer'
                      : 'bg-slate-950/65 border-white/6 opacity-60 cursor-default'
                  }`}
                >
                  <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-slate-900/90 flex items-center justify-center">
                    {body ? (
                      <CelestialThumb
                        cacheKey={body.uid}
                        visual={body.visual}
                        size={140}
                        className="w-full h-full"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-slate-800/90 border border-dashed border-slate-600 flex items-center justify-center">
                        <Lock className="w-4 h-4 text-slate-600" />
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white truncate">
                      {pickText(sub.name, lang)}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {pickText(CATEGORY_LABELS[sub.category], lang)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* SUBTAB 3: 19 Multi-Tier Trophies (100bcards ••••• pip style!) */}
      {subTab === 'trophies' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {trophies.map((t) => {
            const nextTarget = t.tiers[t.completedTier] ?? t.tiers[t.tiers.length - 1];
            const maxed = t.completedTier >= t.tiers.length;
            const pct = Math.min(100, Math.round((t.currentValue / Math.max(1, nextTarget)) * 100));
            return (
              <div
                key={t.id}
                className={`glass-panel rounded-2xl p-3.5 space-y-2.5 border ${
                  maxed
                    ? 'border-amber-300/55 bg-amber-500/8'
                    : t.completedTier > 0
                      ? 'border-sky-400/30'
                      : 'border-white/10'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center border ${
                        maxed
                          ? 'bg-amber-400/20 border-amber-300/60 text-amber-300'
                          : t.completedTier > 0
                            ? 'bg-sky-400/15 border-sky-400/40 text-sky-300'
                            : 'bg-slate-900 border-white/10 text-slate-500'
                      }`}
                    >
                      <Award className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white">{pickText(t.name, lang)}</div>
                      <div className="text-[10px] text-slate-400">{pickText(t.description, lang)}</div>
                    </div>
                  </div>
                  <span className="font-mono-sci text-[10px] text-amber-200 shrink-0">
                    +{t.xpPerTier} EXP
                  </span>
                </div>

                {/* Multi-tier pips ••••• */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {t.tiers.map((threshold, idx) => {
                      const done = idx < t.completedTier;
                      return (
                        <span
                          key={threshold}
                          title={`${threshold}`}
                          className={`w-2.5 h-2.5 rounded-full transition-all ${
                            done
                              ? 'bg-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.75)]'
                              : 'bg-slate-700'
                          }`}
                        />
                      );
                    })}
                  </div>
                  <span className="font-mono-sci text-[11px] text-slate-300">
                    {t.currentValue} / {nextTarget}
                  </span>
                </div>

                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      background: maxed
                        ? 'linear-gradient(90deg, #fbbf24, #fde047)'
                        : 'linear-gradient(90deg, #38bdf8, #a855f7)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
