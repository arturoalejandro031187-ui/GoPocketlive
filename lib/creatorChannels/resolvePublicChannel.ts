import type { SupabaseClient } from '@supabase/supabase-js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type CreatorChannelRow = {
    id: string;
    owner_id: string;
    slug: string;
    display_name: string | null;
    avatar_url: string | null;
    cover_url: string | null;
    cover_focal_x: number;
    cover_focal_y: number;
    subscription_mode: string;
    canal_subscription_benefits: string | null;
    canal_subscription_price_daily: number | null;
    canal_subscription_price_weekly: number | null;
    canal_subscription_price_monthly: number | null;
    canal_subscription_price_six_months: number | null;
};

export type OwnerProfileMini = {
    id: string;
    nickname: string;
    full_name: string;
    avatar_url: string | null;
};

export type ResolvedPublicChannel = {
    channel: CreatorChannelRow;
    ownerProfile: OwnerProfileMini;
};

function numFocal(v: unknown, fallback: number): number {
    return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function mapChannelRow(row: Record<string, unknown>): CreatorChannelRow {
    return {
        id: String(row.id),
        owner_id: String(row.owner_id),
        slug: String(row.slug || ''),
        display_name: typeof row.display_name === 'string' ? row.display_name : null,
        avatar_url: typeof row.avatar_url === 'string' ? row.avatar_url : null,
        cover_url: typeof row.cover_url === 'string' ? row.cover_url : null,
        cover_focal_x: numFocal(row.cover_focal_x, 0.5),
        cover_focal_y: numFocal(row.cover_focal_y, 0.5),
        subscription_mode: typeof row.subscription_mode === 'string' ? row.subscription_mode : 'none',
        canal_subscription_benefits: typeof row.canal_subscription_benefits === 'string' ? row.canal_subscription_benefits : null,
        canal_subscription_price_daily: row.canal_subscription_price_daily as number | null,
        canal_subscription_price_weekly: row.canal_subscription_price_weekly as number | null,
        canal_subscription_price_monthly: row.canal_subscription_price_monthly as number | null,
        canal_subscription_price_six_months: row.canal_subscription_price_six_months as number | null,
    };
}

async function loadOwner(admin: SupabaseClient, ownerId: string): Promise<OwnerProfileMini | null> {
    const { data } = await admin
        .from('profiles')
        .select('id, nickname, full_name, avatar_url')
        .eq('id', ownerId)
        .maybeSingle();
    if (!data) return null;
    const p = data as Record<string, unknown>;
    return {
        id: String(p.id),
        nickname: typeof p.nickname === 'string' ? p.nickname : '',
        full_name: typeof p.full_name === 'string' ? p.full_name : '',
        avatar_url: typeof p.avatar_url === 'string' ? p.avatar_url : null,
    };
}

/**
 * Resuelve un canal público por:
 * - UUID de `creator_channels.id`
 * - UUID de perfil (dueño) → canal marcado `is_default`
 * - `slug` (único, sin importar mayúsculas)
 */
export async function resolvePublicChannel(
    admin: SupabaseClient,
    channelRef: string,
): Promise<ResolvedPublicChannel | { error: string; status: number }> {
    const ref = String(channelRef || '').trim();
    if (!ref) return { error: 'Parámetro vacío', status: 400 };

    const tryTable = async (): Promise<ResolvedPublicChannel | null> => {
        if (UUID_RE.test(ref)) {
            const { data: byChannelId, error: e1 } = await admin.from('creator_channels').select('*').eq('id', ref).maybeSingle();
            if (e1 && /relation|does not exist/i.test(e1.message || '')) return null;
            if (byChannelId) {
                const ch = mapChannelRow(byChannelId as Record<string, unknown>);
                const owner = await loadOwner(admin, ch.owner_id);
                if (!owner) return null;
                return { channel: ch, ownerProfile: owner };
            }
            const { data: defaultForOwner, error: e2 } = await admin
                .from('creator_channels')
                .select('*')
                .eq('owner_id', ref)
                .eq('is_default', true)
                .maybeSingle();
            if (e2 && /relation|does not exist/i.test(e2.message || '')) return null;
            if (defaultForOwner) {
                const ch = mapChannelRow(defaultForOwner as Record<string, unknown>);
                const owner = await loadOwner(admin, ch.owner_id);
                if (!owner) return null;
                return { channel: ch, ownerProfile: owner };
            }
            return null;
        }
        const slug = ref.toLowerCase().replace(/^\/+|\/+$/g, '');
        const { data: bySlug, error: e3 } = await admin.from('creator_channels').select('*').eq('slug', slug).maybeSingle();
        if (e3 && /relation|does not exist/i.test(e3.message || '')) return null;
        if (bySlug) {
            const ch = mapChannelRow(bySlug as Record<string, unknown>);
            const owner = await loadOwner(admin, ch.owner_id);
            if (!owner) return null;
            return { channel: ch, ownerProfile: owner };
        }
        return null;
    };

    const resolved = await tryTable();
    if (resolved) return resolved;

    // Fallback sin tabla creator_channels: comportamiento antiguo (solo perfil)
    if (!UUID_RE.test(ref)) {
        return { error: 'Canal no encontrado', status: 404 };
    }
    const { data: profile } = await admin.from('profiles').select('*').eq('id', ref).maybeSingle();
    if (!profile) return { error: 'Usuario no encontrado', status: 404 };
    const row = profile as Record<string, unknown>;
    const synthetic: CreatorChannelRow = {
        id: ref,
        owner_id: ref,
        slug: ref,
        display_name: typeof row.canal_name === 'string' ? row.canal_name : null,
        avatar_url: typeof row.canal_avatar_url === 'string' ? row.canal_avatar_url : null,
        cover_url: typeof row.canal_cover_url === 'string' ? row.canal_cover_url : null,
        cover_focal_x: numFocal(row.canal_cover_focal_x, 0.5),
        cover_focal_y: numFocal(row.canal_cover_focal_y, 0.5),
        subscription_mode: typeof row.subscription_mode === 'string' ? row.subscription_mode : 'none',
        canal_subscription_benefits: typeof row.canal_subscription_benefits === 'string' ? row.canal_subscription_benefits : null,
        canal_subscription_price_daily: row.canal_subscription_price_daily as number | null,
        canal_subscription_price_weekly: row.canal_subscription_price_weekly as number | null,
        canal_subscription_price_monthly: row.canal_subscription_price_monthly as number | null,
        canal_subscription_price_six_months: row.canal_subscription_price_six_months as number | null,
    };
    const owner = await loadOwner(admin, ref);
    if (!owner) return { error: 'Usuario no encontrado', status: 404 };
    return { channel: synthetic, ownerProfile: owner };
}
