import React, { lazy, Suspense, useEffect, useMemo } from 'react';
import {
  Activity,
  BookOpen,
  Compass,
  Globe,
  Store,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { LocalizedText } from './types/celestial';
import { RARITY_COLORS, UI_STRINGS, pickText } from './i18n';
import { useGameStore, type ActiveTab } from './store/gameStore';
import { StarfieldCanvas } from './components/StarfieldCanvas';
import { PackOpener } from './components/PackOpener';
import { MarketView } from './components/MarketView';
import { CelestialCard } from './components/CelestialCard';
import { NamingPackModal } from './components/NamingPackModal';
import { LevelOddsModal } from './components/LevelOddsModal';
import { ShareCardModal } from './components/ShareCardModal';
import { audioSynth } from './render/audioSynth';
import { telemetry } from './telemetry';

const Collection = lazy(() => import('./components/Collection').then(m => ({ default: m.Collection })));
const HRDiagram = lazy(() => import('./components/HRDiagram').then(m => ({ default: m.HRDiagram })));
const RecordsWall = lazy(() => import('./components/RecordsWall').then(m => ({ default: m.RecordsWall })));

export const App: React.FC = () => {
  const {
    language: lang,
    muted,
    telemetryEnabled,
    activeTab,
    selectedCard,
    selectedCardSource,
    cards,
    toasts,
    setLanguage,
    toggleMute,
    setActiveTab,
    closeCardDetail,
    toggleFavorite,
    openShareModal,
    importShareCode,
    openCardDetail,
    dismissToast,
  } = useGameStore();

  useEffect(() => {
    audioSynth.setMuted(muted);
  }, [muted]);

  // Initialize decoupled local-first telemetry & handle incoming ?code= share links once
  useEffect(() => {
    telemetry.init({ language: lang, enabled: telemetryEnabled });
    try {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code') || params.get('share');
      if (code && code.trim().length >= 8) {
        const res = importShareCode(code.trim());
        if (res.ok) {
          openCardDetail(res.body, 'shared');
        }
        params.delete('code');
        params.delete('share');
        const nextQuery = params.toString();
        const nextUrl = window.location.pathname + (nextQuery ? `?${nextQuery}` : '') + window.location.hash;
        window.history.replaceState(null, '', nextUrl);
      }
    } catch {
      // Never affect startup on invalid query params
    }
    return () => telemetry.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-dismiss floating toasts
  useEffect(() => {
    if (toasts.length === 0) return;
    const timers = toasts.map((t) =>
      window.setTimeout(() => dismissToast(t.id), 2500),
    );
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [toasts, dismissToast]);

  const favSet = useMemo(() => new Set(cards.filter((c) => c.favorite).map((c) => c.uid)), [cards]);

  const navItems: Array<{ id: ActiveTab; icon: typeof Compass; label: LocalizedText }> = [
    { id: 'stage', icon: Compass, label: UI_STRINGS.nav.stage },
    { id: 'market', icon: Store, label: UI_STRINGS.nav.market },
    { id: 'collection', icon: BookOpen, label: UI_STRINGS.nav.collection },
    { id: 'hr', icon: Activity, label: UI_STRINGS.nav.hr },
    { id: 'records', icon: Trophy, label: UI_STRINGS.nav.records },
  ];

  return (
    <div className="observatory-bg min-h-screen relative text-slate-100">
      {/* Ambient Starfield & Burst Particle Canvas */}
      <StarfieldCanvas />

      {/* Top-Right Compact Utility Bar (Language Switch + Audio Mute) */}
      <div className="fixed top-3 right-3 z-40 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            audioSynth.playHoverTick();
            setLanguage(lang === 'zh' ? 'en' : 'zh');
          }}
          className="dock-pill px-3 py-1.5 rounded-full text-xs font-semibold text-slate-200 hover:text-amber-200 flex items-center gap-1.5 transition-colors cursor-pointer"
          aria-label="Switch language"
        >
          <Globe className="w-3.5 h-3.5 text-amber-300" />
          <span>{lang === 'zh' ? 'EN' : '中文'}</span>
        </button>

        <button
          type="button"
          onClick={toggleMute}
          className="dock-pill w-8 h-8 rounded-full flex items-center justify-center text-slate-200 hover:text-amber-200 transition-colors cursor-pointer"
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          title={muted ? 'Unmute' : 'Mute'}
        >
          {muted ? <VolumeX className="w-4 h-4 text-slate-500" /> : <Volume2 className="w-4 h-4 text-amber-300" />}
        </button>
      </div>

      {/* Floating Reward / Trophy / XP Toasts */}
      <div className="fixed top-16 left-1/2 z-[55] pointer-events-none flex flex-col items-center gap-2">
        {toasts.map((t) => {
          const c = t.rarity ? RARITY_COLORS[t.rarity].hex : '#fbbf24';
          return (
            <div
              key={t.id}
              className="toast-float dock-pill px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border"
              style={{ color: c, borderColor: `${c}66` }}
            >
              {pickText(t.text, lang)}
            </div>
          );
        })}
      </div>

      {/* Active Main View */}
      <main className="relative z-10 pt-10 sm:pt-4">
        {activeTab === 'stage' && <PackOpener />}
        {activeTab === 'market' && <MarketView />}
        <Suspense fallback={<p role="status" className="p-6 text-center text-sm text-slate-400">{lang === 'zh' ? '正在加载观测档案…' : 'Loading the archive…'}</p>}>
          {activeTab === 'collection' && <Collection />}
          {activeTab === 'hr' && <HRDiagram />}
          {activeTab === 'records' && <RecordsWall />}
        </Suspense>
      </main>

      {/* Obsidian-Gold Floating Bottom Navigation Dock (100bcards signature ergonomics) */}
      <nav
        aria-label="Primary Navigation"
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 dock-pill rounded-full p-1.5 flex items-center gap-1 max-w-[96vw]"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-label={pickText(item.label, lang)}
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                audioSynth.playHoverTick();
                setActiveTab(item.id);
              }}
              className={`px-3 sm:px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                active
                  ? 'dock-item-active text-amber-100'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-amber-300' : ''}`} />
              <span className="hidden xs:inline sm:inline">{pickText(item.label, lang)}</span>
            </button>
          );
        })}
      </nav>

      {/* Full Live 60fps WebGL2 Card Detail Modal */}
      {selectedCard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'zh' ? '3D 档案' : '3D Dossier'}
          onClick={closeCardDetail}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div onClick={(e) => e.stopPropagation()} className="my-auto w-full max-w-[450px]">
            <CelestialCard
              key={selectedCard.uid}
              body={selectedCard}
              lang={lang}
              mode="modal"
              source={selectedCardSource}
              isFavorite={favSet.has(selectedCard.uid)}
              onToggleFavorite={() => toggleFavorite(selectedCard.uid)}
              onShare={() => openShareModal(selectedCard)}
              onClose={closeCardDetail}
            />
          </div>
        </div>
      )}

      {/* Special Modals */}
      <NamingPackModal />
      <LevelOddsModal />
      <ShareCardModal />
    </div>
  );
};

export default App;
