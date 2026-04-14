-- ============================================================
-- MIGRACIÓN: Sistema de Replay de Lives
-- Fecha: 2025
-- Descripción: Agrega columnas para controlar el replay/grabación
--              de sesiones live después de que terminan.
--              Los lives grabados se mantienen 7 días gratis,
--              con opciones de pago para extender o descargar.
-- ============================================================

-- 1. Columna para controlar si el replay está activo
ALTER TABLE live_sessions
    ADD COLUMN IF NOT EXISTS replay_enabled BOOLEAN DEFAULT false;

-- 2. Fecha de expiración del replay (NULL = sin replay activo)
ALTER TABLE live_sessions
    ADD COLUMN IF NOT EXISTS replay_expires_at TIMESTAMPTZ DEFAULT NULL;

-- 3. URL de la grabación (alias de egress_hls_url / manifest HLS)
ALTER TABLE live_sessions
    ADD COLUMN IF NOT EXISTS recording_url TEXT;

ALTER TABLE live_sessions
    ADD COLUMN IF NOT EXISTS recording_quality TEXT DEFAULT '720p';

-- 4. Evita duplicar aviso “quedan 2 días” (cron diario)
ALTER TABLE live_sessions
    ADD COLUMN IF NOT EXISTS replay_warn_sent BOOLEAN DEFAULT false;

-- 5. Índice para que el cron de limpieza sea eficiente
CREATE INDEX IF NOT EXISTS idx_live_sessions_replay_expires
    ON live_sessions (replay_expires_at)
    WHERE replay_enabled = true;

-- 6. Activar replay en sesiones ya terminadas que tienen grabación HLS
--    (back-fill para datos existentes que ya tienen egress_hls_url)
UPDATE live_sessions
SET
    replay_enabled    = true,
    replay_expires_at = COALESCE(ended_at, NOW()) + INTERVAL '7 days'
WHERE
    status = 'ended'
    AND egress_hls_url IS NOT NULL
    AND egress_hls_url != ''
    AND replay_enabled IS DISTINCT FROM true;

-- Sincronizar recording_url con egress_hls_url donde falte
UPDATE live_sessions
SET recording_url = egress_hls_url
WHERE egress_hls_url IS NOT NULL
  AND egress_hls_url != ''
  AND (recording_url IS NULL OR recording_url = '');

-- Verificación: cuántas sesiones tienen replay activo después de la migración
SELECT
    COUNT(*) FILTER (WHERE replay_enabled = true)  AS replays_activos,
    COUNT(*) FILTER (WHERE replay_enabled = false) AS sin_replay,
    COUNT(*) FILTER (WHERE status = 'ended' AND egress_hls_url IS NOT NULL) AS ended_con_hls
FROM live_sessions;
