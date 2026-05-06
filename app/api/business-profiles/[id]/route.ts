import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { normalizeBusinessHandle, assertBusinessHandleAvailable } from '@/lib/business/assertBusinessHandleAvailable';
import { assertBusinessNameAvailable } from '@/lib/business/assertBusinessNameAvailable';
import {
    BUSINESS_HANDLE_CHANGE_COOLDOWN_MS,
    BUSINESS_NAME_CHANGE_COOLDOWN_MS,
    businessCooldownAllowsChange,
} from '@/lib/business/businessProfileLimits';
import { normalizeAvatarRingColor } from '@/lib/social/profileRingColor';
import { getActiveBusinessSubscription } from '@/lib/business/businessSubscription';
import { deletionDueDateFromNowIso } from '@/lib/purge/deletionSchedule';

/** Columnas públicas mínimas (sin focal ni pausa; compatibles con DB antigua). */
const PUBLIC_CORE =
    'id, name, handle, bio, avatar_url, cover_url, category, gopocket_seller_id, avatar_ring_color, is_active, created_at, owner_id, subscription_enabled, subscription_benefits, subscription_price_daily, subscription_price_weekly, subscription_price_monthly, subscription_price_six_months';

const PUBLIC_SELECT_ATTEMPTS = [
    `${PUBLIC_CORE}, cover_focal_x, cover_focal_y, publication_paused, deletion_scheduled_at`,
    `${PUBLIC_CORE}, cover_focal_x, cover_focal_y`,
    `${PUBLIC_CORE}, publication_paused, deletion_scheduled_at`,
    PUBLIC_CORE,
] as const;

const OWNER_FULL_SELECT_ATTEMPTS = [
    `${PUBLIC_CORE}, cover_focal_x, cover_focal_y, business_name_changed_at, handle_changed_at, updated_at, publication_paused, deletion_scheduled_at`,
    `${PUBLIC_CORE}, cover_focal_x, cover_focal_y, business_name_changed_at, handle_changed_at, updated_at`,
    `${PUBLIC_CORE}, publication_paused, deletion_scheduled_at, business_name_changed_at, handle_changed_at, updated_at`,
    `${PUBLIC_CORE}, business_name_changed_at, handle_changed_at, updated_at`,
] as const;

function isMissingColumnError(msg: string): boolean {
    const m = msg.toLowerCase();
    return m.includes('column') && m.includes('does not exist');
}

async function selectBusinessProfileRow(
    db: ReturnType<typeof supabaseAdminLive>,
    isUuid: boolean,
    lookupKey: string,
): Promise<{ row: Record<string, unknown> | null; error: { message: string } | null }> {
    let lastColErr: { message: string } | null = null;
    for (const selectRow of PUBLIC_SELECT_ATTEMPTS) {
        const res = isUuid
            ? await db.from('business_profiles').select(selectRow).eq('id', lookupKey).maybeSingle()
            : await db.from('business_profiles').select(selectRow).eq('handle', lookupKey).maybeSingle();
        if (!res.error) return { row: (res.data as Record<string, unknown>) ?? null, error: null };
        if (!isMissingColumnError(res.error.message || '')) {
            return { row: null, error: res.error };
        }
        lastColErr = res.error;
    }
    return { row: null, error: lastColErr };
}

async function selectOwnerFullBusinessRow(
    db: ReturnType<typeof supabaseAdminLive>,
    pid: string,
): Promise<{ row: Record<string, unknown> | null; error: { message: string } | null }> {
    let lastColErr: { message: string } | null = null;
    for (const selectRow of OWNER_FULL_SELECT_ATTEMPTS) {
        const { data, error } = await db.from('business_profiles').select(selectRow).eq('id', pid).maybeSingle();
        if (!error) return { row: (data as Record<string, unknown>) ?? null, error: null };
        if (!isMissingColumnError(error.message || '')) {
            return { row: null, error };
        }
        lastColErr = error;
    }
    return { row: null, error: lastColErr };
}

