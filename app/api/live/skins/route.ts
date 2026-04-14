import { NextRequest, NextResponse } from 'next/server';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { validateGlobalAdmin } from '@/lib/admin/adminAuth';

/**
 * GET: Obtener catálogo de skins y cuáles posee el usuario
 */
export async function GET(req: NextRequest) {
    try {
        const token = req.headers.get('authorization')?.replace('Bearer ', '');
        const authAdmin = supabaseAuthAdmin();
        const admin = supabaseLiveDataAdmin();
        
        let userId: string | null = null;
        if (token) {
            const { data: { user } } = await authAdmin.auth.getUser(token);
            userId = user?.id || null;
        }

        // 1. Obtener catálogo
        const { data: catalog, error: catError } = await admin
            .from('live_skins_catalog')
            .select('*')
            .eq('is_active', true)
            .order('price_coins', { ascending: true });

        if (catError) throw catError;

        // 2. Obtener skins propiedad del usuario
        let ownedIds: string[] = [];
        let isGlobalAdmin = false;
        
        if (userId) {
            const { data: owned } = await admin
                .from('user_owned_skins')
                .select('skin_id')
                .eq('user_id', userId);
            ownedIds = (owned || []).map(o => o.skin_id);
            
            const { isAdmin } = await validateGlobalAdmin(userId, admin);
            if (isAdmin) isGlobalAdmin = true;
        }

        const skins = (catalog || []).map(s => ({
            ...s,
            is_owned: isGlobalAdmin ? true : ownedIds.includes(s.id)
        }));

        return NextResponse.json({ ok: true, skins });

    } catch (e: any) {
        console.error('[Skins API Error]:', e);
        return NextResponse.json({ error: e.message || 'Error interno' }, { status: 500 });
    }
}
