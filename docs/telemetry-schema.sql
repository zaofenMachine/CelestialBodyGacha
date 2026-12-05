-- Phase-2 Cloudflare D1 schema for One in 10^24 (《10²⁴ 分之一》)
-- Matches client TelemetryBatchPayload (schemaVersion = 1) in src/telemetry/types.ts.
-- Designed for 60s client-aggregated batches with idempotent batchId deduplication
-- and date + visitor composite indexes to avoid full-table scans in dashboard queries.

PRAGMA foreign_keys = ON;

-- 1. Idempotency guard (prune rows older than 14 days via scheduled Worker cron)
CREATE TABLE IF NOT EXISTS ingested_batches (
  batch_id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL,
  day_utc TEXT NOT NULL,
  received_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ingested_batches_day ON ingested_batches (day_utc);

-- 2. Visitor cohort anchor table (one row per anonymous UUID)
CREATE TABLE IF NOT EXISTS visitors (
  visitor_id TEXT PRIMARY KEY,
  first_day_utc TEXT NOT NULL,
  first_seen_at INTEGER NOT NULL,
  last_day_utc TEXT NOT NULL,
  last_seen_at INTEGER NOT NULL,
  first_version TEXT NOT NULL,
  last_version TEXT NOT NULL,
  language TEXT NOT NULL,
  device_class TEXT NOT NULL,
  acquisition_source TEXT NOT NULL,
  referral_code TEXT,
  idle_interest TEXT NOT NULL DEFAULT 'none'
);
CREATE INDEX IF NOT EXISTS idx_visitors_cohort_day ON visitors (first_day_utc, acquisition_source, device_class);
CREATE INDEX IF NOT EXISTS idx_visitors_last_day ON visitors (last_day_utc);
CREATE INDEX IF NOT EXISTS idx_visitors_referral ON visitors (referral_code) WHERE referral_code IS NOT NULL;

-- 3. Daily per-visitor aggregated gameplay & engagement rollup
-- Upserted once per 60s batch (one single indexed write per visitor-day)
CREATE TABLE IF NOT EXISTS daily_visitor_activity (
  day_utc TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  app_version TEXT NOT NULL,
  language TEXT NOT NULL,
  device_class TEXT NOT NULL,
  acquisition_source TEXT NOT NULL,
  sessions_count INTEGER NOT NULL DEFAULT 0,
  last_session_id TEXT,
  active_foreground_ms INTEGER NOT NULL DEFAULT 0,
  background_idle_ms INTEGER NOT NULL DEFAULT 0,
  pulls_total INTEGER NOT NULL DEFAULT 0,
  pulls_manual INTEGER NOT NULL DEFAULT 0,
  pulls_auto INTEGER NOT NULL DEFAULT 0,
  pulls_procedural INTEGER NOT NULL DEFAULT 0,
  pulls_real INTEGER NOT NULL DEFAULT 0,
  pulls_fictional INTEGER NOT NULL DEFAULT 0,
  rarity_n INTEGER NOT NULL DEFAULT 0,
  rarity_r INTEGER NOT NULL DEFAULT 0,
  rarity_sr INTEGER NOT NULL DEFAULT 0,
  rarity_ssr INTEGER NOT NULL DEFAULT 0,
  rarity_ur INTEGER NOT NULL DEFAULT 0,
  dossier_views INTEGER NOT NULL DEFAULT 0,
  life_dossier_views INTEGER NOT NULL DEFAULT 0,
  timeline_interactions INTEGER NOT NULL DEFAULT 0,
  favorites_added INTEGER NOT NULL DEFAULT 0,
  favorites_removed INTEGER NOT NULL DEFAULT 0,
  shares INTEGER NOT NULL DEFAULT 0,
  png_exports INTEGER NOT NULL DEFAULT 0,
  share_imports INTEGER NOT NULL DEFAULT 0,
  market_claims INTEGER NOT NULL DEFAULT 0,
  chests_claimed INTEGER NOT NULL DEFAULT 0,
  fictional_packs_acquired INTEGER NOT NULL DEFAULT 0,
  fictional_packs_opened INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day_utc, visitor_id)
);
CREATE INDEX IF NOT EXISTS idx_dva_day_dims ON daily_visitor_activity (day_utc, app_version, device_class, acquisition_source);
CREATE INDEX IF NOT EXISTS idx_dva_visitor_day ON daily_visitor_activity (visitor_id, day_utc);

-- 4. Daily dimension breakdown for packs, categories, life complexity, solvents & fictional IDs
CREATE TABLE IF NOT EXISTS daily_metric_buckets (
  day_utc TEXT NOT NULL,
  app_version TEXT NOT NULL,
  device_class TEXT NOT NULL,
  acquisition_source TEXT NOT NULL,
  metric_group TEXT NOT NULL, -- 'pack' | 'category' | 'life_complexity' | 'solvent' | 'fictional_id'
  metric_key TEXT NOT NULL,
  count_sum INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day_utc, app_version, device_class, acquisition_source, metric_group, metric_key)
);
CREATE INDEX IF NOT EXISTS idx_dmb_group_day ON daily_metric_buckets (metric_group, day_utc);

-- 5. Daily rendering performance & stability rollup by device & app version
CREATE TABLE IF NOT EXISTS daily_perf_stats (
  day_utc TEXT NOT NULL,
  app_version TEXT NOT NULL,
  device_class TEXT NOT NULL,
  tti_sum_ms REAL NOT NULL DEFAULT 0,
  tti_samples INTEGER NOT NULL DEFAULT 0,
  shader_compile_sum_ms REAL NOT NULL DEFAULT 0,
  shader_compile_samples INTEGER NOT NULL DEFAULT 0,
  fps_sum REAL NOT NULL DEFAULT 0,
  fps_samples INTEGER NOT NULL DEFAULT 0,
  render_errors INTEGER NOT NULL DEFAULT 0,
  webgl_context_lost INTEGER NOT NULL DEFAULT 0,
  batches_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day_utc, app_version, device_class)
);
CREATE INDEX IF NOT EXISTS idx_dps_day_ver ON daily_perf_stats (day_utc, app_version);
