-- ═══════════════════════════════════════════════════════════════════════════════
-- GoPocket Live — Ads System v2 Migration (ADDITIVE ONLY)
-- Run this in Supabase SQL Editor
-- ═══════════════════════════════════════════════════════════════════════════════

-- ── Nuevas columnas en live_ad_campaigns ────────────────────────────────────
ALTER TABLE live_ad_campaigns ADD COLUMN IF NOT EXISTS advertiser_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE live_ad_campaigns ADD COLUMN IF NOT EXISTS caption TEXT;
ALTER TABLE live_ad_campaigns ADD COLUMN IF NOT EXISTS objective TEXT DEFAULT 'impressions';
  -- 'impressions' | 'clicks' | 'profile_traffic' | 'messages' | 'reactions'
ALTER TABLE live_ad_campaigns ADD COLUMN IF NOT EXISTS approval_status TEXT DEFAULT 'pending';
  -- 'pending' | 'approved' | 'rejected' | 'needs_revision'
ALTER TABLE live_ad_campaigns ADD COLUMN IF NOT EXISTS admin_note TEXT;
ALTER TABLE live_ad_campaigns ADD COLUMN IF NOT EXISTS budget_mxn NUMERIC(10,2) DEFAULT 0;
ALTER TABLE live_ad_campaigns ADD COLUMN IF NOT EXISTS budget_spent NUMERIC(10,2) DEFAULT 0;
ALTER TABLE live_ad_campaigns ADD COLUMN IF NOT EXISTS billing_model TEXT DEFAULT 'fixed';
  -- 'fixed' (Opción B: paga al crear) | 'per_impression' (Opción A: descuenta por aparición)
ALTER TABLE live_ad_campaigns ADD COLUMN IF NOT EXISTS cost_per_impression NUMERIC(8,4) DEFAULT 0.05;
ALTER TABLE live_ad_campaigns ADD COLUMN IF NOT EXISTS show_in_feed BOOLEAN DEFAULT true;
ALTER TABLE live_ad_campaigns ADD COLUMN IF NOT EXISTS show_in_live_sidebar BOOLEAN DEFAULT true;
ALTER TABLE live_ad_campaigns ADD COLUMN IF NOT EXISTS suggested_budget NUMERIC(10,2);

-- ── Tabla de configuración global de publicidad (fila única, id=1) ─────────
CREATE TABLE IF NOT EXISTS live_ads_config (
  id             INT PRIMARY KEY DEFAULT 1,
  auto_approve   BOOLEAN DEFAULT false,
  billing_model  TEXT DEFAULT 'fixed',   -- 'fixed' | 'per_impression'
  cpi            NUMERIC(8,4) DEFAULT 0.05,  -- cost per impression en MXN
  updated_at     TIMESTAMPTZ DEFAULT NOW()
);
INSERT INTO live_ads_config(id, auto_approve, billing_model, cpi)
  VALUES (1, false, 'fixed', 0.05)
  ON CONFLICT(id) DO NOTHING;

-- ── Índices útiles ───────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_live_ad_campaigns_status   ON live_ad_campaigns(approval_status);
CREATE INDEX IF NOT EXISTS idx_live_ad_campaigns_active   ON live_ad_campaigns(is_active);
CREATE INDEX IF NOT EXISTS idx_live_ad_campaigns_adv      ON live_ad_campaigns(advertiser_id);
