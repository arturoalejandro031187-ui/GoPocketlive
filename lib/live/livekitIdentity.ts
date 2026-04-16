const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UUID_PREFIX_RE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

/**
 * Devuelve el `user_id` (perfil) asociado a la identidad LiveKit del participante.
 * Formatos conocidos:
 * - UUID plano (host - formato viejo)
 * - `{uuid}-{shortRoom}` (host - formato nuevo multi-sala)
 * - `viewer-{uuid}` (espectador con sesión - formato viejo)
 * - `viewer-{uuid}-{shortRoom}` (espectador con sesión - formato nuevo multi-sala)
 * - `cam2-{uuid}-{timestamp}` (cámara QR secundaria, ver `app/api/camera-token/route.ts`)
 * - `anon-{...}` (espectador anónimo — sin perfil)
 */
export function extractProfileUserIdFromLiveKitIdentity(identity: string | null | undefined): string | null {
    if (!identity || typeof identity !== 'string') return null;
    const id = identity.trim();
    if (!id) return null;
    if (id.startsWith('anon-')) return null;
    // UUID plano (formato viejo - host)
    if (UUID_RE.test(id)) return id;
    // Nuevo formato host: {uuid}-{shortRoom8chars} o viejo {uuid}-{shortRoom}
    const hostMatch = id.match(UUID_PREFIX_RE);
    if (hostMatch?.[1] && !id.startsWith('viewer-')) return hostMatch[1];
    // viewer-{uuid} (formato viejo) o viewer-{uuid}-{shortRoom} (formato nuevo)
    if (id.startsWith('viewer-')) {
        const rest = id.slice(7);
        if (UUID_RE.test(rest)) return rest;
        const viewerMatch = rest.match(UUID_PREFIX_RE);
        if (viewerMatch?.[1]) return viewerMatch[1];
    }
    // cam2-{uuid}-{timestamp}
    const cam2 = id.match(/^cam2-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-\d+$/i);
    if (cam2?.[1]) return cam2[1];
    return null;
}
