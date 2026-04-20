-- Migración: Crear tabla de comentarios para archivos de video
-- Ejecutar en la base de datos "Live"

CREATE TABLE IF NOT EXISTS public.user_video_file_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    file_id UUID NOT NULL REFERENCES public.user_video_files(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- Opcional: Soporte para perfiles de negocio (si aplica como en social_comments)
    business_profile_id UUID REFERENCES public.business_profiles(id) ON DELETE SET NULL
);

-- Índices para optimizar la carga por video
CREATE INDEX IF NOT EXISTS idx_video_comments_file_id ON public.user_video_file_comments(file_id);
CREATE INDEX IF NOT EXISTS idx_video_comments_created_at ON public.user_video_file_comments(created_at);

-- Habilitar RLS (opcional si se maneja por API Admin)
ALTER TABLE public.user_video_file_comments ENABLE ROW LEVEL SECURITY;

-- Política simple: lectura pública, escritura autenticada (típicamente manejado por API Admin en GoPocket)
CREATE POLICY "Lectura pública de comentarios" ON public.user_video_file_comments FOR SELECT USING (true);
