import React from 'react';
import ReactDOM from 'react-dom/client';
import { initializePlatform } from '@game-platform';
import App from './App';
import { useGameStore, type GameSaveSnapshot } from './store/gameStore';
import './index.css';

const root = ReactDOM.createRoot(document.getElementById('root')!);
const text = (zh: string, en: string) => useGameStore.getState().language === 'en' ? en : zh;

function startupScreen(message: string, children?: React.ReactNode) {
  root.render(<main aria-live="polite" className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6 text-slate-100">
    <p>{message}</p>{children}
  </main>);
}
const buttonClass = 'rounded-xl border border-amber-300/40 bg-slate-900 px-4 py-3 text-left text-amber-100';
function summary(snapshot: GameSaveSnapshot) {
  const s = snapshot.data;
  const packs = s.tray.reduce((n, p) => n + p.quantity, 0);
  const favorites = s.cards.filter(c => c.favorite).length;
  return text(`Lv.${s.level} · ${s.totalPulls} 抽 · ${s.cards.length} 张 · ${favorites} 收藏 · ${packs} 包`,
    `Lv.${s.level} · ${s.totalPulls} pulls · ${s.cards.length} cards · ${favorites} favorites · ${packs} packs`);
}

async function start() {
  startupScreen(text('正在读取观测存档…', 'Loading your observatory…'));
  const session = await initializePlatform({
    chooseSave: (local, host) => new Promise(resolve => {
      startupScreen(text('发现两份无法判断先后的存档。请选择要继续的进度。', 'Two saves have conflicting progress. Choose which to continue.'), <>
        <button className={buttonClass} onClick={() => resolve('local')}>{text('本机存档', 'Local save')} · {summary(local)}</button>
        <button className={buttonClass} onClick={() => resolve('host')}>{text('小黑盒备份', 'Heybox backup')} · {summary(host)}</button>
      </>);
    }),
    unavailable: reason => new Promise(resolve => {
      const message = reason === 'invalid'
        ? text('小黑盒备份格式无法恢复。可重新读取，或确认使用本机进度重新备份。', 'The Heybox backup cannot be restored. Retry or choose local progress to replace it.')
        : text('暂时无法读取小黑盒备份。可重试，或使用本机进度，下次启动再比对。', 'Heybox backup is unavailable. Retry or play locally and compare the saves next time.');
      startupScreen(message, <>
        <button className={buttonClass} onClick={() => resolve('retry')}>{text('重新读取', 'Retry')}</button>
        <button className={buttonClass} onClick={() => resolve('local')}>{text('使用本机存档', 'Play locally')}</button>
      </>);
    }),
  });
  const url = new URL(window.location.href);
  const codes = new Set([session.incomingCode?.trim(), (url.searchParams.get('code') || url.searchParams.get('share'))?.trim()]);
  const game = useGameStore.getState();
  for (const code of codes) {
    if (!code) continue;
    const result = game.importShareCode(code);
    if (result.ok) game.openCardDetail(result.body, 'shared');
  }
  if (url.searchParams.has('code') || url.searchParams.has('share')) {
    url.searchParams.delete('code');
    url.searchParams.delete('share');
    try { window.history.replaceState(null, '', url.href); } catch { /* Sandboxed history may be read-only. */ }
  }
  import.meta.hot?.dispose(session.dispose);
  root.render(<React.StrictMode><App /></React.StrictMode>);
}
void start();

