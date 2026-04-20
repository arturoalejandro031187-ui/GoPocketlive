/** Cuota inicial gratuita (100 MB) — ampliación con PocketCash (planes MXN) */
export const VIDEO_STORAGE_FREE_QUOTA_BYTES = 100 * 1024 * 1024;

/** Máximo por archivo en una subida (50 GB) — vídeos pesados; la cuota total puede ser TB */
export const VIDEO_STORAGE_MAX_SINGLE_FILE_BYTES = 50 * 1024 * 1024 * 1024;

export const GB = (n: number) => n * 1024 ** 3;
export const TB = (n: number) => n * 1024 ** 4;

/** Prefijo R2: incluye canal cuando aplica (multi-canal). */
export function userVideoR2Prefix(userId: string, channelId?: string | null) {
    if (channelId && String(channelId).trim()) {
        return `user-videos/${userId}/${String(channelId).trim()}/`;
    }
    return `user-videos/${userId}/`;
}

export interface VideoStoragePlan {
    id: string;
    /** Etiqueta corta para UI */
    tier_label: string;
    name: string;
    description: string;
    /** Espacio que suma a tu cuota total al comprar el plan */
    quota_bytes: number;
    /** Precio en MXN (PocketCash / ledger central) */
    price_mxn: number;
    highlight?: boolean;
    sort_order: number;
}

/**
 * Planes vendibles: cada compra **suma** `quota_bytes` a la cuota total.
 * Precios MXN orientativos (ajusta en catálogo según negocio).
 */
export const VIDEO_STORAGE_PLANS: VideoStoragePlan[] = [
    { id: 'add-50gb',  tier_label: '50 GB',  name: '+50 GB',  description: 'Ideal para empezar. Varios clips HD o tutoriales cortos por mes.',                  quota_bytes: GB(50),   price_mxn: 99,    sort_order: 10 },
    { id: 'add-100gb', tier_label: '100 GB', name: '+100 GB', description: 'Para creadores activos que publican contenido semanalmente.',                        quota_bytes: GB(100),  price_mxn: 179,   sort_order: 20 },
    { id: 'add-200gb', tier_label: '200 GB', name: '+200 GB', description: 'Masterclasses, entrevistas largas o grabaciones de alta resolución.',                quota_bytes: GB(200),  price_mxn: 329,   sort_order: 30 },
    { id: 'add-300gb', tier_label: '300 GB', name: '+300 GB', description: 'Producción constante sin preocuparte por el espacio disponible.',                    quota_bytes: GB(300),  price_mxn: 449,   sort_order: 40 },
    { id: 'add-500gb', tier_label: '500 GB', name: '+500 GB', description: 'El equilibrio perfecto entre precio y volumen para creadores profesionales.',        quota_bytes: GB(500),  price_mxn: 699,   highlight: true, sort_order: 50 },
    { id: 'add-1tb',   tier_label: '1 TB',   name: '+1 TB',   description: 'Para producción seria: documentales, cursos completos y archivo mensual.',           quota_bytes: TB(1),    price_mxn: 1199,  sort_order: 60 },
    { id: 'add-2tb',   tier_label: '2 TB',   name: '+2 TB',   description: 'Canal con publicación diaria o cursos en video de larga duración.',                  quota_bytes: TB(2),    price_mxn: 2199,  sort_order: 70 },
    { id: 'add-3tb',   tier_label: '3 TB',   name: '+3 TB',   description: 'Biblioteca grande para productores con múltiples líneas de contenido.',              quota_bytes: TB(3),    price_mxn: 3099,  sort_order: 80 },
    { id: 'add-4tb',   tier_label: '4 TB',   name: '+4 TB',   description: 'Estudio de producción independiente o equipo con varios creadores activos.',         quota_bytes: TB(4),    price_mxn: 3899,  sort_order: 90 },
    { id: 'add-5tb',   tier_label: '5 TB',   name: '+5 TB',   description: 'Para equipos de producción con alto volumen mensual de material.',                   quota_bytes: TB(5),    price_mxn: 4599,  sort_order: 100 },
    { id: 'add-10tb',  tier_label: '10 TB',  name: '+10 TB',  description: 'Infraestructura de video a escala para productoras y agencias de contenido.',        quota_bytes: TB(10),   price_mxn: 6999,  sort_order: 110 },
    { id: 'add-20tb',  tier_label: '20 TB',  name: '+20 TB',  description: 'Máxima capacidad mensual para operaciones de media de alto rendimiento.',            quota_bytes: TB(20),   price_mxn: 11999, sort_order: 120 },
    { id: 'add-30tb',  tier_label: '30 TB',  name: '+30 TB',  description: 'Tope del catálogo. Para archivistas y estudios con demanda extrema de almacenamiento.', quota_bytes: TB(30), price_mxn: 15999, sort_order: 130 },
].sort((a, b) => a.sort_order - b.sort_order);

const PLAN_MAP = Object.fromEntries(VIDEO_STORAGE_PLANS.map((p) => [p.id, p]));

export function getVideoStoragePlan(id: string): VideoStoragePlan | null {
    return PLAN_MAP[id] ?? null;
}

/** Plan sugerido cuando queda poco espacio (siguiente “nivel” práctico). */
export function getRecommendedStoragePlanId(quotaBytes: number, usedBytes: number): string | null {
    const remaining = Math.max(0, quotaBytes - usedBytes);
    if (remaining > quotaBytes * 0.22) return null;
    for (const p of VIDEO_STORAGE_PLANS) {
        if (p.quota_bytes >= remaining) return p.id;
    }
    return VIDEO_STORAGE_PLANS[VIDEO_STORAGE_PLANS.length - 1]?.id ?? null;
}

const VIDEO_MIME = new Set([
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'video/x-m4v',
    'video/ogg',
]);

export function isAllowedUserVideoMime(mime: string): boolean {
    return VIDEO_MIME.has(mime.trim().toLowerCase());
}

export function extFromMime(mime: string): string | null {
    const m = mime.trim().toLowerCase();
    if (m === 'video/mp4') return 'mp4';
    if (m === 'video/webm') return 'webm';
    if (m === 'video/quicktime') return 'mov';
    if (m === 'video/x-m4v') return 'm4v';
    if (m === 'video/ogg') return 'ogg';
    return null;
}
