-- ═══════════════════════════════════════════════════════════════════════════════
-- Verificación READ-ONLY — proyecto Supabase CENTRAL (Auth / marketplace)
-- Pegar en SQL Editor y ejecutar. No modifica datos.
-- ═══════════════════════════════════════════════════════════════════════════════

-- 1) Tipo de columna nickname (debe ser text o varchar suficientemente largo)
select
  column_name,
  data_type,
  character_maximum_length
from information_schema.columns
where table_schema = 'public'
  and table_name = 'profiles'
  and column_name = 'nickname';

-- 2) Tablas críticas del marketplace / API central (existen = OK)
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_type = 'BASE TABLE'
  and table_name in (
    'profiles',
    'event_questions',
    'admin_users',
    'app_settings'
  )
order by table_name;

-- 3) Si existe event_questions: columnas mínimas
select column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'event_questions'
order by ordinal_position;

-- 4) Conteo aproximado de perfiles (solo número; no lista datos)
select count(*)::bigint as total_profiles from public.profiles;
