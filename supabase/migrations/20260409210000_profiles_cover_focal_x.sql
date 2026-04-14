-- Encuadre horizontal de la portada (object-position). 0 = izquierda, 0.5 = centro, 1 = derecha.
alter table public.profiles
  add column if not exists cover_focal_x double precision default 0.5;

comment on column public.profiles.cover_focal_x is
  'Encuadre horizontal portada: 0 izquierda, 0.5 centro, 1 derecha (mapea a object-position X%).';

alter table public.profiles drop constraint if exists profiles_cover_focal_x_check;
alter table public.profiles add constraint profiles_cover_focal_x_check
  check (cover_focal_x is null or (cover_focal_x >= 0 and cover_focal_x <= 1));
