-- ============================================================
-- MIGRACIÓN: Sistema de Historias de 24 Horas (Stories)
-- GoPocket Live
-- Ejecutar en: Supabase SQL Editor (proyecto live-data)
-- ============================================================

-- 1. Tabla principal de historias
CREATE TABLE IF NOT EXISTS stories (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  media_url     TEXT NOT NULL,            -- URL pública en R2
  r2_key        TEXT NOT NULL,            -- Llave R2 (SIEMPRE empieza con stories/)
  thumbnail_url TEXT,                     -- Thumbnail WebP para preview
  media_type    TEXT NOT NULL DEFAULT 'image' CHECK (media_type IN ('image', 'video')),
  duration_sec  INTEGER,                  -- Solo para videos
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at    TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '24 hours'),
  -- Seguridad: r2_key debe empezar con stories/ (validada también en API)
  CONSTRAINT r2_key_must_be_story CHECK (r2_key LIKE 'stories/%')
);

CREATE INDEX IF NOT EXISTS idx_stories_expires_at ON stories(expires_at);
CREATE INDEX IF NOT EXISTS idx_stories_user_id    ON stories(user_id);
CREATE INDEX IF NOT EXISTS idx_stories_created_at ON stories(created_at DESC);

-- 2. Tabla de vistas (quién vio cada historia)
CREATE TABLE IF NOT EXISTS story_views (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id   UUID NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  viewer_id  UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  viewed_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(story_id, viewer_id)
);

CREATE INDEX IF NOT EXISTS idx_story_views_story_id  ON story_views(story_id);
CREATE INDEX IF NOT EXISTS idx_story_views_viewer_id ON story_views(viewer_id);

-- ============================================================
-- RLS GRANULAR (no FOR ALL)
-- ============================================================
ALTER TABLE stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE story_views ENABLE ROW LEVEL SECURITY;

-- Stories: Lectura solo de historias activas (cualquier usuario autenticado)
CREATE POLICY "stories_read_active"
  ON stories FOR SELECT
  TO authenticated
  USING (expires_at > now());

-- Stories: Solo el dueño puede crear su propia historia
CREATE POLICY "stories_insert_own"
  ON stories FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Stories: Solo el dueño puede eliminar
-- El cron usa service_role que bypasea RLS completamente
CREATE POLICY "stories_delete_own"
  ON stories FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Story views: Insertar (cualquier usuario autenticado puede registrar que vio)
CREATE POLICY "story_views_insert"
  ON story_views FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = viewer_id);

-- Story views: Solo el autor de la historia puede ver QUIÉN la vio
CREATE POLICY "story_views_read_own_story"
  ON story_views FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM stories s
      WHERE s.id = story_views.story_id
        AND s.user_id = auth.uid()
    )
  );

-- ============================================================
-- RPC: Cleanup de historias expiradas (llamado por el cron con service_role)
-- Devuelve los r2_keys para que el cron los borre de R2 ANTES de borrar de DB
-- ============================================================
CREATE OR REPLACE FUNCTION get_and_delete_expired_stories(p_limit INT DEFAULT 100)
RETURNS TABLE(r2_key TEXT, thumbnail_r2_key TEXT)
LANGUAGE plpgsql
SECURITY DEFINER -- corre como superusuario del schema, seguro con service_role
SET search_path = public
AS $$
DECLARE
  v_ids UUID[];
BEGIN
  -- Seleccionar expiradas en lote
  SELECT array_agg(id)
  INTO v_ids
  FROM stories
  WHERE expires_at < now()
  LIMIT p_limit;

  IF v_ids IS NULL OR array_length(v_ids, 1) = 0 THEN
    RETURN;
  END IF;

  -- Retornar las keys R2 para que el caller las borre de R2
  RETURN QUERY
    SELECT s.r2_key, s.thumbnail_url
    FROM stories s
    WHERE s.id = ANY(v_ids);

  -- Borrar de DB (cascade borra story_views)
  DELETE FROM stories WHERE id = ANY(v_ids);
END;
$$;
