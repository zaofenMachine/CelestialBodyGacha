# 10²⁴ 分之一 · One in 10²⁴

> **从可观测宇宙的 $10^{24}$ 颗天体中，捕获属于你的那一颗。**  
> Pure-frontend hard-sci-fi celestial body gacha web game powered by procedural **WebGL2 GLSL ES 3.00** planetary shaders, real NASA/JPL Solar System surface maps, exotic astrobiology, and zero-server Crockford Base32 sharing.

## 核心特性 / Highlights

- **确定性 $10^{24}$ 身份空间 & 零服务器分享码**
  - 64-bit SplitMix64 确定性引擎 + 25 位分组 Crockford Base32（含 CRC16 校验），任意设备上同一分享码字节级复现完全一致的天体、物理数据、地外生命与视觉外观。
  - **70 颗真实著名天体**（含地球、太阳、TON 618、人马座 A*、M87*、希克苏鲁伯撞击体、盾牌座 UY、蟹状星云脉冲星、开普勒-452b、TRAPPIST-1e、冥王星彩蛋等）与 **36 种天体亚型**。
  - 打破“体量霸权”的 **六维全宇宙几何平均评分**（体量 / 能量 / 极端 / 复杂 / 寿命 / 显眼）。
- **SpaceEngine 级程序化 WebGL2 渲染 + 19 颗太阳系真实测绘贴图**
  - 固定卡包封面随构建提供。十连、图鉴和实时详情共享一个离屏 WebGL2 渲染器，支持 Worker 位图传输、内存及 IndexedDB 缩略图缓存和 Canvas 2D 降级。详情弹窗打开时暂停底层卡牌绘制。
  - 物理 Rayleigh + Mie 大气散射与日落晨昏线、气旋云层与地表云影、解析多尺度撞击坑、欧罗巴冰裂隙、6 种多样化纤细行星环（天王星纤细环 / 暗淡尘埃环 / 双牧羊窄带环 / 经典土星环 / 洛希碎屑环 / 超级多环系）及双向阴影、3 漩涡坐标扭曲气态巨星、Voronoi 米粒对流恒星、多普勒增亮引力透镜黑洞。
  - **19 颗太阳系流体静力平衡天体真实贴图**（地球 Blue Marble + 真实云层/海面高光/夜面城市灯火、月球、水星、金星云层、火星、木星、土星、天王星、海王星、木卫一含火山夜光、木卫二、木卫三、木卫四、土卫六、土卫二、海卫一、冥王星、冥卫一、谷神星）。
  - **自由 3D 球面极地拖拽相机**：垂直拖拽直飞南北极上空，水平 360° 巡游昼夜半球，双击平滑复位。
- **多元地外生命与文明复杂度体系**
  - **10 种溶剂/极端生境**：液态水、冰下水-氨海、液态甲烷/乙烷海、超临界 CO₂ 海、液氮海、高空硫酸云、气态巨星云带、无液态干燥岩表、真空辐射生态、熔融硅酸盐岩浆层。
  - **7 种生化体系**：碳基-水溶、碳基-氮醇脂膜、硅基-硅氧烷、硼氮聚合物、硫铁矿化能自养、电磁等离子谐振态、后生物合成硅光文明。
  - **5 阶生命复杂度（L1–L5）**：单细胞 → 多细胞 → 复杂宏观生物圈 → 原生智慧生命 → 发达科技文明（含夜面城市光网 / 生物荧光 / 极光可视化）。
- **深度天体科学档案 & 沉浸式抽卡闭环**
  - 完整大气成分与气压、海洋成分与深度/覆盖率、恒星行星数与行星卫星数、人类空降生存测算、对数尺度透视对比器、实时着色器演化时间切片推演滑块。
  - 3D 金属卡包向右拖拽撕封口 + 体积光束 + 分层级揭示动效 + 星空卡背滑牌 / 十连巡天星阵 + 15 分钟轮换「星域市场」 + 交互式对数赫罗图 + 个人宇宙吉尼斯 8 项极值 + 22 项多阶天文奖杯 + 私人命名包 + 标本卡 PNG 导出。

## 开发与构建 / Development

```bash
npm install
npm run dev      # 本地开发
npm run test     # 运行 Vitest 单元测试
npm run build    # TypeScript 类型检查 + Vite 静态生产构建 (dist/)
npm run preview  # 本地预览生产产物
```

构建会校验 18 张封面。渲染代码、天体数据或贴图有变化时，构建脚本用本机 Chromium 或 Chrome 重新烘焙。可用 `CHROME_PATH` 指定浏览器，也可通过 `npx playwright-core install chromium` 安装测试浏览器。执行 `npm run bake:covers` 可强制重新生成，执行 `npm run build` 后可用 `npm run test:render` 验证封面、连续十连、跨刷新缓存和详情视口暂停恢复。

## 技术栈 / Tech Stack

Vite · React 18 · TypeScript · Tailwind CSS v4 · Zustand · WebGL2 (GLSL ES 3.00) · Web Audio API · Vitest
