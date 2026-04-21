import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { normalizeChannelDisplayNameForUniqueness } from '@/lib/creatorChannels/normalizeDisplayName';
import { deletionDueDateFromNowIso } from '@/lib/purge/deletionSchedule';

export const dynamic = 'force-dynamic';

const ALLOWED_MODES = ['none', 'profile_only', 'canal_only', 'unified', 'separate'] as const;

/**
 * GET — Devuelve un canal propio por id (para el panel de gestión por canal).
 */
export async function GET(
    req: NextRequest,
    ctx: { params: Promise<{ channelId: string }> },
) {
    try {
        const auth = await requireAuth(req);
        const userId = auth.effectiveUserId;
        const { channelId } = await ctx.params;
        const id = String(channelId || '').trim();
        if (!id) return NextResponse.json({ error: 'Falta channelId' }, { status: 400 });

        const admin = supabaseLiveDataAdmin();
        const { data: row, error } = await admin
            .from('creator_channels')
            .select(
                'id, owner_id, slug, display_name, avatar_url, cover_url, cover_focal_x, cover_focal_y, is_default, created_at, subscription_mode, canal_subscription_benefits, canal_subscription_price_daily, canal_subscription_price_weekly, canal_subscription_price_monthly, canal_subscription_price_six_months, publication_paused, deletion_scheduled_at',
            )
            .eq('id', id)
            .eq('owner_id', userId)
            .maybeSingle();

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        if (!row) return NextResponse.json({ error: 'Canal no encontrado' }, { status: 404 });

        return NextResponse.json({ channel: row });
    } catch (e) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
        }
        console.error('[creator-channels GET id]', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}

/**
 * PATCH — Actualiza un canal propio (nombre, portada, precios de suscripción, etc.).
 */
export async function PATCH(
    req: NextRequest,
    ctx: { params: Promise<{ channelId: string }> },
) {
    try {
        const auth = await requireAuth(req);
        const userId = auth.effectiveUserId;
        const { channelId } = await ctx.params;
        const id = String(channelId || '').trim();
        if (!id) return NextResponse.json({ error: 'Falta channelId' }, { status: 400 });

        const admin = supabaseLiveDataAdmin();
        const { data: row, error: fetchErr } = await admin
            .from('creator_channels')
            .select('id, owner_id')
            .eq('id', id)
            .maybeSingle();

        if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 });
        if (!row || String(row.owner_id).toLowerCase() !== userId.toLowerCase()) {
            return NextResponse.json({ error: 'Canal no encontrado' }, { status: 404 });
        }

        const body = await req.json().catch(() => ({}));

        const updates: Record<string, unknown> = {};

        if (typeof body.display_name === 'string') {
            const nextName = body.display_name.trim().slice(0, 120) || null;
            if (nextName) {
                const norm = normalizeChannelDisplayNameForUniqueness(nextName);
                if (norm.length > 0) {
                    const { data: siblings, error: sibErr } = await admin
                        .from('creator_channels')
                        .select('id, display_name')
                        .eq('owner_id', userId)
                        .neq('id', id);
                    if (sibErr) return NextResponse.json({ error: sibErr.message }, { status: 500 });
                    const taken = (siblings || []).some(
                        (r) =>
                            typeof r.display_name === 'string' &&
                            normalizeChannelDisplayNameForUniqueness(r.display_name) === norm,
                    );
                    if (taken) {
                        return NextResponse.json(
                            { error: 'Ya tienes otro canal con ese nombre.' },
                            { status: 409 },
                        );
                    }
                }
            }
            updates.display_name = nextName;
        }
        if (typeof body.avatar_url === 'string') {
            updates.avatar_url = body.avatar_url.trim().slice(0, 2000) || null;
        }
        if (typeof body.cover_url === 'string') {
            updates.cover_url = body.cover_url.trim().slice(0, 2000) || null;
        }
        if (body.cover_focal_x !== undefined) {
            const n = Number(body.cover_focal_x);
            if (Number.isFinite(n)) updates.cover_focal_x = Math.min(1, Math.max(0, n));
        }
        if (body.cover_focal_y !== undefined) {
            const n = Number(body.cover_focal_y);
            if (Number.isFinite(n)) updates.cover_focal_y = Math.min(1, Math.max(0, n));
        }
        if (typeof body.slug === 'string') {
            const s = body.slug
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9-]+/g, '-')
                .replace(/^-+|-+$/g, '')
                .slice(0, 64);
            if (s.length >= 2) updates.slug = s;
        }

        const rawMode = String(body.subscription_mode || '');
        if (rawMode && ALLOWED_MODES.includes(rawMode as (typeof ALLOWED_MODES)[number])) {
            updates.subscription_mode = rawMode;
        }

        if (typeof body.canal_subscription_benefits === 'string') {
            updates.canal_subscription_benefits = body.canal_subscription_benefits.trim().slice(0, 3000) || null;
        }

        function parsePrice(v: unknown): number | null {
            if (v === null || v === undefined || v === '') return null;
            const n = Number(v);
            return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
        }

        if ('canal_subscription_price_daily' in body) {
            updates.canal_subscription_price_daily = parsePrice(body.canal_subscription_price_daily);
        }
        if ('canal_subscription_price_weekly' in body) {
            updates.canal_subscription_price_weekly = parsePrice(body.canal_subscription_price_weekly);
        }
        if ('canal_subscription_price_monthly' in body) {
            updates.canal_subscription_price_monthly = parsePrice(body.canal_subscription_price_monthly);
        }
        if ('canal_subscription_price_six_months' in body) {
            updates.canal_subscription_price_six_months = parsePrice(body.canal_subscription_price_six_months);
        }

        if (typeof body.publication_paused === 'boolean') {
            updates.publication_paused = body.publication_paused;
        }
        if (body.cancel_scheduled_deletion === true) {
            updates.deletion_scheduled_at = null;
        }
        if (body.schedule_deletion === true) {
            updates.deletion_scheduled_at = deletionDueDateFromNowIso();
        }

        if (Object.keys(updates).length === 0) {
            return NextResponse.json({ error: 'Nada que actualizar' }, { status: 400 });
        }

        const { data: updated, error: upErr } = await admin
            .from('creator_channels')
            .update(updates as any)
            .eq('id', id)
            .eq('owner_id', userId)
            .select('*')
            .single();

        if (upErr) {
            if (upErr.code === '23505') {
                return NextResponse.json({ error: 'Esa URL ya está en uso' }, { status: 409 });
            }
            return NextResponse.json({ error: upErr.message }, { status: 500 });
        }

        return NextResponse.json({ ok: true, channel: updated });
    } catch (e) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
        }
        console.error('[creator-channels PATCH]', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}
