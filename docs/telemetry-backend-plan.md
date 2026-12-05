# 《10²⁴ 分之一》遥测与运营统计二期接入方案（Cloudflare Workers + D1）

当前项目默认以 **100% 纯前端静态托管模式**运行：客户端已完成匿名访客 UUID、双备份本地存档、60 秒聚合缓冲器和统一 `TelemetryClient` 接口，**默认不发任何网络请求**。当后续有真实用户量并决定接入后端时，只需部署一个轻量的 Cloudflare Worker + D1 并配置前端环境变量即可无缝切换。

---

## 1. 客户端已就绪的能力（Phase 1）

- **匿名访客标识 (`src/telemetry/identity.ts`)**：
  - 独立持久化 `one_in_10e24_visitor_v1`（UUID v4 + `firstSeenAt` + `acquisitionSource` + `referralCode`），同时内嵌到玩家存档 `one_in_10e24_save_v1` 中。
  - 玩家清空存档重玩时仍保留设备级匿名 UUID；玩家通过 JSON 导出/导入跨设备迁移存档时同步携带原 UUID。
  - 自动解析 `?code=` / `?share=` / `?utm_source=` / `?ref=` 与 `document.referrer` 实现分享链接与推广渠道归因。
- **双槽本地存档保护 (`src/store/gameStore.ts`)**：
  - 每次覆盖主存档前先将上一份校验通过的存档写入 `one_in_10e24_save_v1_backup`，若主存档异常损坏则自动从备份恢复。
- **解耦遥测 SDK (`src/telemetry/`)**：
  - `mode = 'local'`（默认）：零网络请求，本地按 UTC 日期保留最近 60 天聚合摘要与 30 条最近批次，可在「天体图鉴 → 档案与数据」面板查看、开关、或导出 JSON / CSV。
  - `mode = 'remote'`：构建时配置 `VITE_TELEMETRY_ENDPOINT=https://<your-worker>/v1/telemetry/batch` 自动启用。每 **60 秒**（后台降频至 **5 分钟**）批量提交 1 次聚合批次；切后台/关页通过 `visibilitychange` + `pagehide` + `navigator.sendBeacon`（回退 `fetch keepalive`）送出尾批。
  - 内置上限 24 批的离线重试队列与唯一 `batchId` 幂等键，**任意网络错误/限流/额度耗尽均静默吞错，绝不影响正常游玩**。
  - 构建期配置 `VITE_TELEMETRY_DISABLED=true` 或玩家在前端关闭开关，即可彻底停用采集。

---

## 2. 托管环境与 D1 兼容性评估

| 托管方式 | 纯前端静态运行 | 原生绑定 Cloudflare D1 | 推荐接法 |
|---|---|---|---|
| **ChatGPT Site / 静态托管** | ✅ 完美支持（当前默认 `local` 模式零报错） | ❌ 静态站点沙箱本身不直接暴露 Cloudflare D1 绑定 | 前端继续部署在 ChatGPT Site / GitHub Pages，通过 `VITE_TELEMETRY_ENDPOINT` 跨域 POST 到独立的 Cloudflare Worker + D1（已内置 `mode: 'cors', credentials: 'omit'`） |
| **Cloudflare Pages + Functions + D1** | ✅ 完美支持 | ✅ 同源原生 `env.DB` 绑定，零跨域开销 | 一站式托管前端、`/v1/telemetry/batch` 上报接口与独立 `/admin` 运营后台（配合 Cloudflare Access 或 Bearer Token 鉴权） |

---

## 3. 二期接入接口契约与数据库设计

数据库 DDL 见同目录 [`telemetry-schema.sql`](./telemetry-schema.sql)。

- **上报入口**：`POST /v1/telemetry/batch`，请求体直接对应 [`src/telemetry/types.ts`](../src/telemetry/types.ts) 中的 `TelemetryBatchPayload`。
- **服务端幂等流程**（单次 D1 `db.batch([...])` 事务）：
  1. `INSERT OR IGNORE INTO ingested_batches (batch_id, visitor_id, day_utc, received_at) VALUES (?, ?, ?, ?)`；若 `changes === 0` 则直接返回 `200` / `409`，跳过后续写入。
  2. `INSERT INTO visitors ... ON CONFLICT(visitor_id) DO UPDATE ...`（更新 `last_day_utc`、`last_seen_at`、`last_version`、若携带 `feedback.idleEditionInterest` 则更新 `idle_interest`）。
  3. `INSERT INTO daily_visitor_activity ... ON CONFLICT(day_utc, visitor_id) DO UPDATE SET ...`（累加本次 60s 窗口的时长、抽卡数、稀有度、详情/收藏/分享/幻想包指标）。
  4. 按需 upsert `daily_metric_buckets`（仅写入本批次非零桶）与 `daily_perf_stats`（累加 TTI、Shader 编译耗时、FPS 样本、渲染错误与 Context Lost 计数）。
