import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { getPublicSiteBaseUrl } from '@/lib/og/siteBaseUrl';
import { absolutizeMediaUrl } from '@/lib/og/absolutizeMediaUrl';

export function normText(v: unknown, max = 200): string {
    return String(v ?? '').trim().slice(0, max);
}

export function normCategory(v: unknown): string {
    return normText(v, 60).toLowerCase();
}

const GOMART_SELLER_UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** `seller` o `vendedor` en query de listados GoMart. */
export function parseGomartSellerIdParam(v: unknown): string | null {
    const t = normText(v, 40);
    if (!t || !GOMART_SELLER_UUID_RE.test(t)) return null;
    return t;
}

export function gomartSellerDisplayName(
    p: { full_name?: string | null; nickname?: string | null } | null | undefined,
): string {
    const fn = normText(p?.full_name, 200);
    const nn = normText(String(p?.nickname ?? '').replace(/^@/, ''), 100);
    return fn || nn || 'Vendedor';
}

export function parsePriceMxn(v: unknown): number {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.round(n * 100) / 100;
}

export type GomartParsedListingBody = {
    title: string;
    description: string;
    category: string;
    condition: 'nuevo' | 'usado';
    is_free: boolean;
    price_mxn: number;
    photos: string[];
};

/**
 * Misma validación que POST /api/gomart/listings (título, fotos https, categoría, etc.).
 */
export function parseGomartListingBody(body: unknown): { ok: false; error: string } | { ok: true; data: GomartParsedListingBody } {
    const b = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    const title = normText(b.title, 120);
    const description = normText(b.description, 4000);
    const category = normCategory(b.category);
    const condition = normText(b.condition, 20).toLowerCase();
    const isFree = Boolean(b.is_free) || normText(b.price, 20).toLowerCase() === 'gratis';
    const priceMxn = isFree ? 0 : parsePriceMxn(b.price);
    const photos = Array.isArray(b.photos)
        ? b.photos
              .filter((p: unknown) => typeof p === 'string' && /^https?:\/\//i.test(String(p)))
              .slice(0, 6)
        : [];

    if (title.length < 4) return { ok: false, error: 'Titulo muy corto.' };
    if (description.length < 10) return { ok: false, error: 'Descripcion muy corta.' };
    if (!category) return { ok: false, error: 'Categoria obligatoria.' };
    if (condition !== 'nuevo' && condition !== 'usado') {
        return { ok: false, error: 'Estado invalido. Usa nuevo o usado.' };
    }
    if (photos.length === 0) return { ok: false, error: 'Debes subir al menos una foto.' };

    return {
        ok: true,
        data: {
            title,
            description,
            category,
            condition: condition as 'nuevo' | 'usado',
            is_free: isFree,
            price_mxn: priceMxn,
            photos,
        },
    };
}

export async function getUserIdFromBearer(authHeader: string | null): Promise<string | null> {
    const token = authHeader?.replace(/^Bearer\s+/i, '').trim() || '';
    if (!token) return null;
    const { data, error } = await supabaseAdminAuth().auth.getUser(token);
    if (error || !data?.user?.id) return null;
    return String(data.user.id).toLowerCase();
}

/**
 * Verifica que el perfil tenga dirección completa para publicar en GoMart.
 *
 * Consulta Auth Y Live en paralelo (igual que GET /api/profile) para evitar
 * el caso donde el dato se guardó en Auth pero no en Live (fallback silencioso
 * en PUT /api/profile), lo que causaba que la validación siempre fallara
 * aunque el usuario ya hubiera completado su dirección.
 */
/** Avatar usable en `<img>` / notificaciones (rutas relativas → URL absoluta). */
export function profileAvatarAbsoluteUrl(raw: string | null | undefined): string | undefined {
    const s = String(raw ?? '').trim();
    if (!s) return undefined;
    const abs = absolutizeMediaUrl(getPublicSiteBaseUrl(), s).trim();
    if (!/^https?:\/\//i.test(abs)) return undefined;
    return abs;
}

export async function requireProfileAddressForGomart(userId: string): Promise<
    | { ok: true; city: string; state: string }
    | { ok: false; error: string }
> {
    const COLS = 'address_city, address_state, address_street, address_number';
    const [{ data: liveData }, { data: authData }] = await Promise.all([
        supabaseAdminLive().from('profiles').select(COLS).eq('id', userId).maybeSingle(),
        supabaseAdminAuth().from('profiles').select(COLS).eq('id', userId).maybeSingle(),
    ]);

    // Toma el primer valor no-vacío de Live o Auth (mismo patrón que mergeLiveAuthProfiles)
    const pick = (field: string): string => {
        const lv = normText((liveData as Record<string, unknown> | null)?.[field], 200);
        const av = normText((authData as Record<string, unknown> | null)?.[field], 200);
        return lv || av;
    };

    const city   = pick('address_city');
    const state  = pick('address_state');
    const street = pick('address_street');
    const number = pick('address_number');

    if (!city || !state || !street || !number) {
        return {
            ok: false,
            error: 'Para publicar en GoMart debes completar tu direccion en Perfil (calle, numero, ciudad y estado).',
        };
    }
    return { ok: true, city, state };
}
