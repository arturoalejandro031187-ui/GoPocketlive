import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { uploadRawToR2, isR2Configured, compressWebpToTarget } from '@/lib/r2.service';

export const dynamic = 'force-dynamic';

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

/**
 * POST multipart: file (imagen), sessionId
 * Redimensiona a marco 16:9 tipo miniatura YouTube (1280×720 cover), WebP, guarda en R2 y actualiza live_sessions.thumbnail_url.
 */
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const formData = await req.formData();
        const file = formData.get('file') as File | null;
        const sessionId = String(formData.get('sessionId') || '').trim();

        if (!file || !sessionId) {
            return NextResponse.json({ error: 'Falta archivo o sessionId' }, { status: 400 });
        }
        if (!file.type.startsWith('image/')) {
            return NextResponse.json({ error: 'Solo se permiten imágenes (JPG, PNG, WebP…)' }, { status: 400 });
        }
        if (file.size > MAX_UPLOAD_BYTES) {
            return NextResponse.json({ error: 'La imagen no debe superar 8 MB' }, { status: 400 });
        }

        const admin = supabaseLiveDataAdmin();
        const { data: session, error: sErr } = await admin
            .from('live_sessions')
            .select('host_id')
            .eq('id', sessionId)
            .maybeSingle();
        if (sErr) return NextResponse.json({ error: sErr.message }, { status: 500 });
        if (!session || session.host_id !== auth.effectiveUserId) {
            return NextResponse.json({ error: 'Solo el anfitrión puede subir la miniatura de esta sesión' }, { status: 403 });
        }

        if (!isR2Configured()) {
            return NextResponse.json(
                { error: 'Almacenamiento de imágenes no configurado (R2).' },
                { status: 500 }
            );
        }

        const buffer = Buffer.from(await file.arrayBuffer());
        const webp = await compressWebpToTarget(buffer, {
            maxWidth: 1280,
            maxHeight: 720,
            fit: 'cover',
            targetBytes: 380 * 1024,
            initialQuality: 78,
            minQuality: 40,
        });

        const { url } = await uploadRawToR2(
            webp,
            `live-thumbnails/${sessionId}`,
            `thumb-${Date.now()}.webp`,
            'image/webp'
        );

        const { error: uErr } = await admin
            .from('live_sessions')
            .update({ thumbnail_url: url, updated_at: new Date().toISOString() })
            .eq('id', sessionId);

        if (uErr) {
            console.error('[session-thumbnail] DB update:', uErr);
            return NextResponse.json({ error: uErr.message }, { status: 500 });
        }

        return NextResponse.json({ ok: true, url });
    } catch (e: any) {
        console.error('[session-thumbnail]', e);
        return NextResponse.json({ error: e?.message || 'Error al subir miniatura' }, { status: 500 });
    }
}
