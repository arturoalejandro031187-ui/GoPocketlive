import { cache } from 'react';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { isTrivialPublicDisplayName } from '@/lib/social/publicDisplayName';
import { sanitizeProfileRowForPublicApi } from '@/lib/social/publicProfileSanitize';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PROFILE_FIELDS =
    'id, full_name, nickname, avatar_url, avatar_ring_color, cover_url, cover_focal_x, cover_focal_y, bio, created_at, first_name, last_name, gender, current_job, address_state, address_city, google_maps_url, show_location_publicly, social_tiktok, social_facebook, social_instagram, social_threads, social_x, birth_date, marital_status, profile_verified_at, content_creator_badge_at' as const;

/**
 * Live `profiles` (master) no incluye muchas columnas del Auth; un .select() con PROFILE_FIELDS
 * falla en PostgREST y antes devolvíamos null como si no hubiera fila → no se podían ver otros perfiles.
 */
const PROFILE_FIELDS_LIVE_FOCAL =
    'id, full_name, nickname, avatar_url, avatar_ring_color, cover_url, cover_focal_x, cover_focal_y, bio, email, username, created_at, updated_at' as const;

const PROFILE_FIELDS_LIVE_CORE =
    'id, full_name, nickname, avatar_url, avatar_ring_color, cover_url, bio, email, username, created_at, updated_at' as const;

const PROFILE_FIELDS_MINIMAL = 'id, full_name, nickname, avatar_url, avatar_ring_color, created_at' as const;

const PROFILE_SELECT_FALLBACKS = [
    PROFILE_FIELDS,
    PROFILE_FIELDS_LIVE_FOCAL,
    PROFILE_FIELDS_LIVE_CORE,
    PROFILE_FIELDS_MINIMAL,
] as const;

async function profileRowByIdEq(admin: any, rawId: string): Promise<any | null> {
    const idKey = String(rawId || '').trim().toLowerCase();
    if (!idKey) return null;
    for (const fields of PROFILE_SELECT_FALLBACKS) {
        const { data, error } = await admin.from('profiles').select(fields).eq('id', idKey).maybeSingle();
        if (error) continue;
        return data ?? null;
    }
    return null;
}

async function profileMaybeSingleIlike(admin: any, column: string, pattern: string): Promise<any | null> {
    for (const fields of PROFILE_SELECT_FALLBACKS) {
        const { data, error } = await admin.from('profiles').select(fields).ilike(column, pattern).maybeSingle();
        if (error) continue;
        return data ?? null;
    }
    return null;
}

async function profileRowsFromQuery(
    admin: any,
    run: (fields: string) => Promise<{ data: any[] | null; error: { message?: string } | null }>
): Promise<any[]> {
    for (const fields of PROFILE_SELECT_FALLBACKS) {
        const { data, error } = await run(fields);
        if (error) continue;
        return Array.isArray(data) ? data : [];
    }
    return [];
}

