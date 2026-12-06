# 多平台适配与 CI/CD 预留 TODO List

> 状态：暂缓执行（延后处理），待后续正式启动跨平台与自动化发布时按以下清单推进。

---

## 一、统一多平台适配层（Platform Abstraction Layer）

- [ ] **收口 `PlatformAdapter` 接口**（`src/platform/types.ts`）：统一抽象 `id`、`defaultLanguage`、`capabilities`（`allowRenderWorker`、`nativeShare`、`nativeScreenshot`、`hostStorage`、`safeArea`）、`featureFlags`、`storage`、`clipboard`、`share`、`viewport`。
- [ ] **修复默认语言硬编码**：将 `src/store/gameStore.ts` 中写死的 `language: 'zh'` 改为由平台适配器决定（`heybox` 默认 `zh`；`itch` / `web` 按 `navigator.language` 自动选 `zh` / `en`，并保留手动切换按钮）。
- [ ] **修复 iframe 下 Web Worker 误降级**：将 `src/render/renderClient.ts` 中的 `window.parent !== window` 一刀切禁用逻辑，改为按平台能力字段 `capabilities.allowRenderWorker` + CSP 检测控制，保证 itch.io / Web iframe 下正常使用 Worker 渲染。
- [ ] **预留平台特性开关**：新增 `featureFlags.thirdPartyFictionalPack` 等按平台可配开关，方便后续按不同平台版权/合规要求灵活控制。
- [ ] **拆分平台入口与构建模式**：在 `vite.config.ts` 中支持 `heybox`（`dist/`）、`itch`（`dist-itch/`）、`web`（`dist-web/`），并为后续可能接入的 TapTap / Poki / CrazyGames / Discord Activities / Steam（Tauri/Electron）预留扩展入口。

---

## 二、itch.io HTML5 上架专项准备

### 技术打包与兼容性
- [ ] 新增 `npm run build:itch` 与 `npm run pack:itch`：生成 `dist-itch/` 及符合 itch.io 规范的 `dist-itch.zip`（根目录直接包含 `index.html`，全相对路径，校验大小写与路径长度）。
- [ ] 补齐 itch.io 专项 Playwright 验收脚本：
  - 验证 `html-classic.itch.zone` 同类第三方 iframe 下的 `localStorage` 异常容错与 `navigator.clipboard` 回退逻辑。
  - 验证英文默认首屏渲染与中英文切换。
  - 验证 PC 嵌入视口（`1280×800` / `960×640`）与移动端全屏/横竖屏下的待机开包、十连固定顶栏及卡片详情弹窗无裁切。

### 商店页素材与元数据（上架前填写）
- [ ] **封面图（Cover Image）**：生成 `630×500` px（315:250，≤ 3 MB，PNG/JPG）。
- [ ] **游戏截图（Screenshots）**：Playwright 自动截取 3–5 张 16:9（`1280×720` / `1920×1080`）高清英文实机截图（3D 撕包、星球交互、十连巡天、赫罗图、生态/空降测算）。
- [ ] **商店页文案与设置**：
  - 准备英文标题（如 `One in 10^24`）、短简介、Markdown 详情页介绍（避免在宣传文案中使用第三方 IP 注册商标）。
  - 后台选项：分类 `Game`、平台仅选 `HTML5`、勾选 **This file will be played in the browser**、勾选 **Mobile friendly**、保留 **Click to play**（兼容 WebAudio）、开启全屏按钮。
  - 确定定价策略（Free / Pay What You Want `\$0` 或固定价格）。
  - **强制生成式 AI 披露**：如实勾选 Graphics / Sound / Text & Dialog / Code 对应项，避免被取消搜索索引。

---

## 三、GitHub Actions CI/CD 流水线

- [ ] **整理本地 Git 历史**：提交当前小黑盒适配与功能迭代改动至 `main` 分支（清理临时文件与无关未追踪目录）。
- [ ] **CI 工作流（`.github/workflows/ci.yml`）**：每次 Push / PR 自动运行：
  - `npm ci` → `npm run typecheck` → `npm run test`
  - 三端构建校验：`npm run build`（Heybox）+ `npm run build:itch` + `npm run build:web`
  - Playwright 门禁测试（Heybox 生产门禁 + itch/Web 冒烟测试）
  - 上传构建产物 Artifact
- [ ] **CD 工作流（`.github/workflows/release.yml`）**：推送 `v*` Tag 或手动 `workflow_dispatch` 触发：
  - **itch.io 全自动发布**：配置 GitHub Secret `BUTLER_API_KEY` 与变量 `ITCH_TARGET`（`<username>/<project-slug>:html5`），通过 `butler push dist-itch/ ... --userversion <ver>` 自动更新网页版。
  - **独立 Web 试玩站（可选）**：同步部署 `dist-web/` 到 GitHub Pages。
  - **小黑盒半自动发版**：云端 CI 完成全量门禁与打包；本地保留安全的一键提审脚本（如 `npm run release:heybox`，固定 `--no-auto-publish`），避免将本地交互式登录态写入云端 CI。

---

## 四、重启前待确认的 4 项决策

1. itch.io 账号与项目 Slug（`<username>/<project-slug>`）。
2. itch.io 版本是否保留第三方 IP 虚构天体包，或通过 `featureFlags` 隐藏。
3. 是否同步开启 GitHub Pages 作为免费公网试玩链接。
4. 小黑盒后续是否仍仅做移动端，还是视情况补充 PC（Windows / macOS）适配。
