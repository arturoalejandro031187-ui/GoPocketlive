/** Valores guardados en `live_ad_campaigns.promotion_subject` */
export type PromotionSubject = 'creative' | 'channel' | 'social_post' | 'channel_video' | 'business';

export const PROMOTION_SUBJECT_OPTIONS: { id: PromotionSubject; label: string; hint: string }[] = [
    {
        id: 'creative',
        label: 'Creativo (imagen y texto propios)',
        hint: 'Sube una imagen y define título y enlace como siempre.',
    },
    {
        id: 'channel',
        label: 'Canal de creador',
        hint: 'Pega el UUID del canal (Mis canales) o el enlace …/canal/…',
    },
    {
        id: 'social_post',
        label: 'Publicación del muro',
        hint: 'UUID del post o enlace …/perfil/…/p/…',
    },
    {
        id: 'channel_video',
        label: 'Video del almacén / canal',
        hint: 'UUID del archivo de video (ruta /v/… en la app).',
    },
    {
        id: 'business',
        label: 'Perfil de empresa',
        hint: 'UUID del negocio o su handle (URL …/negocio/mi-marca).',
    },
];

const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Extrae el primer UUID válido de un texto o URL pegada. */
export function extractUuidFromPastedRef(raw: string): string | null {
    const t = raw.trim();
    if (!t) return null;
    if (UUID_RE.test(t)) return t.toLowerCase();
    const m = t.match(/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i);
    return m ? m[0].toLowerCase() : null;
}

/** Para negocio: handle en URL /negocio/{handle} */
export function extractBusinessHandleFromUrl(raw: string): string | null {
    const t = raw.trim();
    const m = t.match(/\/negocio\/([^/?#]+)/i);
    if (m?.[1]) return decodeURIComponent(m[1]).replace(/^@+/, '').toLowerCase();
    if (t && !UUID_RE.test(t) && /^[a-z0-9._-]{2,80}$/i.test(t)) return t.toLowerCase();
    return null;
}
