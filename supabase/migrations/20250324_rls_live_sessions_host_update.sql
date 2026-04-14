-- Permitir que el host actualice sus propias sesiones (necesario para guardar causa/meta en beneficencia)
CREATE POLICY "live_sessions_update_own_as_host"
ON public.live_sessions
FOR UPDATE
TO authenticated
USING (auth.uid() = host_id)
WITH CHECK (auth.uid() = host_id);
