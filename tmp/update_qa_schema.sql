-- Ejecutar en Supabase (Proyecto GoPocket Live)
ALTER TABLE public.live_qa_items 
ADD COLUMN IF NOT EXISTS question TEXT NOT NULL DEFAULT '',
ADD COLUMN IF NOT EXISTS is_answered BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS answer TEXT,
ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();

-- Para asegurarnos de que la memoria caché interna de Supabase registre las columnas nuevas:
NOTIFY pgrst, 'reload schema';
