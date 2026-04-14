-- business_profiles.owner_id: debe referenciar public.profiles(id), no auth.users(id).
--
-- Si Live es un proyecto Supabase distinto al de Auth central, el UUID del JWT no existe en
-- auth.users de Live → INSERT en business_profiles falla con business_profiles_owner_id_fkey.
-- La app ya hace espejo en public.profiles (ensureUserProfilesInAuthAndLive).
--
-- Ejecutar este script en el SQL Editor del proyecto LIVE (no solo en Auth).

alter table public.business_profiles
    drop constraint if exists business_profiles_owner_id_fkey;

alter table public.business_profiles
    add constraint business_profiles_owner_id_fkey
    foreign key (owner_id)
    references public.profiles (id)
    on delete restrict;
