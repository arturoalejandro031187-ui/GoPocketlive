-- Color del anillo alrededor del avatar (estilo historias / perfil). Valores: blue | pink | purple.
alter table public.profiles
  add column if not exists avatar_ring_color text default 'blue';

comment on column public.profiles.avatar_ring_color is
  'Color del borde circular del avatar en la app (blue, pink o purple).';
