-- Causa benéfica visible en live: texto y meta de recaudación (MXN)
ALTER TABLE live_sessions ADD COLUMN IF NOT EXISTS beneficencia_cause_text TEXT;
ALTER TABLE live_sessions ADD COLUMN IF NOT EXISTS beneficencia_goal_mxn NUMERIC(14, 2);

COMMENT ON COLUMN live_sessions.beneficencia_cause_text IS 'Descripción de la causa para espectadores (beneficencia)';
COMMENT ON COLUMN live_sessions.beneficencia_goal_mxn IS 'Meta de recaudación en pesos MXN';
