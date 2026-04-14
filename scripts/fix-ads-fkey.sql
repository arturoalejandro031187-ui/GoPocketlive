-- ═══════════════════════════════════════════════════════════════════════════════
-- GoPocket Live — Fix advertiser_id foreign key en live_ad_campaigns
-- El constraint debe apuntar a auth.users, NO a profiles
-- Ejecutar en: Supabase → SQL Editor del proyecto LIVE (gopocket-live)
-- ═══════════════════════════════════════════════════════════════════════════════

-- 1. Eliminar el constraint incorrecto (si existe)
ALTER TABLE live_ad_campaigns
    DROP CONSTRAINT IF EXISTS live_ad_campaigns_advertiser_id_fkey;

-- 2. Crear el constraint correcto apuntando a auth.users
ALTER TABLE live_ad_campaigns
    ADD CONSTRAINT live_ad_campaigns_advertiser_id_fkey
    FOREIGN KEY (advertiser_id)
    REFERENCES auth.users(id)
    ON DELETE SET NULL;

-- ¡Listo! Ahora cualquier usuario autenticado puede crear campañas
-- sin necesidad de tener un perfil en la tabla profiles primero.
