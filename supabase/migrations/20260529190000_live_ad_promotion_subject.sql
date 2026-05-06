-- Tipos de promoción enlazados a entidades (canal, post, video, negocio) además del creativo con imagen propia.
alter table public.live_ad_campaigns
  add column if not exists promotion_subject text not null default 'creative';

alter table public.live_ad_campaigns
  add column if not exists promotion_ref text null;

comment on column public.live_ad_campaigns.promotion_subject is
  'creative | channel | social_post | channel_video | business — origen del creativo para la campaña.';
comment on column public.live_ad_campaigns.promotion_ref is
  'UUID (o handle en business) de la entidad promocionada; null si promotion_subject=creative.';

create index if not exists idx_live_ad_campaigns_promotion_ref
  on public.live_ad_campaigns (promotion_subject, promotion_ref)
  where promotion_ref is not null;
