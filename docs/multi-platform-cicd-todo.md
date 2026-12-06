# 多平台适配与 CI/CD 清单

Heybox 与独立 Web 已接入平台配置、CI、Pages 工作流和本地提审脚本。itch.io 打包、商店素材与发布暂缓。

---

## 一、统一多平台适配层（Platform Abstraction Layer）

- [x] 在 `src/platform/types.ts` 定义 `PlatformConfig`。两个适配器均导出平台标识、默认语言、能力与特性开关，并提供原有的存档会话、剪贴板、分享和截图入口。
- [x] 首次启动时 Heybox 使用中文，Web 根据浏览器语言选择中英文。存档中的语言与手动切换优先。
- [x] 渲染按 `allowRenderWorker` 与页面 CSP 选择路径。Heybox 使用主线程，普通 Web iframe 可使用 Worker。
- [x] 为后续平台预留 `featureFlags.thirdPartyFictionalPack`，当前两个目标均为 `true`。
- [x] Vite 按模式选择适配器与产物目录。Heybox 默认输出 `dist/`，Web 输出 `dist-web/`，Vitest 使用 Web 适配器。
- [ ] 后续宿主需要独立实现时，统一 storage、clipboard、share、viewport 操作的命名接口。

---

## 二、itch.io HTML5 上架专项准备

本节全部暂缓，待确认账号、内容策略与上架时间后再执行。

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

- [x] PR 或手动触发时独立运行 `.github/workflows/ci.yml`。推送到 main 时由 Pages 调用同一套 CI。Node 22 安装锁定依赖，执行类型检查、单元测试、Heybox / Web 构建与 Playwright 验收，通过后上传两个产物。
- [x] Web 生产包在根路径与 `/CelestialBodyGacha/` 验证英文首屏、封面和真实贴图，同时覆盖 iframe 渲染与 CSP 降级。
- [x] `.github/workflows/pages.yml` 在推送到 main 或从 main 手动触发时，部署完整 CI 通过的同一份 `dist-web/`。
- [x] 本地 `npm run release:heybox` 支持 dry-run，在提审前执行完整预检，并固定传入 `--no-auto-publish`。
- [x] 仓库的 GitHub Pages 发布源已设为 GitHub Actions。
- [ ] 提交、推送后核对首次线上部署。
- [ ] itch.io 自动发布暂缓。上架时再配置 `BUTLER_API_KEY`、`ITCH_TARGET` 和 butler 工作流。

---

## 四、后续产品决策

- [ ] 确定 itch.io 账号与项目 Slug（`<username>/<project-slug>`）。
- [ ] 确定 itch.io 版本的第三方 IP 虚构天体包策略。
- [ ] 确定小黑盒是否增加 PC（Windows / macOS）适配。
