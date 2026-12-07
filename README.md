# 10²⁴ 分之一 · One in 10²⁴

> **从可观测宇宙的 $10^{24}$ 颗天体中，捕获属于你的那一颗。**  
> Pure-frontend hard-sci-fi celestial body gacha web game powered by procedural **WebGL2 GLSL ES 3.00** planetary shaders, real NASA/JPL Solar System surface maps, exotic astrobiology, and zero-server Crockford Base32 sharing.

## 核心特性 / Highlights

- **确定性 $10^{24}$ 身份空间 & 零服务器分享码**
  - 64-bit SplitMix64 确定性引擎 + 25 位分组 Crockford Base32（含 CRC16 校验），任意设备上同一分享码字节级复现完全一致的天体、物理数据、地外生命与视觉外观。
  - **70 个天文名录条目**（含候选伴体 J1407b，以及地球、太阳、TON 618、人马座 A*、M87*、希克苏鲁伯撞击体、盾牌座 UY、蟹状星云脉冲星、开普勒-452b、TRAPPIST-1e、冥王星彩蛋等）与 **36 种天体亚型**。
  - **200 个虚构星界**收录动漫、游戏与科幻作品中的天体。每个世界的 16 个观测历元均可通过分享码重建。
  - 卡面显示观测总分、宇宙排名与稀有度。