- **原始数据保留与归档策略**：
  - `ingested_batches` 仅用于防重放去重，通过 Worker Cron 每日清理 **14 天前**记录。
  - `daily_visitor_activity` 保留 **90–180 天**用于精确 D30 留存和转化分析，超期按月归档导出至 R2（JSON/Parquet/CSV）后再清理。
  - `daily_metric_buckets` 与 `daily_perf_stats` 体积微小，可永久保留。

---

## 4. 运营后台 Dashboard 指标与查询映射（10 项全覆盖）

建议独立路由 `/admin`（仅管理员凭 `Authorization: Bearer <ADMIN_TOKEN>` 或 Cloudflare Zero Trust Access 访问），所有查询仅扫描带 `day_utc` 前缀的索引：

1. **DAU / WAU / MAU / 新增 / 会话**：基于 `daily_visitor_activity (day_utc, visitor_id)` 与 `visitors (first_day_utc)` 聚合。
2. **D1 / D3 / D7 / D30 Cohort 留存**：`visitors v JOIN daily_visitor_activity a ON a.visitor_id = v.visitor_id AND julianday(a.day_utc) - julianday(v.first_day_utc) IN (1, 3, 7, 30)`。
3. **人均游玩时长 / 挂机时长 / 抽卡次数**：`AVG(active_foreground_ms)`, `AVG(background_idle_ms)`, `AVG(pulls_total)`。
4. **原创 / 现实 / 幻想卡池参与率与收藏率**：统计 `pulls_procedural > 0`、`pulls_real > 0`、`pulls_fictional > 0` 访客占比，以及 `favorites_added / NULLIF(pulls_total, 0)`。
5. **生命详情与时间轴使用率**：`life_dossier_views / NULLIF(dossier_views, 0)` 与 `timeline_interactions > 0` 访客占比。
6. **幻想包玩家向原创卡池转化**：统计 `fictional_packs_opened > 0` 且同日或次日 `pulls_procedural > 0` 的访客占比。
7. **分享及分享链接拉新**：`SUM(shares + png_exports)` 与 `visitors WHERE acquisition_source = 'share_link'` 的新增数及留存。
8. **按设备/版本的性能与错误率**：`daily_perf_stats` 分组计算平均 TTI、Shader 编译耗时、FPS 及 `(render_errors + webgl_context_lost) / NULLIF(batches_count, 0)`。
9. **多维筛选**：所有汇总表均含 `(day_utc, app_version, device_class, acquisition_source)` 索引列。
10. **CSV / JSON 导出**：`/v1/admin/export?format=csv|json&from=...&to=...` 流式输出查询结果。

---

## 5. 请求量、D1 写入量与免费额度预估

假设单名活跃玩家日均在线 **15 分钟**（前台 10 分钟 + 后台挂机 5 分钟）：
- 前台 60 秒 1 批 ≈ 10 次请求，后台 5 分钟 1 批 ≈ 1 次请求，离页 1 次 beacon ≈ **12 次请求 / 活跃玩家 / 天**（**绝不会按抽卡次数发请求**，即使玩家 10 分钟抽 300 张卡，仍仅 10 次上报）。
- 每批次写入：`ingested_batches` 1 行 + `visitors` 1 行 + `daily_visitor_activity` 1 行 + `daily_perf_stats` 1 行 + 活跃 `daily_metric_buckets` 约 6 行 ≈ **10 行写入 / 批次**（约 120 行写入 / 活跃玩家 / 天）。

| 规模（DAU） | 日请求量 | Workers 免费额度（100,000 次/天） | 日 D1 写入行数 | D1 免费额度（100,000 行写/天） | 结论 |
|---|---:|---:|---:|---:|---|
| **100 DAU** | ~1,200 | 1.2% | ~12,000 | 12% | 免费版极宽松 |
| **500 DAU** | ~6,000 | 6.0% | ~60,000 | 60% | 免费版稳稳够用 |
| **1,000 DAU** | ~12,000 | 12.0% | ~120,000 | 超出免费写额度（Workers Paid \$5/月含 5000 万行写） | 将前台聚合改为 **120 秒** 或升 \$5/月 Paid 即可轻松覆盖到 10 万+ DAU |
| **10,000 DAU** | ~120,000 | 需 Workers Paid（\$5/月含 1000 万次/月） | ~1,200,000（60s）或 ~600,000（120s） | 远低于 Paid 5000 万行/月 | 总账单约 **\$5/月** |
