import { NextRequest, NextResponse } from 'next/server';
import { uploadRawToR2, isR2Configured } from '@/lib/r2.service';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

/**
 * POST /api/upload/soundboard
 * Sube MP3 al soundboard del live.
 * Body: FormData con file (MP3) y sessionId
 *
 * Soundboard: solo R2, sin fallback a Supabase Storage.
 */
export async function POST(req: NextRequest) {
    try {
        const authHeader = req.headers.get('authorization');
        const token = authHeader?.replace('Bearer ', '');
        if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const authAdmin = supabaseAuthAdmin();
        const admin = supabaseLiveDataAdmin();
        const { data: { user } } = await authAdmin.auth.getUser(token);
        if (!user) return NextResponse.json({ error: 'Token inválido' }, { status: 401 });

        const formData = await req.formData();
        const file = formData.get('file') as File;
        const sessionId = formData.get('sessionId') as string;

        if (!file) return NextResponse.json({ error: 'No se proporcionó archivo' }, { status: 400 });
        if (!sessionId) return NextResponse.json({ error: 'sessionId requerido' }, { status: 400 });

        const allowed = ['audio/mpeg', 'audio/mp3', 'audio/x-mpeg'];
        if (!allowed.includes(file.type) && !file.name.toLowerCase().endsWith('.mp3')) {
            return NextResponse.json({ error: 'Solo se permiten archivos MP3' }, { status: 400 });
        }
        if (file.size > 5 * 1024 * 1024) return NextResponse.json({ error: 'Máximo 5MB' }, { status: 400 });

        if (!isR2Configured()) {
            return NextResponse.json(
                { error: 'Almacenamiento R2 no configurado. Contacta al administrador.' },
                { status: 500 },
            );
        }

        const { data: session } = await admin.from('live_sessions').select('host_id').eq('id', sessionId).single();
        if (!session || session.host_id !== user.id) {
            return NextResponse.json({ error: 'Solo el host puede subir audios' }, { status: 403 });
        }

        const buffer = Buffer.from(await file.arrayBuffer());
        const result = await uploadRawToR2(buffer, `soundboard/${sessionId}`, file.name, 'audio/mpeg');

        const name = file.name.replace(/\.[^.]+$/, '') || 'Audio';
        const { data: inserted, error } = await admin
            .from('live_soundboard_audios')
            .insert({ session_id: sessionId, url: result.url, name })
            .select('id, url, name')
            .single();

        if (error) throw error;

        return NextResponse.json({ id: inserted.id, url: inserted.url, name: inserted.name });
    } catch (e: any) {
        console.error('[Upload Soundboard] Error:', e);
        return NextResponse.json({ error: e.message || 'Error al subir' }, { status: 500 });
    }
}
