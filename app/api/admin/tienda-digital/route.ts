import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { validateGlobalAdmin } from '@/lib/admin/adminAuth';

export async function GET(req: NextRequest) {
    const authHeader = req.headers.get('authorization');
    if (!authHeader) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const token = authHeader.replace('Bearer ', '');

    const adminAuth = supabaseAdminAuth();
    const { data: { user }, error: authError } = await adminAuth.auth.getUser(token);
    if (authError || !user) return NextResponse.json({ error: 'Sesión inválida' }, { status: 401 });

    const db = supabaseAdminLive();
    const { isAdmin, error: adminErr } = await validateGlobalAdmin(user.id, db);
    if (!isAdmin) return NextResponse.json({ error: adminErr || 'Permisos insuficientes' }, { status: 403 });

    // Cargar todo el catálogo (incluyendo inactivos) ordenado por reciente
    const { data: items, error } = await db
        .from('live_skins_catalog')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) {
        return NextResponse.json({ error: 'La tabla live_skins_catalog aún no existe.' }, { status: 500 });
    }

    return NextResponse.json({ items: items || [] });
}

export async function POST(req: NextRequest) {
    const authHeader = req.headers.get('authorization');
    if (!authHeader) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const token = authHeader.replace('Bearer ', '');

    const adminAuth = supabaseAdminAuth();
    const { data: { user }, error: authError } = await adminAuth.auth.getUser(token);
    if (authError || !user) return NextResponse.json({ error: 'Sesión inválida' }, { status: 401 });

    const db = supabaseAdminLive();
    const { isAdmin, error: adminErr } = await validateGlobalAdmin(user.id, db);
    if (!isAdmin) return NextResponse.json({ error: adminErr || 'Permisos insuficientes' }, { status: 403 });

    const body = await req.json();
    const { action, item_id, is_active, name, type, price_coins, url } = body;

    // Acción para habilitar/deshabilitar existente
    if (action === 'toggle_active') {
        if (!item_id) return NextResponse.json({ error: 'Falta item_id' }, { status: 400 });
        const { error: upErr } = await db.from('live_skins_catalog').update({ is_active }).eq('id', item_id);
        if (upErr) return NextResponse.json({ error: 'Error al actualizar estado' }, { status: 500 });
        return NextResponse.json({ success: true });
    }

    // Acción para crear nuevo
    if (action === 'create') {
        if (!name || !type || price_coins == null || !url) {
            return NextResponse.json({ error: 'Campos incompletos para crear artículo' }, { status: 400 });
        }
        
        const { error: insErr } = await db.from('live_skins_catalog').insert({
            name,
            type,
            price_coins: Number(price_coins),
            url,
            is_active: true
        });

        if (insErr) {
            console.error('Insert error:', insErr);
            return NextResponse.json({ error: 'Error al crear objeto digital' }, { status: 500 });
        }

        return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Acción no válida' }, { status: 400 });
}
