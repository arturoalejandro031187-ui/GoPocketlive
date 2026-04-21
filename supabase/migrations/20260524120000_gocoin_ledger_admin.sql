-- Libro de auditoría GoCoins + RPCs para ajustes y reversos desde administración.

CREATE TABLE IF NOT EXISTS public.gocoin_ledger_entries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
    delta bigint NOT NULL,
    balance_after bigint NOT NULL,
    entry_type text NOT NULL,
    ref_table text,
    ref_id uuid,
    counterparty_user_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
    admin_user_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
    note text,
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    reversed_entry_id uuid REFERENCES public.gocoin_ledger_entries (id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now (),
    CONSTRAINT gocoin_ledger_entry_type_len CHECK (
        char_length(entry_type) >= 1
        AND char_length(entry_type) <= 64
    )
);

CREATE INDEX IF NOT EXISTS gocoin_ledger_entries_user_created_idx ON public.gocoin_ledger_entries (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS gocoin_ledger_entries_reversed_of_idx ON public.gocoin_ledger_entries (reversed_entry_id)
WHERE
    reversed_entry_id IS NOT NULL;

COMMENT ON TABLE public.gocoin_ledger_entries IS 'Auditoría: ajustes admin y reversos. Regalos P2P siguen en social_post_gifts; combinar en API de informes.';

ALTER TABLE public.gocoin_ledger_entries ENABLE ROW LEVEL SECURITY;

-- Ajuste manual (acredita o descuenta) con registro atómico.
CREATE OR REPLACE FUNCTION public.gocoin_admin_adjust (
    p_user_id uuid,
    p_delta bigint,
    p_admin_id uuid,
    p_note text
) RETURNS TABLE (
    out_entry_id uuid,
    out_balance bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_new bigint;
    v_id uuid;
BEGIN
    IF p_delta = 0 THEN
        RAISE EXCEPTION 'INVALID_DELTA' USING ERRCODE = '23514';
    END IF;

    v_new := public.gocoin_apply_delta (p_user_id, p_delta);

    INSERT INTO public.gocoin_ledger_entries (
        user_id,
        delta,
        balance_after,
        entry_type,
        admin_user_id,
        note
    ) VALUES (
        p_user_id,
        p_delta,
        v_new,
        'admin_adjustment',
        p_admin_id,
        NULLIF (trim(p_note), '')
    )
RETURNING
    id INTO v_id;

RETURN QUERY
SELECT
    v_id,
    v_new;
END;
$$;

REVOKE ALL ON FUNCTION public.gocoin_admin_adjust (uuid, bigint, uuid, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.gocoin_admin_adjust (uuid, bigint, uuid, text) TO service_role;

-- Revierte una fila del libro (aplica -delta del movimiento original).
CREATE OR REPLACE FUNCTION public.gocoin_admin_reverse_entry (
    p_entry_id uuid,
    p_admin_id uuid,
    p_note text
) RETURNS TABLE (
    out_entry_id uuid,
    out_balance bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    orig public.gocoin_ledger_entries%ROWTYPE;
    v_new bigint;
    v_id uuid;
BEGIN
    SELECT
        * INTO orig
    FROM
        public.gocoin_ledger_entries
    WHERE
        id = p_entry_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'ENTRY_NOT_FOUND' USING ERRCODE = '23514';
    END IF;

    IF EXISTS (
        SELECT
            1
        FROM
            public.gocoin_ledger_entries e
        WHERE
            e.reversed_entry_id = p_entry_id
    ) THEN
        RAISE EXCEPTION 'ALREADY_REVERSED' USING ERRCODE = '23514';
    END IF;

    v_new := public.gocoin_apply_delta (orig.user_id, - orig.delta);

    INSERT INTO public.gocoin_ledger_entries (
        user_id,
        delta,
        balance_after,
        entry_type,
        admin_user_id,
        note,
        reversed_entry_id
    ) VALUES (
        orig.user_id,
        - orig.delta,
        v_new,
        'admin_reversal',
        p_admin_id,
        NULLIF (trim(p_note), ''),
        p_entry_id
    )
RETURNING
    id INTO v_id;

RETURN QUERY
SELECT
    v_id,
    v_new;
END;
$$;

REVOKE ALL ON FUNCTION public.gocoin_admin_reverse_entry (uuid, uuid, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.gocoin_admin_reverse_entry (uuid, uuid, text) TO service_role;
