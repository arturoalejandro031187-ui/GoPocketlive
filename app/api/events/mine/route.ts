import { NextRequest, NextResponse } from 'next/server';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

// ═══════════════════════════════════════════════════════════════════════════════
// My Events API — Returns the authenticated user's events (bypasses RLS)
// Used by /dashboard/publicaciones
// ═══════════════════════════════════════════════════════════════════════════════

export async function GET(req: NextRequest) {
    try {
        const authHeader = req.headers.get('authorization');
        const token = authHeader?.replace('Bearer ', '');
        if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const authAdmin = supabaseAuthAdmin();
        const admin = supabaseLiveDataAdmin();
        const { data: { user } } = await authAdmin.auth.getUser(token);
        if (!user) return NextResponse.json({ error: 'Token inválido' }, { status: 401 });

        const { data, error } = await admin
            .from('live_sessions')
            .select('id, title, status, event_type, viewer_count, created_at, cover_url, price, updated_at')
            .eq('host_id', user.id)
            .order('created_at', { ascending: false });

        if (error) throw error;
        return NextResponse.json({ events: data || [] });
    } catch (e: any) {
        console.error('[My Events] Error:', e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
