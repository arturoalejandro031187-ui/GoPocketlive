-- Unicidad de apodo (case-insensitive, sin @ inicial).
-- Ejecutar solo si no hay filas duplicadas; si falla, resolver duplicados en SQL o en dashboard antes.
-- La app ya valida duplicados en PUT /api/profile; este índice refuerza en BD.

create unique index if not exists profiles_nickname_lower_unique
  on public.profiles (lower(trim(both '@' from trim(coalesce(nickname, '')))))
  where trim(coalesce(nickname, '')) <> '';

comment on index public.profiles_nickname_lower_unique is
  'Nickname único por perfil (mismo nombre completo permitido en varios usuarios).';
