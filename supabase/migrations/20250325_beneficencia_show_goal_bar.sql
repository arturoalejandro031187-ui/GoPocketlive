-- Host puede ocultar/mostrar la barra de meta benéfica en el overlay del video (sync vía realtime).
ALTER TABLE live_sessions
  ADD COLUMN IF NOT EXISTS beneficencia_show_goal_bar BOOLEAN NOT NULL DEFAULT true;

COMMENT ON COLUMN live_sessions.beneficencia_show_goal_bar IS 'Si es true, se muestra BeneficenciaGoalLiveBar en el overlay para host y espectadores';
