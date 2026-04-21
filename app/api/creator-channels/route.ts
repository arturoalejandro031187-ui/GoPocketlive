import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { normalizeChannelDisplayNameForUniqueness } from '@/lib/creatorChannels/normalizeDisplayName';

export const dynamic = 'force-dynamic';

function slugify(input: string): string {
    const s = input
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48);
    return s || 'canal';
}

/**
 * GET — Lista los canales del usuario autenticado (máx. 6).
 */
export async function GET(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const userId = auth.effectiveUserId;
        const admin = supabaseLiveDataAdmin();

        const { data, error } = await admin
            .from('creator_channels')
            .select(
                'id, owner_id, slug, display_name, avatar_url, cover_url, cover_focal_x, cover_focal_y, is_default, created_at, subscription_mode, canal_subscription_benefits, canal_subscription_price_daily, canal_subscription_price_weekly, canal_subscription_price_monthly, canal_subscription_price_six_months, publication_paused, deletion_scheduled_at',
            )
            .eq('owner_id', userId)
            .order('is_default', { ascending: false })
            .order('created_at', { ascending: true });

        if (error) {
            if (/relation|does not exist/i.test(error.message)) {
                return NextResponse.json({ channels: [] });
            }
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ channels: data || [] });
    } catch (e) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
        }
        console.error('[creator-channels GET]', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}

/**
 * POST — Crea un canal nuevo (máx. 6 en total).
 * body: { display_name: string, slug?: string }
 */
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const userId = auth.effectiveUserId;
        const admin = supabaseLiveDataAdmin();

        const body = await req.json().catch(() => ({}));
        const displayName = typeof body.display_name === 'string' ? body.display_name.trim().slice(0, 120) : '';
        if (!displayName) {
            return NextResponse.json({ error: 'Indica un nombre para el canal' }, { status: 400 });
        }

        const { count: nRaw, error: cErr } = await admin
            .from('creator_channels')
            .select('id', { count: 'exact', head: true })
            .eq('owner_id', userId);

        if (cErr && !/relation|does not exist/i.test(cErr.message)) {
            return NextResponse.json({ error: cErr.message }, { status: 500 });
        }
        const n = typeof nRaw === 'number' ? nRaw : 0;
        if (n >= 6) {
            return NextResponse.json({ error: 'Ya tienes el máximo de 6 canales' }, { status: 400 });
        }

        const normNew = normalizeChannelDisplayNameForUniqueness(displayName);
        if (normNew.length > 0) {
            const { data: existingRows, error: exErr } = await admin
                .from('creator_channels')
                .select('id, display_name')
                .eq('owner_id', userId);
            if (exErr && !/relation|does not exist/i.test(exErr.message)) {
                return NextResponse.json({ error: exErr.message }, { status: 500 });
            }
            const clash = (existingRows || []).some(
                (r) =>
                    typeof r.display_name === 'string' &&
                    normalizeChannelDisplayNameForUniqueness(r.display_name) === normNew,
            );
            if (clash) {
                return NextResponse.json(
                    { error: 'Ya tienes un canal con ese nombre. Elige otro distinto.' },
                    { status: 409 },
                );
            }
        }

        let slug = typeof body.slug === 'string' ? slugify(body.slug) : slugify(displayName);
        slug = `${slug}-${Math.random().toString(36).slice(2, 8)}`;

        const { data: prof } = await admin
            .from('profiles')
            .select('subscription_mode, canal_subscription_benefits, canal_subscription_price_daily, canal_subscription_price_weekly, canal_subscription_price_monthly, canal_subscription_price_six_months')
            .eq('id', userId)
            .maybeSingle();

        const p = (prof || {}) as Record<string, unknown>;

        const { data: inserted, error: insErr } = await admin
            .from('creator_channels')
            .insert({
                owner_id: userId,
                slug,
                display_name: displayName,
                is_default: false,
                subscription_mode: typeof p.subscription_mode === 'string' ? p.subscription_mode : 'none',
                canal_subscription_benefits: typeof p.canal_subscription_benefits === 'string' ? p.canal_subscription_benefits : null,
                canal_subscription_price_daily: p.canal_subscription_price_daily as number | null,
                canal_subscription_price_weekly: p.canal_subscription_price_weekly as number | null,
                canal_subscription_price_monthly: p.canal_subscription_price_monthly as number | null,
                canal_subscription_price_six_months: p.canal_subscription_price_six_months as number | null,
            } as any)
            .select('*')
            .single();

        if (insErr) {
            if (insErr.code === '23505') {
                return NextResponse.json({ error: 'Ese identificador de URL ya existe. Prueba otro nombre.' }, { status: 409 });
            }
            return NextResponse.json({ error: insErr.message }, { status: 500 });
        }

        return NextResponse.json({ ok: true, channel: inserted });
    } catch (e) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
        }
        console.error('[creator-channels POST]', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}
