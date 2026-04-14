-- Ejecutar en el proyecto Supabase CENTRAL (marketplace / auth principal), no en Live.
-- Error típico: "value too long for type character varying(10)" al guardar nickname.
alter table public.profiles alter column nickname type text using nickname::text;
