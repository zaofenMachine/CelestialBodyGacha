import { displayScore } from '../core/scoring';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, Share2, X } from 'lucide-react';
import { encodeShareCode } from '../core/shareCode';
import { SUBTYPE_MAP } from '../data/taxonomy';
import {
  RARITY_COLORS,
  UI_STRINGS,
  formatCosmicRank,
  formatTemp,
  pickText,
} from '../i18n';
import { requestThumbnail } from '../render/thumbnails';
import { useGameStore } from '../store/gameStore';
import { telemetry } from '../telemetry';
import {
  copyTextReliable,
  screenshotElementToHeybox,
  shareCardToHeybox,
  useHeyboxReady,
} from '@game-platform';

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export const ShareCardModal: React.FC = () => {
  const { language: lang, shareTarget, closeShareModal } = useGameStore();
  const heyboxReady = useHeyboxReady();
  const [copied, setCopied] = useState(false);
  const [ready, setReady] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [shareError, setShareError] = useState(false);
  useEffect(() => setShareError(false), [shareTarget]);

  const shareCode = useMemo(() => {
    if (!shareTarget) return '';
    return encodeShareCode(shareTarget);
  }, [shareTarget]);

  // Render high-craft downloadable Cosmic Specimen Card PNG onto canvas!
  useEffect(() => {
    if (!shareTarget || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 720;
    const H = 960;
    canvas.width = W;
    canvas.height = H;

    const rColor = RARITY_COLORS[shareTarget.rarity].hex;

    // Background deep observatory gradient
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#070b17');
    bg.addColorStop(0.5, '#0d142b');
    bg.addColorStop(1, '#060913');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle astronomical grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y < H; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Outer Metallic Frame
    ctx.strokeStyle = rColor;
    ctx.lineWidth = 6;
    ctx.strokeRect(20, 20, W - 40, H - 40);
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(32, 32, W - 64, H - 64);

    // Header Title
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 24px Inter, "Noto Sans SC", sans-serif';
    ctx.fillText('10²⁴ 分之一 · ONE IN 10²⁴', 52, 76);
    ctx.fillStyle = rColor;
    ctx.font = 'bold 28px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${shareTarget.rarity} · ${displayScore(shareTarget.score)}`, W - 52, 78);
    ctx.textAlign = 'left';

    // Render with the panel's aspect ratio so the camera preserves the body's shape.
    const art = { x: 52, y: 102, width: W - 104, height: 380 };
    let active = true;
    setReady(false);
    void requestThumbnail(shareTarget.uid, shareTarget.visual, art, true).then(img => {
      if (!active) return;
      ctx.save();
      ctx.beginPath();
      roundedRect(ctx, art.x, art.y, art.width, art.height, 20);
      ctx.clip();
      ctx.drawImage(img, art.x, art.y);
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      roundedRect(ctx, art.x, art.y, art.width, art.height, 20);
      ctx.stroke();
      setReady(true);
    }).catch(() => {});

    // Name & Subtype
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 40px Inter, "Noto Sans SC", sans-serif';
    ctx.fillText(pickText(shareTarget.name, lang), 52, shareTarget.isFictional ? 530 : 540, W - 104);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 20px Inter, "Noto Sans SC", sans-serif';
    ctx.fillText(
      `${pickText(SUBTYPE_MAP[shareTarget.subtype].name, lang)}  ·  ${formatCosmicRank(
        shareTarget.combinedRank,
        lang,
      )}`,
      52,
      shareTarget.isFictional ? 558 : 576,
    );
    if (shareTarget.isFictional && shareTarget.fictionalWork) {
      ctx.fillStyle = '#e9b7fa';
      ctx.fillText('✦ ' + pickText(shareTarget.fictionalWork, lang), 52, 586, W - 104);
    }

    // Survival box
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    roundedRect(ctx, 52, 602, W - 104, 122, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.stroke();

    ctx.fillStyle = '#fda4af';
    ctx.font = 'bold 18px Inter, "Noto Sans SC", sans-serif';
    ctx.fillText(
      `${pickText(UI_STRINGS.estSurvival, lang)}: ${pickText(shareTarget.survival.durationText, lang)}  ·  ${formatTemp(
        shareTarget.physics.surfaceTempK,
      )}`,
      72,
      638,
    );

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '400 17px Inter, "Noto Sans SC", sans-serif';
    const verdict = pickText(shareTarget.survival.verdict, lang);
    const maxChars = lang === 'zh' ? 30 : 54;
    ctx.fillText(verdict.slice(0, maxChars), 72, 672);
    if (verdict.length > maxChars) {
      ctx.fillText(verdict.slice(maxChars, maxChars * 2), 72, 700);
    }

    // Bottom Share Code & Deterministic Visual Data Matrix (100bcards pixel-matrix inspired)
    ctx.fillStyle = 'rgba(251, 191, 36, 0.1)';
    ctx.beginPath();
    roundedRect(ctx, 52, 750, W - 104, 152, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
    ctx.stroke();

    // Draw 11x11 deterministic visual matrix from shareCode bits
    const mx = 74;
    const my = 770;
    const cell = 10;
    for (let row = 0; row < 11; row++) {
      for (let col = 0; col < 11; col++) {
        const ch = shareCode.charCodeAt((row * 11 + col) % shareCode.length);
        const corner = (row < 3 && col < 3) || (row < 3 && col > 7) || (row > 7 && col < 3);
        const on = corner || ((ch >> ((row + col) % 5)) & 1) === 1;
        if (on) {
          ctx.fillStyle = corner ? rColor : '#fde68a';
          ctx.fillRect(mx + col * cell, my + row * cell, cell - 1.5, cell - 1.5);
        }
      }
    }

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 15px Inter, "Noto Sans SC", sans-serif';
    ctx.fillText(
      lang === 'zh' ? '25 位零服务器观测分享码（含 CRC16 校验）' : '25-Char Zero-Server Share Code (CRC16)',
      206,
      798,
    );
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 21px "JetBrains Mono", monospace';
    ctx.fillText(shareCode, 206, 836);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '400 15px Inter, "Noto Sans SC", sans-serif';
    ctx.fillText(
      lang === 'zh' ? '在「天体图鉴」输入此码即可零损重建完全一致的天体' : 'Paste in Binder to reconstruct the exact same body',
      206,
      874,
    );
    return () => { active = false; };
  }, [shareTarget, shareCode, lang]);

  if (!shareTarget) return null;

  const handleCopy = async () => {
    const ok = await copyTextReliable(shareCode);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownloadPng = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setShareError(false);
    if (heyboxReady) {
      if (capturing) return;
      setCapturing(true);
      try {
        const ok = await screenshotElementToHeybox(canvas);
        setShareError(!ok);
        if (ok) telemetry.trackShare('png');
      } finally {
        setCapturing(false);
      }
      return;
    }
    telemetry.trackShare('png');
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `one-in-10e24-${shareTarget.designation.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
    a.click();
  };

  const handleHeyboxShare = async () => {
    const ok = await shareCardToHeybox({
      title: `${pickText(shareTarget.name, lang)} · ${shareTarget.rarity} (${displayScore(shareTarget.score)}分)`,
      desc: `${pickText(SUBTYPE_MAP[shareTarget.subtype].name, lang)} · ${formatCosmicRank(shareTarget.combinedRank, lang)}`,
      shareCode,
    });
    setShareError(!ok);
    if (ok) telemetry.trackShare('code');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={pickText(UI_STRINGS.shareCard, lang)}
      onClick={closeShareModal}
      className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-panel rounded-3xl w-full max-w-md p-5 border border-amber-300/40 space-y-4 relative max-h-[92vh] overflow-y-auto"
      >
        <button
          type="button"
          onClick={closeShareModal}
          aria-label={pickText(UI_STRINGS.close, lang)}
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-200 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 text-amber-200 font-bold text-sm">
          <Share2 className="w-4 h-4" />
          <span>{pickText(UI_STRINGS.shareCard, lang)}</span>
        </div>

        <div className="rounded-2xl overflow-hidden border border-white/15 bg-[#060913] flex justify-center">
          <canvas ref={canvasRef} className="w-full max-w-[300px] h-auto block" />
        </div>

        {/* 25-Char Share Code Copy Box */}
        <div className="rounded-2xl bg-slate-950/90 border border-amber-300/35 p-3 space-y-2">
          <div className="font-mono-sci text-center text-xs sm:text-sm font-bold text-amber-200 tracking-wider select-all">
            {shareCode}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-amber-400 text-slate-950 hover:brightness-110 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? pickText(UI_STRINGS.copied, lang) : pickText(UI_STRINGS.copyCode, lang)}
            </button>
            <button
              type="button"
              disabled={!ready || capturing}
              onClick={handleDownloadPng}
              className="flex-1 py-2.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white border border-white/15 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {heyboxReady
                ? (lang === 'zh' ? '存图/分享卡面' : 'Save Card')
                : pickText(UI_STRINGS.downloadPng, lang)}
            </button>
          </div>
          {shareError && <p role="alert" className="text-xs text-amber-200">
            {lang === 'zh' ? '小黑盒未能完成本次操作，请重试或复制分享码。' : 'Heybox could not complete the action. Retry or copy the share code.'}
          </p>}
          {heyboxReady && (
            <button
              type="button"
              onClick={handleHeyboxShare}
              className="w-full py-2.5 rounded-xl text-xs font-bold bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 border border-sky-400/40 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              {lang === 'zh' ? '直接分享给小黑盒好友' : 'Share to Heybox'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
