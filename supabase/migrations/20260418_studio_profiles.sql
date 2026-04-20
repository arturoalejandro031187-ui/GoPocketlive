-- Migración para almacenar la configuración persistente del GoPocket Live Studio en Cloud
-- Vinculado a la tabla "profiles" desde la Main App.

CREATE TABLE IF NOT EXISTS public.studio_profiles (
    user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    scenes JSONB NOT NULL DEFAULT '[]'::jsonb,
    settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    audio_dsp JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- RLS (Row Level Security)
ALTER TABLE public.studio_profiles ENABLE ROW LEVEL SECURITY;

-- Select
CREATE POLICY "studio_profiles_select_owner"
    ON public.studio_profiles FOR SELECT
    USING (auth.uid() = user_id);

-- Insert
CREATE POLICY "studio_profiles_insert_owner"
    ON public.studio_profiles FOR INSERT
    WITH CHECK (auth.uid() = user_id);

-- Update
CREATE POLICY "studio_profiles_update_owner"
    ON public.studio_profiles FOR UPDATE
    USING (auth.uid() = user_id);

-- Delete
CREATE POLICY "studio_profiles_delete_owner"
    ON public.studio_profiles FOR DELETE
    USING (auth.uid() = user_id);

-- Realtime Notifications (opcional si queremos actualizar el estudio de 2 PCs en vivo)
ALTER PUBLICATION supabase_realtime ADD TABLE public.studio_profiles;
