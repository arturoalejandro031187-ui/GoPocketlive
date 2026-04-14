-- Encuadre vertical de la portada (object-position). 0 = zona superior, 0.5 = centro, 1 = inferior.
alter table public.profiles
  add column if not exists cover_focal_y double precision default 0.5;

comment on column public.profiles.cover_focal_y is
  'Encuadre vertical portada: 0 arriba, 0.5 centro, 1 abajo (mapea a object-position center Y%).';

alter table public.profiles drop constraint if exists profiles_cover_focal_y_check;
alter table public.profiles add constraint profiles_cover_focal_y_check
  check (cover_focal_y is null or (cover_focal_y >= 0 and cover_focal_y <= 1));