/** Escapa % y _ para ilike exacto sin comodines accidentales */
function escapeIlikeExact(s: string) {
    return s.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

export function isProfileUuid(slug: string) {
    return UUID_RE.test(slug.trim());
}

/** Quita marcas diacríticas para que "marifernanda" coincida con datos guardados como "María Fernanda". */
function stripDiacritics(s: string) {
    return s.normalize('NFD').replace(/\p{M}/gu, '');
}

function normalizeSlug(s: string) {
    return stripDiacritics(String(s || '').trim())
        .toLowerCase()
        .replace(/^@/, '')
        .replace(/[\s._-]+/g, '');
}

/** Nombre completo en una sola cadena sin espacios (para comparar con slugs tipo "fernandazamorareyes"). */
function profileCompactName(p: { first_name?: string | null; last_name?: string | null; full_name?: string | null; nickname?: string | null }) {
    const parts = [p.first_name, p.last_name].filter((x): x is string => Boolean(x && String(x).trim()));
    if (parts.length) return normalizeSlug(parts.join(' '));
    return normalizeSlug(p.full_name || p.nickname || '');
}

/**
 * El slug público coincide con nickname, nombre compacto exacto, o es subcadena del nombre (ej. URL antigua /perfil/fernandazamorareyes vs nickname "Mariafer").
 */
export function profileRowMatchesPublicSlug(rawSlug: string, p: { nickname?: string | null; full_name?: string | null; first_name?: string | null; last_name?: string | null }) {
    const clean = decodeURIComponent(rawSlug || '').trim().replace(/^@/g, '');
    if (!clean) return false;
    const slugNorm = normalizeSlug(clean);
    if (!slugNorm) return false;
    const nickNorm = normalizeSlug(p.nickname || '');
    if (slugNorm === nickNorm) return true;
    const compact = profileCompactName(p);
    if (compact && compact === slugNorm) return true;
    // Subcadena: exigir slug largo y solo letras/números para reducir falsos positivos
    if (slugNorm.length >= 10 && /^[a-z0-9]+$/i.test(slugNorm) && compact.length >= slugNorm.length && compact.includes(slugNorm)) {
        return true;
    }
    return false;
}

/**
 * Busca por prefijo+sufijo en full_name y valida con nombre compacto (sin índice especial en BD).
 */
async function resolveByCompactNameSubstring(admin: ReturnType<typeof supabaseAdminAuth>, clean: string) {
    const slugNorm = normalizeSlug(clean);
    if (slugNorm.length < 12 || !/^[a-z0-9]+$/i.test(slugNorm)) return null;

    const headLen = Math.min(8, Math.max(5, Math.floor(slugNorm.length * 0.35)));
    const tailLen = Math.min(8, Math.max(4, Math.floor(slugNorm.length * 0.28)));
    const head = slugNorm.slice(0, headLen);
    const tail = slugNorm.slice(-tailLen);
    if (!head || !tail || head.length + tail.length >= slugNorm.length) return null;

    const eh = escapeIlikeExact(head);
    const et = escapeIlikeExact(tail);
    const cand = await profileRowsFromQuery(admin, (fields) =>
        admin
            .from('profiles')
            .select(fields)
            .ilike('full_name', `%${eh}%`)
            .ilike('full_name', `%${et}%`)
            .limit(30)
    );

    const matches = (cand || []).filter((row: any) => profileRowMatchesPublicSlug(clean, row));
    if (matches.length === 0) return null;
    if (matches.length === 1) return matches[0];
    matches.sort((a: any, b: any) => scoreProfileCompleteness(b) - scoreProfileCompleteness(a));
    return matches[0];
}

function isMissingValue(v: unknown) {
    return v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
}

/** Para merge: full_name / first / last “Usuario” u otros placeholders cuentan como vacío y no bloquean datos reales de otra BD. */
const MERGE_NAME_KEYS = new Set(['full_name', 'first_name', 'last_name']);

function isMissingForMerge(key: string, v: unknown): boolean {
    if (isMissingValue(v)) return true;
    if (MERGE_NAME_KEYS.has(key) && isTrivialPublicDisplayName(v)) return true;
    return false;
}

function scoreProfileCompleteness(p: any) {
    return Object.values(p).filter((v) => !isMissingValue(v)).length;
}

function mergeProfilesKeepingBest(sources: Array<any | null | undefined>) {
    const valid = sources.filter(Boolean) as any[];
    if (!valid.length) return null;
    // Prefer most recently updated first, fallback to completeness score
    const sorted = [...valid].sort((a, b) => {
        const timeA = a.updated_at ? new Date(a.updated_at).getTime() : 0;
        const timeB = b.updated_at ? new Date(b.updated_at).getTime() : 0;
        if (timeA !== timeB) return timeB - timeA;
        return scoreProfileCompleteness(b) - scoreProfileCompleteness(a);
    });
    const base = { ...sorted[0] };
    for (const src of sorted.slice(1)) {
        for (const [k, v] of Object.entries(src)) {
            if (!isMissingForMerge(k, v) && isMissingForMerge(k, (base as any)[k])) {
                (base as any)[k] = v;
            }
        }
    }
    return base;
}

/** Ajusta nombre completo coherente y elimina full_name placeholder si no hay más datos. */
function finalizeCanonicalPublicProfile(row: any) {
    if (!row) return row;
    const fn = String(row.first_name || '').trim();
    const ln = String(row.last_name || '').trim();
    const composed = [fn, ln].filter(Boolean).join(' ');
    if (composed && (!row.full_name || isTrivialPublicDisplayName(row.full_name))) {
        row.full_name = composed;
    } else if (isTrivialPublicDisplayName(row.full_name) && !composed) {
        row.full_name = null;
    }

    const verified = Boolean(row.profile_verified_at ?? row.verified_profile);
    const creatorBadge = Boolean(row.content_creator_badge_at ?? row.content_creator_badge);
    delete row.profile_verified_at;
    delete row.profile_verified_by;
    delete row.content_creator_badge_at;
    delete row.content_creator_badge_by;
    delete row.creator_application_status;
    delete row.creator_application_submitted_at;
    delete row.creator_application_admin_note;
    delete row.ine_front_url;
    delete row.ine_back_url;
    row.verified_profile = verified;
    row.content_creator_badge = creatorBadge;

    return row;
}

async function resolveInProfilesTable(admin: ReturnType<typeof supabaseAdminAuth>, trimmed: string) {
    if (UUID_RE.test(trimmed)) {
        return profileRowByIdEq(admin, trimmed);
    }

    const clean = trimmed.replace(/^@/g, '').trim();
    if (!clean) return null;

    const escaped = escapeIlikeExact(clean);
    const target = normalizeSlug(clean);

    // 1) Match exact nickname (sin @)
    const byNickPlain = await profileMaybeSingleIlike(admin, 'nickname', clean);
    if (byNickPlain) return byNickPlain;

    // 2) Match exact nickname (con @)
    const byNickAt = await profileMaybeSingleIlike(admin, 'nickname', `@${clean}`);
    if (byNickAt) return byNickAt;

    // 3) Nickname que contiene el slug pero igualdad tras normalizar (espacios, @, acentos)
    const nickContains = await profileRowsFromQuery(admin, (fields) =>
        admin.from('profiles').select(fields).ilike('nickname', `%${escaped}%`).limit(40)
    );
    const nickNormHit = nickContains.find((p: any) => normalizeSlug(p?.nickname || '') === target);
    if (nickNormHit) return nickNormHit;

    // 4) Fallback por full_name exacto o camel-case con espacios
    const nameWithSpaces = clean.replace(/([A-Z])/g, ' $1').trim();
    const candidates = [nameWithSpaces, clean].filter(Boolean);
    for (const candidate of candidates) {
        const byName = await profileMaybeSingleIlike(admin, 'full_name', candidate);
        if (byName) return byName;
    }

    // 5) Búsqueda amplia: solo filas que pasan reglas públicas de slug (nunca el primer fuzzy ciego)
    const fuzzy = await profileRowsFromQuery(admin, (fields) =>
        admin
            .from('profiles')
            .select(fields)
            .or(`nickname.ilike.%${escaped}%,full_name.ilike.%${escaped}%`)
            .limit(50)
    );

    if (fuzzy.length) {
        const slugRules = fuzzy.filter((p: any) => profileRowMatchesPublicSlug(clean, p));
        if (slugRules.length) {
            slugRules.sort((a: any, b: any) => scoreProfileCompleteness(b) - scoreProfileCompleteness(a));
            return slugRules[0];
        }
        const exact = fuzzy.find((p: any) => normalizeSlug(p?.nickname || '') === target);
        if (exact) return exact;
        const byNameNorm = fuzzy.find((p: any) => normalizeSlug(p?.full_name || '') === target);
        if (byNameNorm) return byNameNorm;
    }

    const byCompact = await resolveByCompactNameSubstring(admin, clean);
    return byCompact;
}

async function getAuthProfileById(id: string) {
    const authAdmin = supabaseAdminAuth();
    return profileRowByIdEq(authAdmin, id);
}

/** Fila completa Auth (Mi Perfil / PUT) para que visitantes vean los mismos campos que el dueño. */
async function getAuthProfileByIdWide(id: string) {
    const authAdmin = supabaseAdminAuth();
    const { data } = await authAdmin.from('profiles').select('*').eq('id', id).maybeSingle();
    return data ?? null;
}

const OVERLAY_NAME_KEYS = new Set(['full_name', 'first_name', 'last_name']);

/**
 * Auth proyecto principal es la fuente de verdad del contenido público que el usuario editó.
 * Sin esto, el merge por `updated_at` deja a Live/Legacy por encima y los visitantes ven datos viejos o vacíos
 * mientras el dueño ve bien por el merge extra con `/api/profile` en el cliente.
 */
function applyAuthPublicOverlay(target: any, authSafe: Record<string, unknown> | null) {
    if (!target || !authSafe) return;
    for (const [k, v] of Object.entries(authSafe)) {
        if (v === null || v === undefined) continue;
        if (typeof v === 'string' && v.trim() === '') continue;
        if (OVERLAY_NAME_KEYS.has(k) && isTrivialPublicDisplayName(v)) continue;
        (target as any)[k] = v;
    }
}

async function getLiveProfileById(id: string) {
    const liveAdmin = supabaseAdminLive();
    return profileRowByIdEq(liveAdmin as any, id);
}

async function getLegacyProfileById(id: string) {
    const legacyAdmin = supabaseAdmin();
    return profileRowByIdEq(legacyAdmin as any, id);
}

/**
 * Resuelve /perfil/:slug (nickname o UUID) a fila profiles usando service role.
 * Evita depender de RLS del navegador y de pasar slug como user_id a social_posts.
 */
export const resolvePublicProfileBySlug = cache(async function resolvePublicProfileBySlug(rawSlug: string) {
    const trimmed = decodeURIComponent(rawSlug || '').trim();
    if (!trimmed) return null;

    const authAdmin = supabaseAdminAuth();
    let liveAdmin: any = null;
    let legacyAdmin: any = null;
    try { liveAdmin = supabaseAdminLive(); } catch {}
    try { legacyAdmin = supabaseAdmin(); } catch {}

    const fromAuth = await resolveInProfilesTable(authAdmin, trimmed);
    const fromLive = liveAdmin ? await resolveInProfilesTable(liveAdmin as any, trimmed) : null;
    const fromLegacy = legacyAdmin ? await resolveInProfilesTable(legacyAdmin as any, trimmed) : null;

    const anchor = fromAuth || fromLive || fromLegacy;
    if (!anchor?.id) return null;

    const [authFull, liveFull, legacyFull, authWideRaw] = await Promise.all([
        fromAuth?.id === anchor.id ? Promise.resolve(fromAuth) : getAuthProfileById(anchor.id).catch(() => null),
        fromLive?.id === anchor.id ? Promise.resolve(fromLive) : getLiveProfileById(anchor.id).catch(() => null),
        fromLegacy?.id === anchor.id ? Promise.resolve(fromLegacy) : getLegacyProfileById(anchor.id).catch(() => null),
        getAuthProfileByIdWide(anchor.id).catch(() => null),
    ]);

    // Prioridad fija: Legacy -> Auth -> Live.
    // Legacy contiene el perfil completo histórico que el usuario ve en "Editar Perfil".
    const canonical = mergeProfilesKeepingBest([legacyFull, fromLegacy, authFull, fromAuth, liveFull, fromLive]);
    if (!canonical) return null;

    finalizeCanonicalPublicProfile(canonical);

    const authSafe = sanitizeProfileRowForPublicApi(authWideRaw as Record<string, unknown> | null | undefined);
    applyAuthPublicOverlay(canonical, authSafe);
    finalizeCanonicalPublicProfile(canonical);

    // Fallback avatar desde metadata de Auth si sigue faltando.
    if (isMissingValue(canonical.avatar_url) && canonical.id) {
        try {
            const { data: authData } = await authAdmin.auth.admin.getUserById(canonical.id);
            if (authData?.user?.user_metadata?.avatar_url) {
                canonical.avatar_url = authData.user.user_metadata.avatar_url;
            }
        } catch {
            // ignore
        }
    }

    // No escribir en Live al resolver un perfil: era efecto secundario en un GET, podía pisar columnas
    // y los visitantes dependían de una copia desalineada respecto a Auth.

    return canonical;
});

export async function resolveProfileUserIdFromSlug(rawSlug: string): Promise<string | null> {
    const row = await resolvePublicProfileBySlug(rawSlug);
    return row?.id ?? null;
}
