-- Última vez que el usuario cambió el apodo (cooldown entre cambios).
alter table public.profiles
  add column if not exists nickname_changed_at timestamptz;

comment on column public.profiles.nickname_changed_at is
  'Marca de tiempo del último cambio de apodo; se usa para permitir un nuevo cambio solo cada 15 días.';
