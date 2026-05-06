import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { ensureUserProfilesInAuthAndLive } from '@/lib/profile/ensureUserProfiles';
import { normalizeBusinessHandle, assertBusinessHandleAvailable } from '@/lib/business/assertBusinessHandleAvailable';
import { assertBusinessNameAvailable } from '@/lib/business/assertBusinessNameAvailable';

const MAX_BUSINESS_PROFILES = 12;

const FULL_BUSINESS_SELECT =
    'id, name, handle, bio, avatar_url, cover_url, category, gopocket_seller_id, avatar_ring_color, is_active, created_at, business_name_changed_at, handle_changed_at, subscription_enabled, subscription_benefits, subscription_price_daily, subscription_price_weekly, subscription_price_monthly, subscription_price_six_months, publication_paused, deletion_scheduled_at';
const LEGACY_BUSINESS_SELECT =
    'id, name, handle, bio, avatar_url, cover_url, category, gopocket_seller_id, avatar_ring_color, is_active, created_at, business_name_changed_at, handle_changed_at, subscription_enabled, subscription_benefits, subscription_price_daily, subscription_price_weekly, subscription_price_monthly, subscription_price_six_months';

function isMissingColumnError(msg: string): boolean {
    const m = msg.toLowerCase();
    return m.includes('column') && m.includes('does not exist');
}

// GET /api/business-profiles — lista los negocios del usuario autenticado
export async function GET(req: NextRequest) {
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const adminAuth = supabaseAdminAuth();
    const { data: { user }, error: authErr } = await adminAuth.auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const db = supabaseAdminLive();
    let { data, error } = await db
        .from('business_profiles')
        .select(FULL_BUSINESS_SELECT)
        .eq('owner_id', user.id)
        .order('created_at', { ascending: true });
    if (error && isMissingColumnError(error.message || '')) {
        ({ data, error } = await db
            .from('business_profiles')
            .select(LEGACY_BUSINESS_SELECT)
            .eq('owner_id', user.id)
            .order('created_at', { ascending: true }));
    }
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Contador de notificaciones por negocio (si la tabla no existe o falla, no rompemos el listado).
    const profilesWithCounts = await Promise.all((data || []).map(async (p) => {
        let unread = 0;
        try {
            const { count, error: nErr } = await db
                .from('business_notifications')
                .select('id', { count: 'exact', head: true })
                .eq('business_profile_id', p.id)
                .eq('is_read', false);
            if (!nErr && typeof count === 'number') unread = count;
        } catch {
            unread = 0;
        }
        return { ...p, unread_notifications_count: unread };
    }));

    return NextResponse.json({ profiles: profilesWithCounts });
}

// POST /api/business-profiles — crear un nuevo perfil de empresa
export async function POST(req: NextRequest) {
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const adminAuth = supabaseAdminAuth();
    const { data: { user }, error: authErr } = await adminAuth.auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return NextResponse.json({ error: 'JSON inválido' }, { status: 400 }); }

    const name     = (typeof body.name     === 'string' ? body.name.trim()     : '');
    const handle = normalizeBusinessHandle(typeof body.handle === 'string' ? body.handle : '');
    const bio      = (typeof body.bio      === 'string' ? body.bio.trim()      : null);
    const category = (typeof body.category === 'string' ? body.category.trim() : null);
    const gopocket_seller_id = (typeof body.gopocket_seller_id === 'string' ? body.gopocket_seller_id.trim() : null);

    // Validaciones básicas
    if (!name || name.length < 2 || name.length > 80)
        return NextResponse.json({ error: 'El nombre debe tener entre 2 y 80 caracteres' }, { status: 400 });

    const db = supabaseAdminLive();
    const handleCheck = await assertBusinessHandleAvailable(db, adminAuth, handle, null);
    if (!handleCheck.ok) {
        return NextResponse.json({ error: handleCheck.error }, { status: handleCheck.status });
    }
    const nameCheck = await assertBusinessNameAvailable(db, name, null);
    if (!nameCheck.ok) {
        return NextResponse.json({ error: nameCheck.error }, { status: nameCheck.status });
    }

    // FK `business_profiles.owner_id` → `public.profiles(id)` en Live: asegurar fila espejo (misma lógica que POST /api/auth/ensure-profile).
    const ensured = await ensureUserProfilesInAuthAndLive(user);
    if (!ensured.ok) {
        return NextResponse.json({ error: ensured.error || 'No se pudo preparar tu perfil' }, { status: 500 });
    }
    if (!ensured.liveOk) {
        return NextResponse.json({
            error:
                'No se pudo sincronizar tu perfil con el proyecto Live. Recarga la página, abre tu perfil o contacta soporte; sin eso no se pueden crear negocios.',
        }, { status: 503 });
    }

    // Verificar límite de 12 perfiles
    const { data: countData, error: countErr } = await db
        .rpc('count_business_profiles', { p_owner_id: user.id });
    if (countErr) return NextResponse.json({ error: countErr.message }, { status: 500 });
    if ((countData as number) >= MAX_BUSINESS_PROFILES)
        return NextResponse.json({ error: `Límite alcanzado: máximo ${MAX_BUSINESS_PROFILES} perfiles de empresa` }, { status: 400 });

    // Crear el perfil
    const { data: newProfile, error: insertErr } = await db
        .from('business_profiles')
        .insert({
            owner_id: user.id,
            name,
            handle,
            bio: bio || null,
            category: category || null,
            gopocket_seller_id: gopocket_seller_id || null,
        })
        .select(
            'id, name, handle, bio, avatar_url, cover_url, category, gopocket_seller_id, avatar_ring_color, is_active, created_at, business_name_changed_at, handle_changed_at, subscription_enabled, subscription_benefits, subscription_price_daily, subscription_price_weekly, subscription_price_monthly, subscription_price_six_months'
        )
        .single();

    if (insertErr) {
        const msg = insertErr.message || '';
        if (msg.includes('business_profiles_owner_id_fkey')) {
            return NextResponse.json(
                {
                    error:
                        'La base de datos Live tiene owner_id enlazado a auth.users en lugar de public.profiles. ' +
                        'En el proyecto Supabase LIVE ejecuta la migración supabase/migrations/20260411150000_business_profiles_owner_fk_profiles.sql ' +
                        '(o pega su contenido en el SQL Editor) y vuelve a intentar.',
                },
                { status: 503 }
            );
        }
        return NextResponse.json({ error: msg }, { status: 500 });
    }
    
    const profileWithCount = { ...newProfile, unread_notifications_count: 0 };
    return NextResponse.json({ profile: profileWithCount }, { status: 201 });
}
