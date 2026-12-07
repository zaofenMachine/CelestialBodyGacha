import { displayScore } from '../core/scoring';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Dna,
  Download,
  Heart,
  KeyRound,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import type { CelestialCategory, CompactCardRecord, Language, Rarity } from '../types/celestial';
import { RARITY_ORDER } from '../types/celestial';
import { CATEGORY_LABELS, RARITY_COLORS, UI_STRINGS, pickText } from '../i18n';
import { SUBTYPE_MAP } from '../data/taxonomy';
import { LIFE_COMPLEXITY_LABELS, SOLVENT_LABELS } from '../data/biosphere';
import { REAL_CATALOG } from '../data/realCatalog';
import { FICTIONAL_CATALOG } from '../data/fictionalCatalog';
import { useGameStore } from '../store/gameStore';
import { GRID_THUMB_SIZE } from '../render/thumbnails';
import { CelestialThumb } from './CelestialThumb';
import { audioSynth } from '../render/audioSynth';
import { APP_VERSION, telemetry, type IdleEditionInterest } from '../telemetry';
import { copyTextReliable } from '@game-platform';

const CATEGORIES: CelestialCategory[] = [
  'small_body',
  'terrestrial',
  'gas_giant',
  'star',
  'compact',
  'black_hole',
];

export const Collection: React.FC = () => {
  const {
    language: lang,
    visitorId,
    firstSeenAt,
    acquisitionSource,
    telemetryEnabled,
    idleEditionInterest,
    cards,
    reconstructBody,
    importShareCode,
    exportSaveJson,
    importSaveJson,
    resetSave,
    setTelemetryEnabled,
    setIdleEditionInterest,
    openCardDetail,
    pushToast,
  } = useGameStore();

  const [rarityFilter, setRarityFilter] = useState<Rarity | 'ALL'>('ALL');
  const [catFilter, setCatFilter] = useState<CelestialCategory | 'ALL'>('ALL');
  const [onlyFav, setOnlyFav] = useState(false);
  const [archive, setArchive] = useState<'all' | 'real' | 'fictional'>('all');
  const [onlyLife, setOnlyLife] = useState(false);
  const [sortBy, setSortBy] = useState<'newest' | 'score' | 'rarity'>('newest');
  const [search, setSearch] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(120);
  useEffect(() => setVisibleLimit(120), [search, rarityFilter, catFilter, onlyFav, archive, onlyLife, sortBy]);
  const [shareInput, setShareInput] = useState('');
  const [shareFeedback, setShareFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showDataPanel, setShowDataPanel] = useState(false);
  const [copiedUuid, setCopiedUuid] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const archiveCounts = useMemo(() => {
    const real = new Set<number>(), fictional = new Set<number>();
    for (const c of cards) {
      if (c.isReal && c.realCatalogId !== undefined) real.add(c.realCatalogId);
      if (c.isFictional && c.fictionalCatalogId !== undefined) fictional.add(c.fictionalCatalogId);
    }
    return { real: real.size, fictional: fictional.size };
  }, [cards]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = cards.filter((c) => {
      if (rarityFilter !== 'ALL' && c.rarity !== rarityFilter) return false;
      if (catFilter !== 'ALL' && c.category !== catFilter) return false;
      if (onlyFav && !c.favorite) return false;
      if (archive === 'real' && !c.isReal || archive === 'fictional' && !c.isFictional) return false;
      if (onlyLife && (c.lifeComplexity ? c.lifeComplexity === 'none' : !reconstructBody(c).biosphere.hasLife)) return false;
      if (q) {
        const body = reconstructBody(c);
        const solv = SOLVENT_LABELS[body.biosphere.solvent];
        const hay = `${body.name.zh} ${body.name.en} ${body.designation} ${
          SUBTYPE_MAP[c.subtype].name.zh
        } ${SUBTYPE_MAP[c.subtype].name.en} ${body.biosphere.archetypeName.zh} ${
          body.biosphere.archetypeName.en
        } ${body.oceanDetail.summary.zh} ${body.oceanDetail.summary.en} ${solv.name.zh} ${solv.name.en} ${
          body.visual.dysonSwarmIntensity > 0.05 ? '戴森云 dyson' : ''
        } ${body.visual.supercriticalSheen > 0.05 ? '超临界 supercritical' : ''} L${
          body.biosphere.complexityLevel
        } ${body.fictionalWork?.zh ?? ''} ${body.fictionalWork?.en ?? ''} ${body.isFictional ? '虚构 fictional' : ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'score') return b.score - a.score;
      if (sortBy === 'rarity') {
        const diff = RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity);
        return diff !== 0 ? diff : b.score - a.score;
      }
      return b.obtainedAt - a.obtainedAt;
    });
  }, [cards, rarityFilter, catFilter, onlyFav, archive, onlyLife, sortBy, search, reconstructBody]);

  const handleImportCode = () => {
    const cleaned = shareInput.replace(/[\u200B-\u200D\uFEFF\s]+/g, '').replace(/[–—−]/g, '-');
    if (!cleaned) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const res = importShareCode(cleaned);
    if (res.ok) {
      audioSynth.playRarityReveal(res.body.rarity);
      setShareFeedback({
        ok: true,
        msg:
          lang === 'zh'
            ? `校验通过！已导入「${res.body.name.zh}」(${res.body.rarity})`
            : `Verified! Imported "${res.body.name.en}" (${res.body.rarity})`,
      });
      setShareInput('');
      openCardDetail(res.body, 'shared');
    } else {
      setShareFeedback({
        ok: false,
        msg:
          res.error === 'checksum'
            ? lang === 'zh'
              ? '校验和错误：分享码可能被篡改或输入有误'
              : 'Checksum failed: share code appears corrupted or tampered'
            : lang === 'zh'
              ? '分享码格式无效，请输入 25 位 Crockford Base32 观测码'
              : 'Invalid share code format (expected 25-char Crockford Base32)',
      });
    }
  };

  const handleExportSave = () => {
    const json = exportSaveJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `one-in-10e24-save-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadTelemetry = (format: 'json' | 'csv') => {
    const content = format === 'json' ? telemetry.exportLocalJson() : telemetry.exportLocalCsv();
    const mime = format === 'json' ? 'application/json' : 'text/csv;charset=utf-8';
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `one-in-10e24-telemetry-${new Date().toISOString().slice(0, 10)}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyUuid = async () => {
    const ok = await copyTextReliable(visitorId);
    if (ok) {
      setCopiedUuid(true);
      window.setTimeout(() => setCopiedUuid(false), 1600);
    }
  };

  const formatDurationShort = (ms: number) => {
    const totalSec = Math.max(0, Math.round(ms / 1000));
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    if (min >= 60) {
      const hr = Math.floor(min / 60);
      return lang === 'zh' ? `${hr} 小时 ${min % 60} 分` : `${hr}h ${min % 60}m`;
    }
    if (min > 0) return lang === 'zh' ? `${min} 分 ${sec} 秒` : `${min}m ${sec}s`;
    return lang === 'zh' ? `${sec} 秒` : `${sec}s`;
  };

  const telemetrySummary = showDataPanel ? telemetry.getLocalSummary() : null;
  const telemetryMode = telemetry.getMode();

  const handleImportSaveFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = importSaveJson(String(reader.result ?? ''));
      pushToast({
        kind: 'info',
        rarity: ok ? 'SR' : 'N',
        text: ok
          ? { zh: '存档导入成功！', en: 'Save file imported!' }
          : { zh: '存档文件格式无效', en: 'Invalid save JSON file' },
      });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 pt-3 pb-28 space-y-4">
      {/* Header & Summary Stats */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-white flex items-center gap-2">
            {pickText(UI_STRINGS.nav.collection, lang)}
            <span className="font-mono-sci text-xs font-semibold px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-200 border border-sky-400/30">
              {cards.length}
            </span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {lang === 'zh'
              ? `天文名录 ${archiveCounts.real} / ${REAL_CATALOG.length} · 虚构星界 ${archiveCounts.fictional} / ${FICTIONAL_CATALOG.length}`
              : `Catalog ${archiveCounts.real} / ${REAL_CATALOG.length} · Fictional ${archiveCounts.fictional} / ${FICTIONAL_CATALOG.length}`}
          </p>
        </div>

        {/* Save Export / Import / Player Data / Reset */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-expanded={showDataPanel}
            aria-label={lang === 'zh' ? '档案与数据' : 'Player Data'}
            onClick={() => {
              audioSynth.playHoverTick();
              setShowDataPanel((v) => !v);
            }}
            className={`text-xs px-3 py-1.5 rounded-xl border flex items-center gap-1.5 cursor-pointer transition-colors ${
              showDataPanel
                ? 'bg-sky-500/20 border-sky-400/50 text-sky-100'
                : 'bg-slate-900/80 border-white/12 text-slate-300 hover:text-white'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{lang === 'zh' ? '档案与数据' : 'Player Data'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportSave}
            className="text-xs px-3 py-1.5 rounded-xl bg-slate-900/80 border border-white/12 text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{pickText(UI_STRINGS.saveExport, lang)}</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="text-xs px-3 py-1.5 rounded-xl bg-slate-900/80 border border-white/12 text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{pickText(UI_STRINGS.saveImport, lang)}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportSaveFile}
            className="hidden"
          />
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="text-xs px-2.5 py-1.5 rounded-xl bg-slate-900/80 border border-white/10 text-slate-400 hover:text-rose-300 cursor-pointer"
              title={pickText(UI_STRINGS.saveReset, lang)}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                resetSave();
                setConfirmReset(false);
              }}
              className="text-xs px-3 py-1.5 rounded-xl bg-rose-500/25 border border-rose-400/50 text-rose-200 font-semibold cursor-pointer"
            >
              {lang === 'zh' ? '确认清空？' : 'Confirm Reset?'}
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Player Identity, Local Backup & Telemetry Panel */}
      {showDataPanel && telemetrySummary && (
        <section
          aria-label={lang === 'zh' ? '玩家档案与本地数据' : 'Player Identity & Local Data'}
          className="glass-panel rounded-2xl p-4 border border-sky-400/25 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-sky-200">
              <ShieldCheck className="w-4 h-4 text-emerald-300" />
              <span>{lang === 'zh' ? '本地存档双备份保护 · 匿名访客标识' : 'Local Dual-Backup Save · Anonymous Visitor ID'}</span>
            </div>
            <span className="font-mono-sci text-[10px] px-2 py-0.5 rounded-full bg-slate-900/80 border border-white/10 text-slate-300">
              v{APP_VERSION} ·{' '}
              {telemetryMode === 'remote'
                ? lang === 'zh' ? '远程批量模式' : 'Remote Batch'
                : telemetryMode === 'local'
                  ? lang === 'zh' ? '纯本地模式' : 'Local Only'
                  : lang === 'zh' ? '统计已关闭' : 'Telemetry Off'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-xl bg-slate-950/75 border border-white/8 p-2.5 space-y-1">
              <div className="text-[10px] text-slate-400">{lang === 'zh' ? '匿名访客 UUID' : 'Anonymous Visitor UUID'}</div>
              <div className="flex items-center justify-between gap-2">
                <code className="font-mono-sci text-[11px] text-amber-200 truncate" title={visitorId}>
                  {visitorId}
                </code>
                <button
                  type="button"
                  onClick={handleCopyUuid}
                  className="shrink-0 px-2 py-0.5 rounded-md bg-white/8 hover:bg-white/15 text-[10px] text-slate-200 flex items-center gap-1 cursor-pointer"
                >
                  {copiedUuid ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
                  {copiedUuid ? (lang === 'zh' ? '已复制' : 'Copied') : (lang === 'zh' ? '复制' : 'Copy')}
                </button>
              </div>
              <div className="text-[10px] text-slate-400">
                {lang === 'zh' ? '首次观测：' : 'First seen: '}
                {new Date(firstSeenAt).toISOString().slice(0, 10)} · {acquisitionSource}
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/75 border border-white/8 p-2.5 space-y-1">
              <div className="text-[10px] text-slate-400">{lang === 'zh' ? '本地观测时长与统计' : 'Local Session & Activity'}</div>
              <div className="font-mono-sci text-[11px] text-slate-200">
                {lang === 'zh' ? '活跃 ' : 'Active '}
                <span className="text-sky-200">{formatDurationShort(telemetrySummary.totalActiveForegroundMs)}</span>
                {' · '}
                {lang === 'zh' ? '后台 ' : 'Idle '}
                <span className="text-slate-300">{formatDurationShort(telemetrySummary.totalBackgroundIdleMs)}</span>
              </div>
              <div className="text-[10px] text-slate-400">
                {lang === 'zh'
                  ? `累计会话 ${telemetrySummary.totalSessions} 次 · 统计批次数 ${telemetrySummary.totalBatchesFlushed}`
                  : `${telemetrySummary.totalSessions} session(s) · ${telemetrySummary.totalBatchesFlushed} batch(es)`}
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/75 border border-white/8 p-2.5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-300">{lang === 'zh' ? '匿名统计记录' : 'Anonymous Telemetry'}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={telemetryEnabled}
                  onClick={() => setTelemetryEnabled(!telemetryEnabled)}
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer transition-colors ${
                    telemetryEnabled
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-slate-800 border-white/10 text-slate-400'
                  }`}
                >
                  {telemetryEnabled ? (lang === 'zh' ? '已开启' : 'On') : (lang === 'zh' ? '已关闭' : 'Off')}
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleDownloadTelemetry('json')}
                  className="flex-1 text-[10px] px-2 py-1 rounded-lg bg-slate-900 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
                >
                  {lang === 'zh' ? '导出统计 JSON' : 'Export JSON'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadTelemetry('csv')}
                  className="flex-1 text-[10px] px-2 py-1 rounded-lg bg-slate-900 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
                >
                  {lang === 'zh' ? '导出统计 CSV' : 'Export CSV'}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/8 text-xs">
            <span className="text-slate-300">
              {lang === 'zh'
                ? '未来如果推出《挂机探索正式版》，你有兴趣体验吗？'
                : 'Interested in a future Idle Deep-Space Exploration edition?'}
            </span>
            <div className="flex items-center gap-1.5">
              {(
                [
                  ['very_interested', '非常期待', 'Very interested'],
                  ['interested', '有兴趣', 'Interested'],
                  ['not_interested', '暂不需要', 'Not now'],
                ] as Array<[IdleEditionInterest, string, string]>
              ).map(([choice, zh, en]) => (
                <button
                  key={choice}
                  type="button"
                  aria-pressed={idleEditionInterest === choice}
                  onClick={() => {
                    audioSynth.playHoverTick();
                    setIdleEditionInterest(choice);
                    pushToast({
                      kind: 'info',
                      rarity: 'SR',
                      text: { zh: '已记录你的想法，感谢反馈！', en: 'Feedback saved locally, thank you!' },
                    });
                  }}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition-colors ${
                    idleEditionInterest === choice
                      ? 'bg-amber-400/20 border-amber-300/60 text-amber-100'
                      : 'bg-slate-900/75 border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {lang === 'zh' ? zh : en}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Share Code Import Bar (avoid <form> submit since Heybox sandbox omits allow-forms) */}
      <div
        className="glass-panel rounded-2xl p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
      >
        <div className="flex items-center gap-2 text-xs text-amber-200 font-semibold shrink-0">
          <KeyRound className="w-4 h-4 text-amber-300" />
          <span>{lang === 'zh' ? '导入观测分享码' : 'Import Share Code'}</span>
        </div>
        <input
          type="text"
          value={shareInput}
          onChange={(e) => {
            setShareInput(e.target.value);
            if (shareFeedback) setShareFeedback(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleImportCode();
            }
          }}
          placeholder={pickText(UI_STRINGS.importCodePlaceholder, lang)}
          className="flex-1 bg-slate-950/80 border border-white/12 rounded-xl px-3 py-2 text-xs font-mono-sci text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400/60"
        />
        <button
          type="button"
          onClick={handleImportCode}
          className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-400 text-slate-950 hover:brightness-110 transition-all cursor-pointer shrink-0"
        >
          {pickText(UI_STRINGS.importBtn, lang)}
        </button>
      </div>
      {shareFeedback && (
        <div
          className={`text-xs px-3.5 py-2 rounded-xl border ${
            shareFeedback.ok
              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
              : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
          }`}
        >
          {shareFeedback.msg}
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="glass-panel rounded-2xl p-3 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'zh' ? '搜索天体、编号、亚型或作品…' : 'Search name, designation, subtype or work…'}
              className="w-full bg-slate-950/75 border border-white/10 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400/50"
            />
          </div>

          {/* Toggle Pills */}
          <button
            type="button"
            onClick={() => setOnlyLife((v) => !v)}
            className={`text-xs px-3 py-1.5 rounded-xl border flex items-center gap-1 cursor-pointer ${
              onlyLife
                ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                : 'bg-slate-900/70 border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            <Dna className="w-3.5 h-3.5" />
            {lang === 'zh' ? '有生命' : 'Life'}
          </button>

          <button
            type="button"
            aria-pressed={archive === 'real'}
            onClick={() => setArchive(archive === 'real' ? 'all' : 'real')}
            className={`text-xs px-3 py-1.5 rounded-xl border flex items-center gap-1 cursor-pointer ${
              archive === 'real'
                ? 'bg-amber-400/20 border-amber-300/60 text-amber-200'
                : 'bg-slate-900/70 border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            <Star className="w-3.5 h-3.5" />
            {lang === 'zh' ? '天文名录' : 'Catalog'}
          </button>

          <button type="button" aria-pressed={archive === 'fictional'}
            onClick={() => setArchive(archive === 'fictional' ? 'all' : 'fictional')}
            className={`text-xs px-3 py-1.5 rounded-xl border flex items-center gap-1 cursor-pointer ${archive === 'fictional'
              ? 'bg-fuchsia-500/20 border-fuchsia-300/60 text-fuchsia-200'
              : 'bg-slate-900/70 border-white/10 text-slate-400 hover:text-white'}`}>
            <span aria-hidden="true">✦</span>{lang === 'zh' ? '虚构星界' : 'Fictional'}
          </button>

          <button
            type="button"
            onClick={() => setOnlyFav((v) => !v)}
            className={`text-xs px-3 py-1.5 rounded-xl border flex items-center gap-1 cursor-pointer ${
              onlyFav
                ? 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                : 'bg-slate-900/70 border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            <Heart className="w-3.5 h-3.5" />
            {pickText(UI_STRINGS.favorite, lang)}
          </button>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'score' | 'rarity')}
            className="bg-slate-900/90 border border-white/12 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none cursor-pointer"
          >
            <option value="newest">{lang === 'zh' ? '按观测时间' : 'Newest'}</option>
            <option value="score">{lang === 'zh' ? '按综合分' : 'Highest Score'}</option>
            <option value="rarity">{lang === 'zh' ? '按稀有度' : 'Rarity'}</option>
          </select>
        </div>

        {/* Rarity & Category Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRarityFilter('ALL')}
            className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border cursor-pointer ${
              rarityFilter === 'ALL'
                ? 'bg-white/15 border-white/40 text-white'
                : 'bg-slate-900/50 border-white/8 text-slate-400 hover:text-white'
            }`}
          >
            {lang === 'zh' ? '全部稀有度' : 'All Rarities'}
          </button>
          {RARITY_ORDER.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRarityFilter(rarityFilter === r ? 'ALL' : r)}
              className="font-mono-sci text-[11px] font-bold px-2.5 py-1 rounded-lg border cursor-pointer transition-all"
              style={{
                color: rarityFilter === r ? '#060913' : RARITY_COLORS[r].hex,
                backgroundColor: rarityFilter === r ? RARITY_COLORS[r].hex : 'rgba(15,23,42,0.55)',
                borderColor: rarityFilter === r ? RARITY_COLORS[r].hex : `${RARITY_COLORS[r].hex}44`,
              }}
            >
              {r}
            </button>
          ))}

          <span className="mx-1 text-slate-600">|</span>

          <button
            type="button"
            onClick={() => setCatFilter('ALL')}
            className={`text-[11px] px-2.5 py-1 rounded-lg border cursor-pointer ${
              catFilter === 'ALL'
                ? 'bg-sky-400/20 border-sky-400/45 text-sky-100'
                : 'bg-slate-900/50 border-white/8 text-slate-400 hover:text-white'
            }`}
          >
            {lang === 'zh' ? '全大类' : 'All Classes'}
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(catFilter === cat ? 'ALL' : cat)}
              className={`text-[11px] px-2.5 py-1 rounded-lg border cursor-pointer ${
                catFilter === cat
                  ? 'bg-sky-400/25 border-sky-300/55 text-white'
                  : 'bg-slate-900/50 border-white/8 text-slate-400 hover:text-white'
              }`}
            >
              {pickText(CATEGORY_LABELS[cat], lang)}
            </button>
          ))}
        </div>
      </div>

      {/* Card Grid */}
      {filtered.length === 0 ? (
        <div className="glass-panel rounded-2xl p-12 text-center space-y-2">
          <Sparkles className="w-8 h-8 text-slate-500 mx-auto" />
          <div className="text-sm font-semibold text-slate-300">
            {cards.length === 0
              ? lang === 'zh'
                ? '图鉴还是空的，快去观测台撕开你的第一包宇宙吧！'
                : 'Your binder is empty. Tear open your first cosmic pack!'
              : lang === 'zh'
                ? '没有符合当前筛选条件的天体'
                : 'No celestial bodies match current filters'}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {filtered.slice(0, visibleLimit).map(rec => (
            <CollectionTile key={rec.uid} rec={rec} lang={lang} />
          ))}
          {filtered.length > visibleLimit && (
            <button type="button" onClick={() => setVisibleLimit(n => n + 120)}
              className="col-span-full rounded-xl border border-white/15 py-3 text-sm text-amber-200">
              {lang === 'zh' ? '显示更多天体' : 'Show more bodies'} ({visibleLimit}/{filtered.length})
            </button>
          )}
        </div>
      )}
    </div>
  );
};

// Share one observer across the binder. Cards entering the margin get their body and artwork together.
let tileObserver: IntersectionObserver | undefined;
const updateVisibility = new WeakMap<Element, (near: boolean) => void>();

function CollectionTile({ rec, lang }: { rec: CompactCardRecord; lang: Language }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === 'undefined');
  const reconstructBody = useGameStore(s => s.reconstructBody);
  const openCardByCompact = useGameStore(s => s.openCardByCompact);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    tileObserver ??= new IntersectionObserver(entries => {
      for (const entry of entries) updateVisibility.get(entry.target)?.(entry.isIntersecting);
    }, { rootMargin: '240px 0px' });
    updateVisibility.set(el, setNear);
    tileObserver.observe(el);
    return () => { tileObserver?.unobserve(el); updateVisibility.delete(el); };
  }, []);
  const body = near ? reconstructBody(rec) : undefined;
  const rColor = RARITY_COLORS[rec.rarity].hex;
  return (
    <button
      ref={ref}
      aria-label={body ? pickText(body.name, lang) : rec.customName || pickText(SUBTYPE_MAP[rec.subtype].name, lang)}
      onFocus={() => setNear(true)}
      type="button"
      onClick={() => {
        audioSynth.playHoverTick();
        openCardByCompact(rec);
      }}
      className={`group rounded-2xl p-[2px] text-left transition-transform hover:-translate-y-1 cursor-pointer rarity-frame-${rec.rarity}`}
    >
      {body ? <div className="rounded-[14px] bg-[#0a0f1e] overflow-hidden h-full flex flex-col">
        <div className="relative aspect-square w-full overflow-hidden">
          <CelestialThumb
            cacheKey={body.uid}
            visual={body.visual}
            size={GRID_THUMB_SIZE}
            className="w-full h-full group-hover:scale-105 transition-transform duration-300"
            alt={pickText(body.name, lang)}
          />
          <span
            className="absolute top-1.5 left-1.5 font-mono-sci text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/70 border"
            style={{ color: rColor, borderColor: `${rColor}55` }}
          >
            {body.rarity}
          </span>
          <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
            {body.visual.dysonSwarmIntensity > 0.05 && (
              <span className="font-mono-sci text-[9px] font-bold px-1.5 py-0.5 rounded bg-cyan-400/90 text-slate-950">
                ☀
              </span>
            )}
            {body.biosphere.hasLife && (
              <span
                className="font-mono-sci text-[9px] font-bold px-1.5 py-0.5 rounded bg-black/75 border flex items-center gap-0.5"
                style={{
                  color: LIFE_COMPLEXITY_LABELS[body.biosphere.complexity].color,
                  borderColor: `${LIFE_COMPLEXITY_LABELS[body.biosphere.complexity].color}77`,
                }}
              >
                <Dna className="w-2.5 h-2.5" />
                L{body.biosphere.complexityLevel}
              </span>
            )}
            {body.isReal && (
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-400/90 text-slate-950" title={pickText(body.catalogCandidate ? UI_STRINGS.candidateBadge : UI_STRINGS.realBadge, lang)}>
                {body.catalogCandidate ? '☆' : '★'}
              </span>
            )}
            {body.isFictional && <span className="fictional-badge" title={lang === 'zh' ? '虚构星界' : 'Fictional'}>✦</span>}
            {rec.favorite && (
              <span className="text-[10px] text-rose-400 bg-black/65 rounded-full p-1">
                <Heart className="w-2.5 h-2.5" fill="currentColor" />
              </span>
            )}
          </div>
          {body.visual.supercriticalSheen > 0.05 ? (
            <span className="absolute bottom-1.5 left-1.5 text-[9px] font-semibold px-1.5 py-0.5 rounded bg-fuchsia-500/35 text-fuchsia-100 border border-cyan-300/45 backdrop-blur-sm">
              ◈ {lang === 'zh' ? '超临界海' : 'Supercritical'}
            </span>
          ) : body.oceanDetail.hasOcean &&
            !body.oceanDetail.isSubsurface &&
            body.oceanDetail.composition[0] &&
            body.oceanDetail.composition[0].formula !== 'H₂O' ? (
            <span className="absolute bottom-1.5 left-1.5 font-mono-sci text-[9px] font-semibold px-1.5 py-0.5 rounded bg-black/70 text-teal-200 border border-teal-400/40 backdrop-blur-sm">
              {body.oceanDetail.composition[0].formula} {lang === 'zh' ? '海' : 'Sea'}
            </span>
          ) : null}
        </div>
        <div className="p-2.5 flex-1 flex flex-col justify-between">
          <div className="text-xs font-bold text-white truncate">
            {pickText(body.name, lang)}
          </div>
          <div className="flex items-center justify-between mt-1">
            <span className="text-[10px] text-slate-400 truncate max-w-[68%]">
              {pickText(SUBTYPE_MAP[body.subtype].name, lang)}
            </span>
            <span className="font-mono-sci text-xs font-bold" style={{ color: rColor }}>
              {displayScore(body.score)}
            </span>
          </div>
        </div>
      </div> : (
        <div className="rounded-[14px] overflow-hidden bg-[#0a0f1e]" aria-hidden="true">
          <div className="aspect-square" /><div className="h-14" />
        </div>
      )}
    </button>
  );
}
