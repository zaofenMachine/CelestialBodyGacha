import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from './chromium.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const coversDir = path.join(root, 'src/assets/pack-covers');
const assetsDir = path.join(root, 'assets');

async function dataUri(file) {
  const buf = await readFile(path.join(coversDir, file));
  return 'data:image/png;base64,' + buf.toString('base64');
}

const blackHole = await dataUri('legendary_gravwave-220.png');
const habitable = await dataUri('goldilocks_habitable-220.png');
const saturn = await dataUri('solar_nostalgia-220.png');
const pulsar = await dataUri('compact_abyss-220.png');

const iconHtml = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 200px; height: 200px; overflow: hidden;
    background: radial-gradient(circle at 50% 45%, #162244 0%, #090e1f 62%, #05070f 100%);
    font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
  }
  .frame {
    position: relative; width: 200px; height: 200px;
    display: flex; align-items: center; justify-content: center;
  }
  .ring-outer {
    position: absolute; inset: 14px; border-radius: 50%;
    border: 1.5px solid rgba(251, 191, 36, 0.42);
    box-shadow: 0 0 24px rgba(251, 191, 36, 0.18), inset 0 0 18px rgba(56, 189, 248, 0.14);
  }
  .ring-inner {
    position: absolute; inset: 22px; border-radius: 50%;
    border: 1px dashed rgba(148, 163, 184, 0.25);
  }
  .planet-wrap {
    width: 146px; height: 146px; border-radius: 50%; overflow: hidden;
    box-shadow: 0 0 30px rgba(251, 191, 36, 0.35), 0 8px 24px rgba(0, 0, 0, 0.7);
    border: 2px solid rgba(253, 230, 138, 0.55);
  }
  .planet-wrap img {
    width: 100%; height: 100%; object-fit: cover; display: block;
    transform: scale(1.12);
  }
  .spark {
    position: absolute; width: 7px; height: 7px; border-radius: 50%;
    background: #fde68a; box-shadow: 0 0 10px #fbbf24, 0 0 4px #fff;
    top: 23px; right: 42px;
  }
</style>
</head>
<body>
  <div class="frame">
    <div class="ring-outer"></div>
    <div class="ring-inner"></div>
    <div class="planet-wrap">
      <img src="${blackHole}" alt="" />
    </div>
    <div class="spark"></div>
  </div>
