-- Migración: Sistema de Suscripciones Mensuales para Almacén de Video
-- Reglas de negocio:
--   * Cada compra crea una fila con expires_at = created_at + 30 días
--   * Las suscripciones activas (expires_at > now()) se ACUMULAN sumando sus quota_bytes
--   * Al vencer, SOLO se bloquean nuevas subidas — los archivos existentes NO se borran
--   * La cuota mínima garantizada es siempre 100 MB (cuota gratuita base)

-- ─────────────────────────────────────────────
-- 1. Tabla de historial de suscripciones
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.user_video_subscriptions (
    id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid        NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
    plan_id      text        NOT NULL,
    plan_name    text        NOT NULL,
    quota_bytes  bigint      NOT NULL,
    price_mxn    integer     NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    expires_at   timestamptz NOT NULL DEFAULT (now() + INTERVAL '30 days'),
    tx_ref       text        UNIQUE,
    CONSTRAINT user_video_subscriptions_quota_positive CHECK (quota_bytes > 0),
    CONSTRAINT user_video_subscriptions_price_positive CHECK (price_mxn > 0)
);

CREATE INDEX IF NOT EXISTS user_video_subscriptions_user_id_expires_idx
    ON public.user_video_subscriptions (user_id, expires_at DESC);

ALTER TABLE public.user_video_subscriptions ENABLE ROW LEVEL SECURITY;

-- Solo el backend (service_role) puede leer/escribir
COMMENT ON TABLE public.user_video_subscriptions IS
    'Historial de suscripciones mensuales de almacenamiento R2. Cada fila caduca a los 30 días.';

-- ─────────────────────────────────────────────
-- 2. RPC: Registrar una nueva suscripción y refrescar la cuota
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.storage_video_purchase_plan(
    p_user_id    uuid,
    p_plan_id    text,
    p_plan_name  text,
    p_quota_bytes bigint,
    p_price_mxn  integer,
    p_tx_ref     text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_sub_id     uuid;
    v_new_quota  bigint;
    v_used       bigint;
    v_free_base  bigint := 100 * 1024 * 1024;  -- 100 MB
BEGIN
    -- Validaciones básicas
    IF p_quota_bytes IS NULL OR p_quota_bytes <= 0 THEN
        RETURN jsonb_build_object('ok', false, 'error', 'invalid_quota');
    END IF;
    IF p_price_mxn IS NULL OR p_price_mxn <= 0 THEN
        RETURN jsonb_build_object('ok', false, 'error', 'invalid_price');
    END IF;

    -- Insertar la suscripción con vencimiento a 30 días
    INSERT INTO public.user_video_subscriptions
        (user_id, plan_id, plan_name, quota_bytes, price_mxn, tx_ref)
    VALUES
        (p_user_id, p_plan_id, p_plan_name, p_quota_bytes, p_price_mxn, p_tx_ref)
    RETURNING id INTO v_sub_id;

    -- Asegurar que exista la fila de cuota
    INSERT INTO public.user_video_storage (user_id, quota_bytes, used_bytes)
    VALUES (p_user_id, v_free_base, 0)
    ON CONFLICT (user_id) DO NOTHING;

    -- Recalcular cuota total: 100 MB base + suma de suscripciones activas
    SELECT v_free_base + COALESCE(SUM(s.quota_bytes), 0)
    INTO v_new_quota
    FROM public.user_video_subscriptions s
    WHERE s.user_id = p_user_id
      AND s.expires_at > now();

    -- Actualizar user_video_storage con la nueva cuota acumulada
    UPDATE public.user_video_storage
    SET quota_bytes = v_new_quota,
        updated_at  = now()
    WHERE user_id = p_user_id
    RETURNING used_bytes INTO v_used;

    RETURN jsonb_build_object(
        'ok',           true,
        'subscription_id', v_sub_id,
        'quota_bytes',  v_new_quota,
        'used_bytes',   v_used
    );
END;
$$;

REVOKE ALL ON FUNCTION public.storage_video_purchase_plan(uuid, text, text, bigint, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.storage_video_purchase_plan(uuid, text, text, bigint, integer, text) TO service_role;

-- ─────────────────────────────────────────────
-- 3. RPC: Refrescar la cuota (llamado silencioso al entrar al panel)
--    Suma cuota base + suscripciones activas. NO borra nada.
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.storage_video_refresh_quota(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_new_quota  bigint;
    v_used       bigint := 0;
    v_free_base  bigint := 100 * 1024 * 1024;
BEGIN
    -- Asegurar que exista la fila de cuota
    INSERT INTO public.user_video_storage (user_id, quota_bytes, used_bytes)
    VALUES (p_user_id, v_free_base, 0)
    ON CONFLICT (user_id) DO NOTHING;

    -- Calcular cuota real: 100 MB + suscripciones vigentes acumuladas
    SELECT v_free_base + COALESCE(SUM(s.quota_bytes), 0)
    INTO v_new_quota
    FROM public.user_video_subscriptions s
    WHERE s.user_id = p_user_id
      AND s.expires_at > now();

    -- Actualizar la cuota sin tocar used_bytes
    UPDATE public.user_video_storage
    SET quota_bytes = v_new_quota,
        updated_at  = now()
    WHERE user_id = p_user_id
    RETURNING used_bytes INTO v_used;

    RETURN jsonb_build_object(
        'ok',          true,
        'quota_bytes', v_new_quota,
        'used_bytes',  COALESCE(v_used, 0)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.storage_video_refresh_quota(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.storage_video_refresh_quota(uuid) TO service_role;
