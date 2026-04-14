-- Paridad con proyecto central: UI y APIs usan profiles.nickname
alter table public.profiles add column if not exists nickname text;

comment on column public.profiles.nickname is 'Alias visible; espejo del perfil central cuando aplica';
