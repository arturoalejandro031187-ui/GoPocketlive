-- GoPocket-Live-Standalone: tabla public.live_ad_campaigns.
--
-- IMPORTANTE (Auth central ≠ proyecto Live):
-- El JWT trae user.id del proyecto donde el usuario inició sesión. Si Live es OTRO proyecto Supabase,
-- ese UUID NO existe en auth.users de Live → FK a auth.users(id) falla siempre al insertar.
-- En Live la referencia estable es public.profiles(id), creada/actualizada por ensureUserProfilesInAuthAndLive.
--
-- Si ya aplicaste una versión anterior con REFERENCES auth.users(id), este script la reemplaza.

alter table public.live_ad_campaigns
    drop constraint if exists live_ad_campaigns_advertiser_id_fkey;

alter table public.live_ad_campaigns
    add constraint live_ad_campaigns_advertiser_id_fkey
    foreign key (advertiser_id)
    references public.profiles (id)
    on delete restrict;