- **SpaceEngine 级程序化 WebGL2 渲染 + 19 颗太阳系真实测绘贴图**
  - 固定卡包封面随构建提供。十连、图鉴和实时详情共享一个离屏 WebGL2 渲染器，支持 Worker 位图传输、内存及 IndexedDB 缩略图缓存和 Canvas 2D 降级。详情弹窗打开时暂停底层卡牌绘制。
  - 物理 Rayleigh + Mie 大气散射与日落晨昏线、气旋云层与地表云影、解析多尺度撞击坑、欧罗巴冰裂隙、6 种多样化纤细行星环（天王星纤细环 / 暗淡尘埃环 / 双牧羊窄带环 / 经典土星环 / 洛希碎屑环 / 超级多环系）及双向阴影、3 漩涡坐标扭曲气态巨星、Voronoi 米粒对流恒星、多普勒增亮引力透镜黑洞。
  - **19 颗太阳系流体静力平衡天体真实贴图**（地球 Blue Marble + 真实云层/海面高光/夜面城市灯火、月球、水星、金星云层、火星、木星、土星、天王星、海王星、木卫一含火山夜光、木卫二、木卫三、木卫四、土卫六、土卫二、海卫一、冥王星、冥卫一、谷神星）。
  - 谷神星的陨坑起伏使用 Dawn FC2 HAMO 全球数字地形模型（DLR，Preusker 等），按东西、南北坡度降采样至 1024 × 512，与原反照率图对齐。[DLR 地形数据](https://dawngis.dlr.de/data/Ceres/dtm_ceres.php) · [NASA PDS 数据记录](https://pds.nasa.gov/ds-view/pds/viewProfile.jsp?dsid=DAWN-A-FC2-5-CERESHAMODTMSPG-V1.0)
  - **自由 3D 球面极地拖拽相机**：垂直拖拽直飞南北极上空，水平 360° 巡游昼夜半球，双击即时复位。
- **多元地外生命与文明复杂度体系**
  - **10 种溶剂/极端生境**：液态水、冰下水-氨海、液态甲烷/乙烷海、超临界 CO₂ 海、液氮海、高空硫酸云、气态巨星云带、无液态干燥岩表、真空辐射生态、熔融硅酸盐岩浆层。
  - **7 种生化体系**：碳基-水溶、碳基-氮醇脂膜、硅基-硅氧烷、硼氮聚合物、硫铁矿化能自养、电磁等离子谐振态、后生物合成硅光文明。
  - 程序卡按当前地表温压判断液海及硅酸盐熔体，云层和冰下环境单独建模。大气标高按各气体的摩尔比例估算，母星和参考轨道由天体身份固定，早期余热可使地表温度高于辐照平衡温度。卫星还需有容纳其轨道的稳定区。[硅酸盐熔体蒸气压](https://arxiv.org/abs/1303.3905) · [卫星稳定范围](https://arxiv.org/abs/2204.11614)
  - **6 阶生命复杂度（L1–L6）**：单细胞 → 多细胞 → 复杂宏观生物圈 → 原生智慧生命 → 科技文明 → 超越级文明。黄金宜居与奇异生命包每张均带有活跃生物圈。
- **深度天体科学档案 & 沉浸式抽卡闭环**
  - 开包和图鉴共用完整 3D 档案，显示母体轨道、轴倾角、逃逸速度、大气成分与气压、海洋成分与深度、伴星系统和人类空降生存测算。档案内可对比天体尺度、推演演化时间切片、导出标本卡 PNG。
  - 向右撕开金属卡包，逐张翻阅或展开十连星阵。收藏可在交互式赫罗图、8 项个人极值与多阶天文奖杯中查看。私人命名包支持按名称生成专属天体。
  - 基础巡天储能上限为 20，每 10 秒恢复 1 点。开局获赠两个特色包，每次升级和解锁奖杯星级可获补给箱，每箱含两个卡包。星域市场每 5 分钟刷新六个免费包，奇数轮提供黄金宜居包 ×2。
  - 顶部 GM 开关可启用无限巡天和全部六个科技树卡包。

## 开发与构建 / Development

```bash
npm ci
npm run dev:web      # 本地 Web 开发
npm run dev          # 小黑盒官方调试台
npm run build:web    # 独立网页 → dist-web/
npm run preview      # 预览 dist-web/
npm run build        # 小黑盒发布包 → dist/（保留 SDK 运行门禁）
npm test             # 引擎、存档、平台同步单元测试
npm run test:render  # 构建 Web 并运行浏览器渲染回归
npm run test:heybox  # 校验两种产物、宿主适配契约与旧引擎能力降级
npm run test:web-subpath  # 检查 Web 根路径、Pages 子路径与 iframe
```

构建校验 23 张卡包封面。相关输入变化时会用 Chromium 或 Chrome 重新烘焙。可用 `CHROME_PATH` 指定浏览器，或用 `npx playwright-core install chromium` 安装测试浏览器。`npm run bake:covers` 可强制重新生成。

小黑盒启动时先比对本机和宿主备份，再处理分享入口。读不到宿主数据时可重试或继续本机游戏。没有修订号且内容冲突的旧档由玩家选择。每个存档保留最近 1,200 张卡和其余卡片的永久归档，手工导出包含完整卡列。宿主存储位于当前设备，以本机备份和手工导出共同保护进度。

小黑盒 SDK 为 0.10.0。正式版 0.9.1 起，SDK 截图默认带水印，截图入口会打印兼容提示。低于正式版 0.9.1（包括 0.9.1-alpha）的旧截图沿用无水印行为。标本卡独立呈现在可见视口，深色背景底部留出 64 个逻辑像素，供小黑盒标志、搜索图标、名称及工坊说明显示。自定义矩形也应在矩形内至少预留 57 像素。dark 使用白色水印，是 SDK 默认值。light 用于浅底黑色水印。配色不自动随系统切换。系统按键截图走设备自己的流程。 [官方截图说明](https://docs.xiaoheihe.cn/hb_sdk/llms/recipes/community-share.md)

## 平台适配

`@game-platform` 提供当前宿主的操作与 `platformConfig`。存档和渲染模块从独立入口 `@game-platform/config` 读取配置，避免加载宿主 SDK。Heybox 首次启动使用中文，Web 首次按浏览器语言选择中文或英文。有存档时沿用玩家的选择。

接入新平台时，在 `src/platform/<id>/config.ts` 实现 `PlatformConfig`，在 `src/platform/<id>.ts` 导出该配置并提供与 Web 适配器相同的操作，然后在 `vite.config.ts` 的 `targets` 登记 Vite 模式和输出目录。可复用 Web 行为并覆盖平台专用操作。支持 Worker 渲染的平台需启用 `allowRenderWorker` 并提供 `createRenderWorker`。第三方虚构包开关已预留，itch.io 的打包与上架计划暂缓。 [多平台清单](docs/multi-platform-cicd-todo.md)

## CI、GitHub Pages 与小黑盒提审

- **CI** 在 PR 和手动运行时独立执行，推送到 `main` 时由 Pages 工作流调用。Node 22 执行类型检查、单元测试、双端构建与 Playwright 验收，通过后可在该次 Actions 运行中下载 `dist` 与 `dist-web`。 [CI 工作流](.github/workflows/ci.yml)
- **GitHub Pages** 在仓库的 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。推送到 `main` 或从 `main` 手动运行 Pages 后，完整 CI 通过才会部署该次验收的 `dist-web/`。站点地址显示在运行记录的 `github-pages` 环境中。 [Pages 工作流](.github/workflows/pages.yml)
- **小黑盒** 使用本机 hb-sdk 的交互式登录态。下面第一条命令执行类型检查、单测、双端构建和宿主浏览器验收。第二条在同样的检查通过后上传并提审，默认在审核通过后手动上线，添加 `--auto-publish` 可选择审核通过后自动上线。`npm run deploy` 也使用这个入口。 [官方提审说明](https://docs.xiaoheihe.cn/hb_sdk/llms/guide/build-and-publish.md)

```bash
npm run release:heybox -- --dry-run
npm run release:heybox -- --release-note "本次版本的更新说明"
```

## 技术栈 / Tech Stack

Vite · React 18 · TypeScript · Tailwind CSS v4 · Zustand · WebGL2 (GLSL ES 3.00) · Web Audio API · Vitest
