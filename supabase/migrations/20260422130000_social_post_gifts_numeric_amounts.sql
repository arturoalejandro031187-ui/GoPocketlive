-- Montos con decimales (centavos) para comisión 13% + IVA sobre comisión en regalos de post.

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.social_post_gifts'::regclass
      AND contype = 'c'
  LOOP
    EXECUTE format('ALTER TABLE public.social_post_gifts DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE public.social_post_gifts
  ALTER COLUMN gross_coins TYPE numeric(14, 2) USING gross_coins::numeric,
  ALTER COLUMN platform_fee_coins TYPE numeric(14, 2) USING platform_fee_coins::numeric,
  ALTER COLUMN fee_iva_coins TYPE numeric(14, 2) USING fee_iva_coins::numeric,
  ALTER COLUMN recipient_net_coins TYPE numeric(14, 2) USING recipient_net_coins::numeric;

ALTER TABLE public.social_post_gifts
  ADD CONSTRAINT social_post_gifts_gross_positive CHECK (gross_coins > 0),
  ADD CONSTRAINT social_post_gifts_fees_nonneg CHECK (
    platform_fee_coins >= 0 AND fee_iva_coins >= 0 AND recipient_net_coins >= 0
  ),
  ADD CONSTRAINT social_post_gifts_split_sum CHECK (
    abs((recipient_net_coins + platform_fee_coins + fee_iva_coins) - gross_coins) <= 0.01
  );
