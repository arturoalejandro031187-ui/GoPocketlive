-- El insert del corazón en comentarios usa user_id = JWT (Auth central).
-- Si la FK apunta a public.profiles y el espejo Live falla, o aún apunta a auth.users sin fila en Live,
-- Postgres devuelve 23503. La API ya valida identidad; RLS en cliente no aplica al service role.
-- Quitar la FK evita bloquear reacciones; conviene mantener perfiles sincronizados con ensure-profile.
ALTER TABLE public.social_comment_reactions
    DROP CONSTRAINT IF EXISTS social_comment_reactions_user_id_fkey;

ALTER TABLE public.social_comment_reactions
    DROP CONSTRAINT IF EXISTS social_comment_reactions_user_id_profiles_fkey;