</body>
</html>`;

const coverHtml = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 510px; height: 272px; overflow: hidden;
    background: #060913;
    font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
    color: #f8fafc;
  }
  .stage {
    position: relative; width: 510px; height: 272px; overflow: hidden;
    background:
      radial-gradient(ellipse 65% 85% at 75% 48%, rgba(251, 191, 36, 0.16), transparent 62%),
      radial-gradient(ellipse 55% 70% at 22% 20%, rgba(56, 189, 248, 0.16), transparent 65%),
      radial-gradient(ellipse 50% 60% at 55% 95%, rgba(168, 85, 247, 0.14), transparent 62%),
      linear-gradient(rgba(148, 163, 184, 0.05) 1px, transparent 1px),
      linear-gradient(90deg, rgba(148, 163, 184, 0.05) 1px, transparent 1px),
      #060913;
    background-size: 100% 100%, 100% 100%, 100% 100%, 24px 24px, 24px 24px, 100% 100%;
  }
  .left {
    position: absolute; left: 26px; top: 34px; width: 222px; z-index: 4;
  }
  .badge {
    display: inline-flex; align-items: center; gap: 6px;
    padding: 3px 10px; border-radius: 999px;
    background: rgba(251, 191, 36, 0.14);
    border: 1px solid rgba(251, 191, 36, 0.45);
    color: #fde68a; font-size: 11px; font-weight: 700; letter-spacing: 0.06em;
  }
  .title {
    margin-top: 12px; font-size: 36px; font-weight: 900; line-height: 1.08;
    letter-spacing: -0.02em;
    background: linear-gradient(135deg, #ffffff 10%, #fde68a 65%, #38bdf8 100%);
    -webkit-background-clip: text; color: transparent;
  }
  .title sup { font-size: 21px; }
  .subtitle {
    margin-top: 10px; font-size: 13px; color: #cbd5e1; line-height: 1.5; font-weight: 500;
  }
  .pills {
    margin-top: 18px; display: flex; flex-wrap: nowrap; gap: 6px;
  }
  .pill {
    padding: 4px 8px; border-radius: 8px; font-size: 10.5px; font-weight: 600;
    background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(148, 163, 184, 0.25);
    color: #e2e8f0; white-space: nowrap;
  }
  .cards {
    position: absolute; right: 14px; top: 18px; width: 254px; height: 236px;
  }
  .card {
    position: absolute; width: 112px; height: 158px; border-radius: 14px;
    background: linear-gradient(180deg, rgba(16, 24, 46, 0.96), rgba(8, 12, 24, 0.98));
    padding: 7px; box-shadow: 0 14px 32px rgba(0, 0, 0, 0.72);
    display: flex; flex-direction: column;
  }
  .card .art {
    width: 100%; height: 96px; border-radius: 9px; overflow: hidden; background: #050814;
  }
  .card .art img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .card .meta {
    margin-top: 6px; display: flex; justify-content: space-between; align-items: center;
    font-size: 10px; font-weight: 800;
  }
  .card .name { margin-top: 2px; font-size: 11.5px; font-weight: 800; color: #f8fafc; }
  .card .sub { margin-top: 1px; font-size: 9px; color: #94a3b8; }
  .c1 {
    left: -6px; top: 52px; transform: rotate(-13deg);
    border: 1.5px solid rgba(56, 189, 248, 0.65); z-index: 1;
  }
  .c2 {
    right: -4px; top: 50px; transform: rotate(13deg);
    border: 1.5px solid rgba(192, 132, 252, 0.65); z-index: 2;
  }
  .c3 {
    left: 68px; top: 18px; transform: rotate(-1deg) scale(1.06);
    border: 2px solid rgba(251, 191, 36, 0.88);
    box-shadow: 0 0 28px rgba(251, 191, 36, 0.28), 0 16px 36px rgba(0, 0, 0, 0.8);
    z-index: 3;
  }
  .tag-ur { color: #fde68a; }
  .tag-ssr { color: #38bdf8; }
  .tag-sr { color: #d8b4fe; }
  .bg-pulsar {
    position: absolute; right: -28px; bottom: -36px; width: 140px; height: 140px;
    opacity: 0.22; filter: blur(1px); pointer-events: none;
  }
</style>
</head>
<body>
  <div class="stage">
    <img class="bg-pulsar" src="${pulsar}" alt="" />
    <div class="left">
      <div class="badge">✦ 纯前端 3D 星体抽卡</div>
      <div class="title">10<sup>24</sup> 分之一</div>
      <div class="subtitle">从可观测宇宙抽取你的专属天体<br/>实时 3D 球面 · 赫罗图 · 地外生命</div>
      <div class="pills">
        <span class="pill">3D 实时渲染</span>
        <span class="pill">真实+幻想星界</span>
        <span class="pill">零氪离线</span>
      </div>
    </div>
    <div class="cards">
      <div class="card c1">
        <div class="art"><img src="${habitable}" alt="" /></div>
        <div class="meta"><span class="tag-ssr">SSR</span><span style="color:#94a3b8">148</span></div>
        <div class="name">黄金宜居星</div>
        <div class="sub">活跃生物圈 · L5</div>
      </div>
      <div class="card c2">
        <div class="art"><img src="${saturn}" alt="" /></div>
        <div class="meta"><span class="tag-sr">SSR</span><span style="color:#94a3b8">152</span></div>
        <div class="name">土星 · Saturn</div>
        <div class="sub">太阳系真实天体</div>
      </div>
      <div class="card c3">
        <div class="art"><img src="${blackHole}" alt="" /></div>
        <div class="meta"><span class="tag-ur">UR ★</span><span style="color:#fde68a">178</span></div>
        <div class="name">TON 618</div>
        <div class="sub">超大质量黑洞</div>
      </div>
    </div>
  </div>
</body>
</html>`;

await mkdir(assetsDir, { recursive: true });
const browser = await launchChromium();
try {
  const iconPage = await browser.newPage({ viewport: { width: 200, height: 200 }, deviceScaleFactor: 1 });
  await iconPage.setContent(iconHtml, { waitUntil: 'load' });
  await iconPage.screenshot({ path: path.join(assetsDir, 'heybox-icon.png'), type: 'png' });
  await iconPage.close();

  const coverPage = await browser.newPage({ viewport: { width: 510, height: 272 }, deviceScaleFactor: 1 });
  await coverPage.setContent(coverHtml, { waitUntil: 'load' });
  await coverPage.screenshot({ path: path.join(assetsDir, 'heybox-cover.png'), type: 'png' });
  await coverPage.close();
  console.log('Generated assets/heybox-icon.png (200x200) and assets/heybox-cover.png (510x272)');
} finally {
  await browser.close();
}
