import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { supabaseAdminLive, supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { validateGlobalAdmin } from '@/lib/admin/adminAuth';

export const dynamic = 'force-dynamic';

async function isPlatformAdmin(userId: string): Promise<boolean> {
    const { isAdmin } = await validateGlobalAdmin(userId, supabaseAdminLive());
    if (isAdmin) return true;
    const admin = supabaseAdmin();
    const { data } = await admin.from('admin_users').select('user_id').eq('user_id', userId).maybeSingle();
    return !!data;
}

// POST /api/admin/ban-user
// body: { action: 'suspend' | 'permanent' | 'unban', user_id, days?, reason? }
export async function POST(req: NextRequest) {
    try {
        const authHeader = req.headers.get('authorization');
        const token = authHeader?.replace('Bearer ', '');
        if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const admin = supabaseAdmin();
        const { data: { user } } = await admin.auth.getUser(token);
        if (!user) return NextResponse.json({ error: 'Token inválido' }, { status: 401 });

        if (!(await isPlatformAdmin(user.id))) {
            return NextResponse.json({ error: 'Sin permisos de administrador' }, { status: 403 });
        }

        const body = await req.json();
        const { action, user_id, days, reason } = body;

        if (!user_id) return NextResponse.json({ error: 'user_id requerido' }, { status: 400 });

        const db = supabaseLiveDataAdmin();

        // Primero desactivar sanciones previas activas para ese usuario
        await db.from('user_bans').update({ is_active: false }).eq('user_id', user_id).eq('is_active', true);

        if (action === 'unban') {
            return NextResponse.json({ ok: true, action: 'unban' });
        }

        if (action === 'suspend') {
            if (!days || isNaN(Number(days))) {
                return NextResponse.json({ error: 'Número de días requerido' }, { status: 400 });
            }
            const suspendUntil = new Date();
            suspendUntil.setDate(suspendUntil.getDate() + Number(days));

            const { error } = await db.from('user_bans').insert({
                user_id,
                banned_by: user.id,
                ban_type: 'suspended',
                suspend_until: suspendUntil.toISOString(),
                reason: reason || `Suspendido por ${days} días`,
                is_active: true,
            });
            if (error) throw error;
            return NextResponse.json({ ok: true, action: 'suspend', suspend_until: suspendUntil.toISOString() });
        }

        if (action === 'permanent') {
            const { error } = await db.from('user_bans').insert({
                user_id,
                banned_by: user.id,
                ban_type: 'permanent',
                suspend_until: null,
                reason: reason || 'Bloqueo permanente por administrador',
                is_active: true,
            });
            if (error) throw error;
            return NextResponse.json({ ok: true, action: 'permanent' });
        }

        return NextResponse.json({ error: 'Acción no válida' }, { status: 400 });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

// GET /api/admin/ban-user?user_id=xxx — Verificar si un usuario está sancionado
export async function GET(req: NextRequest) {
    try {
        const url = new URL(req.url);
        const userId = url.searchParams.get('user_id');
        if (!userId) return NextResponse.json({ is_banned: false });

        const db = supabaseLiveDataAdmin();

        const { data: ban } = await db
            .from('user_bans')
            .select('id, ban_type, suspend_until, reason, created_at')
            .eq('user_id', userId)
            .eq('is_active', true)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

        if (!ban) return NextResponse.json({ is_banned: false });

        // Si es suspensión temporal, verificar si ya expiró
        if (ban.ban_type === 'suspended' && ban.suspend_until) {
            const isExpired = new Date(ban.suspend_until) < new Date();
            if (isExpired) {
                // Expiró: desactivar automáticamente
                await db.from('user_bans').update({ is_active: false }).eq('id', ban.id);
                return NextResponse.json({ is_banned: false });
            }
        }

        return NextResponse.json({
            is_banned: true,
            ban_type: ban.ban_type,
            suspend_until: ban.suspend_until,
            reason: ban.reason,
        });
    } catch (e: any) {
        return NextResponse.json({ is_banned: false });
    }
}