// GET /api/business-profiles/[id] — perfil público por ID o handle
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id: rawParam } = await params;
    const db = supabaseAdminLive();

    const rawId = String(rawParam || '').trim();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawId);
    const lookupKey = isUuid ? rawId.toLowerCase() : normalizeBusinessHandle(rawId);

    if (!isUuid && !lookupKey) {
        return NextResponse.json({ error: 'Handle de empresa inválido' }, { status: 400 });
    }

    const { row, error } = await selectBusinessProfileRow(db, isUuid, lookupKey);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!row) return NextResponse.json({ error: 'Perfil de empresa no encontrado' }, { status: 404 });

    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    const adminAuth = supabaseAdminAuth();
    const { data: authData } = token ? await adminAuth.auth.getUser(token) : { data: { user: null } };
    const viewer = authData?.user ?? null;

    const ownerId = (row as { owner_id: string }).owner_id;
    const isOwner = Boolean(viewer?.id && viewer.id === ownerId);
    const isActive = Boolean((row as { is_active?: boolean }).is_active);
    const pubPaused = Boolean((row as { publication_paused?: boolean }).publication_paused);

    if (!isActive && !isOwner) {
        return NextResponse.json({ error: 'Perfil de empresa no encontrado' }, { status: 404 });
    }
    if (pubPaused && !isOwner) {
        return NextResponse.json({ error: 'Perfil de empresa no encontrado' }, { status: 404 });
    }

    const pid = (row as { id: string }).id;

    if (viewer?.id && ownerId === viewer.id) {
        const { row: full, error: fullErr } = await selectOwnerFullBusinessRow(db, pid);
        if (fullErr) return NextResponse.json({ error: fullErr.message }, { status: 500 });
        if (full) return NextResponse.json({ profile: full });
    }

    if (viewer?.id) {
        const active = await getActiveBusinessSubscription(db, pid, viewer.id);
        const { publication_paused: _pp, deletion_scheduled_at: _dd, ...rest } = row as Record<string, unknown>;
        return NextResponse.json({
            profile: {
                ...rest,
                my_business_subscription: active
                    ? { active: true as const, ends_at: active.ends_at }
                    : { active: false as const, ends_at: null },
            },
        });
    }

    const { publication_paused: _p, deletion_scheduled_at: _d, ...pubOnly } = row as Record<string, unknown>;
    return NextResponse.json({ profile: pubOnly });
}

