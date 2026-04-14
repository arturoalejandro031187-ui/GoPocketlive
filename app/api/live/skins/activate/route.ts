import { NextRequest, NextResponse } from 'next/server';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

/**
 * POST: Activar una skin para la sesión actual
 */
export async function POST(req: NextRequest) {
    try {
        const token = req.headers.get('authorization')?.replace('Bearer ', '');
        if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const authAdmin = supabaseAuthAdmin();
        const admin = supabaseLiveDataAdmin();
        const { data: { user } } = await authAdmin.auth.getUser(token);
        if (!user) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 401 });

        const { session_id, skin_id } = await req.json();
        if (!session_id) return NextResponse.json({ error: 'ID de sesión requerido' }, { status: 400 });

        // 1. Verificar que el usuario sea el host de la sesión
        const { data: session, error: sessError } = await admin
            .from('live_sessions')
            .select('host_id')
            .eq('id', session_id)
            .single();

        if (sessError || !session) {
            return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });
        }

        if (session.host_id !== user.id) {
            return NextResponse.json({ error: 'Solo el anfitrión puede cambiar la skin' }, { status: 403 });
        }

        // 2. Si skin_id no es null, verificar propiedad
        if (skin_id) {
            const { data: owned } = await admin
                .from('user_owned_skins')
                .select('id')
                .eq('user_id', user.id)
                .eq('skin_id', skin_id)
                .maybeSingle();

            if (!owned) {
                return NextResponse.json({ error: 'No posees esta skin' }, { status: 403 });
            }
        }

        // 3. Actualizar la sesión
        const { error: updateError } = await admin
            .from('live_sessions')
            .update({ active_skin_id: skin_id })
            .eq('id', session_id);

        if (updateError) throw updateError;

        return NextResponse.json({ ok: true, message: 'Skin activada con éxito' });

    } catch (e: any) {
        console.error('[Skin Activation Error]:', e);
        return NextResponse.json({ error: e.message || 'Error interno' }, { status: 500 });
    }
}
