-- Campañas creadas desde el panel de administrador: sin costo, mismo comportamiento en feed/live.
alter table public.live_ad_campaigns
  add column if not exists is_platform_promo boolean not null default false;

comment on column public.live_ad_campaigns.is_platform_promo is
  'true = promoción gratuita creada por admin; no se debita PocketCash; misma rotación y métricas que campañas normales.';

create index if not exists idx_live_ad_campaigns_platform_promo
  on public.live_ad_campaigns (is_platform_promo)
  where is_platform_promo = true;