// PATCH /api/business-profiles/[id] — editar (solo el owner)
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const adminAuth = supabaseAdminAuth();
    const {
        data: { user },
        error: authErr,
    } = await adminAuth.auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const db = supabaseAdminLive();

    const { data: existing, error: exErr } = await db
        .from('business_profiles')
        .select(
            'id, owner_id, name, handle, bio, business_name_changed_at, handle_changed_at, avatar_ring_color'
        )
        .eq('id', id)
        .maybeSingle();
    if (exErr) return NextResponse.json({ error: exErr.message }, { status: 500 });
    if (!existing) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
    if (existing.owner_id !== user.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    let body: Record<string, unknown>;
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
    }

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    const nowIso = new Date().toISOString();

    if ('name' in body) {
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        if (name.length < 2 || name.length > 80) {
            return NextResponse.json({ error: 'Nombre entre 2 y 80 caracteres' }, { status: 400 });
        }
        if (name !== existing.name) {
            if (!businessCooldownAllowsChange(existing.business_name_changed_at, BUSINESS_NAME_CHANGE_COOLDOWN_MS)) {
                return NextResponse.json(
                    {
                        error:
                            'Solo puedes cambiar el nombre de la empresa una vez cada 30 días. Vuelve a intentarlo cuando cumpla el plazo.',
                    },
                    { status: 429 }
                );
            }
            const nameOk = await assertBusinessNameAvailable(db, name, id);
            if (!nameOk.ok) {
                return NextResponse.json({ error: nameOk.error }, { status: nameOk.status });
            }
            updates.name = name;
            updates.business_name_changed_at = nowIso;
        }
    }

    if ('handle' in body) {
        const raw = typeof body.handle === 'string' ? body.handle : '';
        const newH = normalizeBusinessHandle(raw);
        const oldH = normalizeBusinessHandle(existing.handle || '');
        if (newH !== oldH) {
            if (!businessCooldownAllowsChange(existing.handle_changed_at, BUSINESS_HANDLE_CHANGE_COOLDOWN_MS)) {
                return NextResponse.json(
                    {
                        error:
                            'Solo puedes cambiar el @ de la empresa una vez cada 15 días. Vuelve a intentarlo cuando cumpla el plazo.',
                    },
                    { status: 429 }
                );
            }
            const hOk = await assertBusinessHandleAvailable(db, adminAuth, newH, id);
            if (!hOk.ok) {
                return NextResponse.json({ error: hOk.error }, { status: hOk.status });
            }
            updates.handle = newH;
            updates.handle_changed_at = nowIso;
        }
    }

    const stringFields = ['bio', 'avatar_url', 'cover_url', 'category', 'gopocket_seller_id'] as const;
    for (const key of stringFields) {
        if (key in body) {
            const v = body[key];
            updates[key] = typeof v === 'string' ? v.trim() || null : v == null ? null : v;
        }
    }

    if ('bio' in updates && updates.bio && String(updates.bio).length > 500) {
        return NextResponse.json({ error: '«Sobre la empresa» máximo 500 caracteres' }, { status: 400 });
    }

    if ('avatar_ring_color' in body) {
        const key = normalizeAvatarRingColor(body.avatar_ring_color);
        updates.avatar_ring_color = key;
    }

    if (body.cover_focal_x !== undefined && body.cover_focal_x !== null && body.cover_focal_x !== '') {
        const n = Number(body.cover_focal_x);
        if (!Number.isFinite(n)) {
            return NextResponse.json({ error: 'cover_focal_x inválido' }, { status: 400 });
        }
        updates.cover_focal_x = Math.min(1, Math.max(0, n));
    }
    if (body.cover_focal_y !== undefined && body.cover_focal_y !== null && body.cover_focal_y !== '') {
        const n = Number(body.cover_focal_y);
        if (!Number.isFinite(n)) {
            return NextResponse.json({ error: 'cover_focal_y inválido' }, { status: 400 });
        }
        updates.cover_focal_y = Math.min(1, Math.max(0, n));
    }

    if ('subscription_enabled' in body) {
        updates.subscription_enabled = Boolean(body.subscription_enabled);
    }
    if ('subscription_benefits' in body) {
        const t = typeof body.subscription_benefits === 'string' ? body.subscription_benefits.trim() : '';
        updates.subscription_benefits = t.length ? t.slice(0, 2000) : null;
    }
    const priceKeys = [
        'subscription_price_daily',
        'subscription_price_weekly',
        'subscription_price_monthly',
        'subscription_price_six_months',
    ] as const;
    for (const pk of priceKeys) {
        if (!(pk in body)) continue;
        const raw = body[pk];
        if (raw == null || raw === '') {
            updates[pk] = null;
            continue;
        }
        const n = typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.'));
        if (!Number.isFinite(n) || n < 0) {
            return NextResponse.json({ error: `Precio inválido en ${pk}` }, { status: 400 });
        }
        if (n > 999_999.99) {
            return NextResponse.json({ error: 'Precio de suscripción demasiado alto' }, { status: 400 });
        }
        updates[pk] = Math.round(n * 100) / 100;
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

    const { data: updated, error: upErr } = await db
        .from('business_profiles')
        .update(updates)
        .eq('id', id)
        .select(
            'id, name, handle, bio, avatar_url, cover_url, cover_focal_x, cover_focal_y, category, gopocket_seller_id, avatar_ring_color, is_active, updated_at, business_name_changed_at, handle_changed_at, subscription_enabled, subscription_benefits, subscription_price_daily, subscription_price_weekly, subscription_price_monthly, subscription_price_six_months, publication_paused, deletion_scheduled_at'
        )
        .single();

    if (upErr) {
        const msg = upErr.message || '';
        if (/avatar_ring_color|column.*does not exist/i.test(msg)) {
            return NextResponse.json(
                {
                    error:
                        'Falta la columna avatar_ring_color en Live. Ejecuta la migración supabase/migrations/20260412140000_business_profiles_edit_limits_ring.sql en el SQL Editor del proyecto LIVE.',
                },
                { status: 503 }
            );
        }
        return NextResponse.json({ error: msg }, { status: 500 });
    }
    return NextResponse.json({ profile: updated });
}

// DELETE /api/business-profiles/[id] — soft delete (is_active = false)
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const adminAuth = supabaseAdminAuth();
    const {
        data: { user },
        error: authErr,
    } = await adminAuth.auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const db = supabaseAdminLive();

    const { data: existing } = await db.from('business_profiles').select('id, owner_id').eq('id', id).maybeSingle();

    if (!existing) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
    if (existing.owner_id !== user.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const { error: delErr } = await db
        .from('business_profiles')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('id', id);

    if (delErr) return NextResponse.json({ error: delErr.message }, { status: 500 });
    return NextResponse.json({ ok: true });
}
