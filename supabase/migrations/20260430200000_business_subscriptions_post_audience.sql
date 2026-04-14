-- Suscripciones PocketCash al muro de empresa + audiencia de posts (solo negocio)

-- ── 1. Columnas en business_profiles ─────────────────────────────
ALTER TABLE public.business_profiles
    ADD COLUMN IF NOT EXISTS subscription_enabled boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS subscription_benefits text,
    ADD COLUMN IF NOT EXISTS subscription_price_daily numeric(12, 2),
    ADD COLUMN IF NOT EXISTS subscription_price_weekly numeric(12, 2),
    ADD COLUMN IF NOT EXISTS subscription_price_monthly numeric(12, 2),
    ADD COLUMN IF NOT EXISTS subscription_price_six_months numeric(12, 2);

COMMENT ON COLUMN public.business_profiles.subscription_enabled IS 'Si true, el negocio puede cobrar suscripciones PocketCash al muro.';
COMMENT ON COLUMN public.business_profiles.subscription_benefits IS 'Texto de beneficios para suscriptores (mostrar en /negocio).';
COMMENT ON COLUMN public.business_profiles.subscription_price_daily IS 'Precio MXN periodo 1 día; NULL = no ofrecido.';
COMMENT ON COLUMN public.business_profiles.subscription_price_weekly IS 'Precio MXN periodo 1 semana; NULL = no ofrecido.';
COMMENT ON COLUMN public.business_profiles.subscription_price_monthly IS 'Precio MXN periodo 1 mes; NULL = no ofrecido.';
COMMENT ON COLUMN public.business_profiles.subscription_price_six_months IS 'Precio MXN periodo 6 meses; NULL = no ofrecido.';

-- ── 2. Suscripciones activas ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.business_profile_subscriptions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_profile_id uuid NOT NULL REFERENCES public.business_profiles (id) ON DELETE CASCADE,
    subscriber_user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
    plan_interval text NOT NULL CHECK (plan_interval IN ('daily', 'weekly', 'monthly', 'six_months')),
    gross_mxn numeric(12, 2) NOT NULL,
    platform_fee_mxn numeric(12, 2) NOT NULL DEFAULT 0,
    fee_iva_mxn numeric(12, 2) NOT NULL DEFAULT 0,
    net_to_creator_mxn numeric(12, 2) NOT NULL DEFAULT 0,
    starts_at timestamptz NOT NULL DEFAULT now(),
    ends_at timestamptz NOT NULL,
    status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'cancelled')),
    ledger_ref text,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Un solo "active" por par negocio+suscriptor
CREATE UNIQUE INDEX IF NOT EXISTS business_profile_subscriptions_one_active_idx
    ON public.business_profile_subscriptions (business_profile_id, subscriber_user_id)
    WHERE status = 'active';

CREATE INDEX IF NOT EXISTS business_profile_subscriptions_subscriber_idx
    ON public.business_profile_subscriptions (subscriber_user_id, status, ends_at DESC);

CREATE INDEX IF NOT EXISTS business_profile_subscriptions_business_idx
    ON public.business_profile_subscriptions (business_profile_id, status, ends_at DESC);

ALTER TABLE public.business_profile_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "business_subscriptions_select_own" ON public.business_profile_subscriptions;
CREATE POLICY "business_subscriptions_select_own"
    ON public.business_profile_subscriptions FOR SELECT
    USING (auth.uid() = subscriber_user_id);

-- ── 3. Audiencia de posts (solo aplica si business_profile_id IS NOT NULL) ──
ALTER TABLE public.social_posts
    ADD COLUMN IF NOT EXISTS post_audience text NOT NULL DEFAULT 'public'
    CHECK (post_audience IN ('public', 'followers', 'subscribers'));

COMMENT ON COLUMN public.social_posts.post_audience IS 'Negocio: public=todos; followers=quien sigue al owner en social_follows; subscribers=suscriptores activos al business_profile_id.';

CREATE INDEX IF NOT EXISTS social_posts_business_audience_idx
    ON public.social_posts (business_profile_id, post_audience, created_at DESC)
    WHERE business_profile_id IS NOT NULL;
