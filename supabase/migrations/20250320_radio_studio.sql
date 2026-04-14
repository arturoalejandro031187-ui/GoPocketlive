-- Radio Studio: soundboard audios + studio logo support
-- Run with: supabase db push (or apply manually)

-- Audios del soundboard (MP3 subidos por el host)
CREATE TABLE IF NOT EXISTS live_soundboard_audios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  name TEXT NOT NULL,
  duration_sec INT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_soundboard_session ON live_soundboard_audios(session_id);

-- RLS
ALTER TABLE live_soundboard_audios ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read soundboard audios for live session"
  ON live_soundboard_audios FOR SELECT
  USING (true);

CREATE POLICY "Host can insert soundboard audios"
  ON live_soundboard_audios FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM live_sessions ls
      WHERE ls.id = session_id AND ls.host_id = auth.uid()
    )
  );

CREATE POLICY "Host can delete own soundboard audios"
  ON live_soundboard_audios FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM live_sessions ls
      WHERE ls.id = session_id AND ls.host_id = auth.uid()
    )
  );

-- Columna opcional en live_sessions para logo del estudio
ALTER TABLE live_sessions ADD COLUMN IF NOT EXISTS studio_logo_url TEXT;
