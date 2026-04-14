/**
 * Replay con video en el muro (perfil / feed) al terminar el live.
 *
 * **Comportamiento por defecto (producto):**
 * - Se intenta **automáticamente** arrancar el egress en nube (~30s después del inicio del live)
 *   desde `POST /api/viewers` (heartbeats / sync). **No depende del tamaño de la audiencia**
 *   (`LIVE_HLS_AUTO_EGRESS_MIN_VIEWERS` por defecto = 0).
 * - La calidad del **live en WebRTC** no se configura aquí; solo el archivo en R2 para replay.
 *
 * **Overrides (Vercel / env):**
 * - `LIVE_HLS_AUTO_EGRESS_FROM_VIEWERS=false` — desactiva solo el arranque automático por viewers
 *   (sigue pudiendo arrancar desde modo cine / host si la sala lo hace).
 * - `LIVE_HLS_AUTO_EGRESS_MIN_VIEWERS=N` — exige al menos N espectadores deduplicados antes del
 *   primer intento (p. ej. `30` para el modelo antiguo). `0` = sin requisito de audiencia.
 *
 * **Capacidad ~20 lives simultáneos:** el cuello de botella suele ser el plan de LiveKit egress,
 *   no este flag. El egress de replay usa **una sola pista 720p** en `api/egress/start` para
 *   reducir carga frente a un ABR de varias resoluciones.
 */

export function isLiveHlsAutoEgressFromViewersEnabled(): boolean {
    const v = process.env.LIVE_HLS_AUTO_EGRESS_FROM_VIEWERS?.trim().toLowerCase();
    if (v === undefined || v === '') return true;
    if (v === '0' || v === 'false' || v === 'off' || v === 'no' || v === 'disabled') return false;
    return v === '1' || v === 'true' || v === 'yes' || v === 'on';
}

export function getLiveHlsAutoEgressMinViewers(): number {
    const raw = process.env.LIVE_HLS_AUTO_EGRESS_MIN_VIEWERS?.trim();
    if (raw === undefined || raw === '') return 0;
    const n = parseInt(raw, 10);
    if (!Number.isFinite(n) || n < 0) return 0;
    return n;
}
