/**
 * Fusiona filas profiles de Live y Auth para validaciones (creador, etc.).
 * Evita que null o "" en Auth borren datos reales que solo están en Live (o al revés).
 */
function isEmpty(v: unknown): boolean {
    if (v === null || v === undefined) return true;
    if (typeof v === 'string' && v.trim() === '') return true;
    return false;
}

const MERGE_KEYS = [
    'avatar_url',
    'birth_date',
    'phone',
    'bio',
    'bank_name',
    'clabe',
    'bank_holder_name',
    'rfc',
    'address_street',
    'address_number',
    'address_neighborhood',
    'address_city',
    'address_state',
    'address_references',
    'address_cross_streets',
    'google_maps_url',
    'first_name',
    'last_name',
    'nickname',
    'full_name',
    'canal_name',
    'canal_avatar_url',
    'ine_front_url',
    'ine_back_url',
    'store_name',
    'official_store_name',
    'gender',
    'marital_status',
    'current_job',
    'social_tiktok',
    'social_facebook',
    'social_instagram',
    'social_threads',
    'social_x',
    'avatar_ring_color',
    // Suscripciones de perfil personal (solo en Live hasta que Auth tenga la migración)
    'subscription_enabled',
    'subscription_benefits',
    'subscription_price_daily',
    'subscription_price_weekly',
    'subscription_price_monthly',
    'subscription_price_six_months',
] as const;

/**
 * Orden típico en UI: Live como base, Auth encima; luego rellenar huecos Auth desde Live y viceversa.
 */
export function mergeLiveAuthProfiles(
    live: Record<string, unknown> | null | undefined,
    auth: Record<string, unknown> | null | undefined
): Record<string, unknown> {
    const l = live || {};
    const a = auth || {};
    const base: Record<string, unknown> = { ...l, ...a };

    for (const k of MERGE_KEYS) {
        const av = a[k];
        const lv = l[k];
        if (isEmpty(av) && !isEmpty(lv)) {
            base[k] = lv;
        } else if (isEmpty(lv) && !isEmpty(av)) {
            base[k] = av;
        }
    }

    return base;
}

function rowUpdatedAtMs(row: Record<string, unknown>): number {
    const u = row.updated_at;
    if (!u) return 0;
    const t = new Date(String(u)).getTime();
    return Number.isFinite(t) ? t : 0;
}

function mergeScore(row: Record<string, unknown>): number {
    return MERGE_KEYS.filter((k) => !isEmpty(row[k])).length;
}

/**
 * Para feeds, comentarios y respuestas de posts: gana la fila con `updated_at` más reciente;
 * la otra solo rellena campos vacíos. Evita que un Auth desactualizado deje `avatar_url` viejo
 * cuando Live (o al revés) ya tiene la foto nueva — el perfil público ya resolvía bien por fecha.
 */
export function mergeLiveAuthProfilesPreferNewest(
    live: Record<string, unknown> | null | undefined,
    auth: Record<string, unknown> | null | undefined
): Record<string, unknown> {
    const rows: Record<string, unknown>[] = [];
    if (live && Object.keys(live).length) rows.push(live);
    if (auth && Object.keys(auth).length) rows.push(auth);
    if (rows.length === 0) return {};
    if (rows.length === 1) return { ...rows[0] };

    const sorted = [...rows].sort((a, b) => {
        const d = rowUpdatedAtMs(b) - rowUpdatedAtMs(a);
        if (d !== 0) return d;
        const ae = isEmpty(a.avatar_url) ? 0 : 1;
        const be = isEmpty(b.avatar_url) ? 0 : 1;
        if (be !== ae) return be - ae;
        return mergeScore(b) - mergeScore(a);
    });

    const base = { ...sorted[0] };
    for (const src of sorted.slice(1)) {
        for (const k of MERGE_KEYS) {
            const sv = src[k];
            const bv = base[k];
            if (isEmpty(bv) && !isEmpty(sv)) {
                base[k] = sv;
            }
        }
    }
    return base;
}
