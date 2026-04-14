import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { getCommunityStaff } from '@/lib/communities/staff';

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string; userId: string }> }) {
    const { id: communityId, userId: targetUserId } = await ctx.params;
    const { status, role, suspendedUntil } = await req.json();

    const authHeader = req.headers.get('authorization');
    if (!authHeader) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const token = authHeader.replace('Bearer ', '');

    const adminAuth = supabaseAdminAuth();
    const {
        data: { user },
        error: authError,
    } = await adminAuth.auth.getUser(token);
    if (authError || !user) return NextResponse.json({ error: 'Sesión inválida' }, { status: 401 });

    const db = supabaseAdminLive();

    const staff = await getCommunityStaff(db as any, communityId, user.id);
    if (!staff || staff.role !== 'admin') {
        // Solo admins pueden cambiar roles o suspender; moderadores podrían permitirse según reglas
        return NextResponse.json({ error: 'Solo administradores pueden realizar esta acción' }, { status: 403 });
    }

    const updates: any = {};
    if (status) updates.status = status;
    if (role) updates.role = role;
    if (suspendedUntil) updates.suspended_until = suspendedUntil;

    // Si se banea permanentemente, a veces es útil también borrar sus posts o similar, 
    // pero por ahora solo actualizamos membresía.
    const { error } = await db
        .from('community_members')
        .update(updates)
        .eq('community_id', communityId)
        .eq('user_id', targetUserId);

    if (error) {
        console.error('Error updating member:', error);
        return NextResponse.json({ error: 'Fallo al actualizar el miembro' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string; userId: string }> }) {
    const { id: communityId, userId: targetUserId } = await ctx.params;

    const authHeader = req.headers.get('authorization');
    if (!authHeader) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const token = authHeader.replace('Bearer ', '');

    const adminAuth = supabaseAdminAuth();
    const {
        data: { user },
        error: authError,
    } = await adminAuth.auth.getUser(token);
    if (authError || !user) return NextResponse.json({ error: 'Sesión inválida' }, { status: 401 });

    const db = supabaseAdminLive();

    const staff = await getCommunityStaff(db as any, communityId, user.id);
    if (!staff || (staff.role !== 'admin' && staff.role !== 'moderator')) {
        return NextResponse.json({ error: 'No tienes permisos' }, { status: 403 });
    }

    const { error } = await db
        .from('community_members')
        .delete()
        .eq('community_id', communityId)
        .eq('user_id', targetUserId);

    if (error) return NextResponse.json({ error: 'Fallo al expulsar' }, { status: 500 });

    return NextResponse.json({ success: true });
}
