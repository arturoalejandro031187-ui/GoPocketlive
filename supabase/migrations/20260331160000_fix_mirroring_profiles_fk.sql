-- Espejo de perfiles desde Auth central: quitar FK a auth.users local si existe
do $$
begin
  if exists (
    select 1 from information_schema.table_constraints
    where constraint_schema = 'public'
      and constraint_name = 'profiles_id_fkey'
      and table_name = 'profiles'
  ) then
    alter table public.profiles drop constraint profiles_id_fkey;
    raise notice 'Dropped profiles_id_fkey';
  end if;
end $$;
