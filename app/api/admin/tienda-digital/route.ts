import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';

export async function GET(req: NextRequest) {
    const auth = await requireGlobalOrStaffMenuApi(req, 'admin_tienda_digital');
    if (auth instanceof NextResponse) return auth;
    const db = auth.db;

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
    const auth = await requireGlobalOrStaffMenuApi(req, 'admin_tienda_digital');
    if (auth instanceof NextResponse) return auth;
    const db = auth.db;

    const body = await req.json();
    const { action, item_id, is_active, name, type, price_coins, url } = body;

    if (action === 'toggle_active') {
        if (!item_id) return NextResponse.json({ error: 'Falta item_id' }, { status: 400 });
        const { error: upErr } = await db.from('live_skins_catalog').update({ is_active }).eq('id', item_id);
        if (upErr) return NextResponse.json({ error: 'Error al actualizar estado' }, { status: 500 });
        return NextResponse.json({ success: true });
    }

    if (action === 'create') {
        if (!name || !type || price_coins == null || !url) {
            return NextResponse.json({ error: 'Campos incompletos para crear artículo' }, { status: 400 });
        }

        const { error: insErr } = await db.from('live_skins_catalog').insert({
            name,
            type,
            price_coins: Number(price_coins),
            url,
            is_active: true,
        });

        if (insErr) {
            console.error('Insert error:', insErr);
            return NextResponse.json({ error: 'Error al crear objeto digital' }, { status: 500 });
        }

        return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Acción no válida' }, { status: 400 });
}
