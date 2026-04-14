-- Idempotente: si ya existían las políticas (error 42710), solo vuelve a crearlas.
-- Ejecutar en producción cuando reaplicaste el script y falló en CREATE POLICY.
DROP POLICY IF EXISTS "Anyone can read comment reactions" ON public.social_comment_reactions;
DROP POLICY IF EXISTS "Auth users can react to comments" ON public.social_comment_reactions;
DROP POLICY IF EXISTS "User can remove own comment reaction" ON public.social_comment_reactions;

CREATE POLICY "Anyone can read comment reactions"
    ON public.social_comment_reactions FOR SELECT
    USING (true);

CREATE POLICY "Auth users can react to comments"
    ON public.social_comment_reactions FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "User can remove own comment reaction"
    ON public.social_comment_reactions FOR DELETE
    USING (auth.uid() = user_id);
