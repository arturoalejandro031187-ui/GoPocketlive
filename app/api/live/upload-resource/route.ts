import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { uploadRawToR2, isR2Configured, compressWebpToTarget } from '@/lib/r2.service';

export const dynamic = 'force-dynamic';

function sanitizeFileName(name: string): string {
    return name.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 180) || 'file';
}

/**
 * POST FormData: file, sessionId
 * Sube a Storage del proyecto Live (bucket live-resources), misma ruta que slides.
 */
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const formData = await req.formData();
        const file = formData.get('file') as File;
        const sessionId = formData.get('sessionId') as string;

        if (!file || !sessionId) {
            return NextResponse.json({ error: 'Missing file or sessionId' }, { status: 400 });
        }

        const admin = supabaseLiveDataAdmin();
        const { data: session, error: sErr } = await admin
            .from('live_sessions')
            .select('host_id')
            .eq('id', sessionId)
            .maybeSingle();
        if (sErr) return NextResponse.json({ error: sErr.message }, { status: 500 });
        if (!session || session.host_id !== auth.effectiveUserId) {
            return NextResponse.json({ error: 'Solo el host puede subir material' }, { status: 403 });
        }

        if (!isR2Configured()) {
            return NextResponse.json(
                { error: 'R2 no configurado. Todas las imágenes/archivos deben guardarse en Cloudflare R2.' },
                { status: 500 }
            );
        }

        const buffer = Buffer.from(await file.arrayBuffer());
        const safeName = sanitizeFileName(file.name);
        const folder = `session-materials/${sessionId}`;
        let contentType = file.type || 'application/octet-stream';
        let payload = buffer;
        let uploadName = `${Date.now()}_${safeName}`;

        // Todas las imágenes se redimensionan y comprimen antes de subir a R2.
        if (contentType.startsWith('image/')) {
            payload = await compressWebpToTarget(buffer, {
                maxWidth: 1400,
                maxHeight: 1400,
                fit: 'inside',
                targetBytes: 200 * 1024,
                initialQuality: 72,
                minQuality: 38,
            });
            contentType = 'image/webp';
            uploadName = uploadName.replace(/\.[^.]+$/, '') + '.webp';
        }

        const { url, key } = await uploadRawToR2(payload, folder, uploadName, contentType);
        const sizeStr =
            file.size > 1024 * 1024
                ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
                : `${(file.size / 1024).toFixed(0)} KB`;

        return NextResponse.json({
            url,
            key,
            name: file.name,
            size: sizeStr,
        });
    } catch (err: any) {
        console.error('[upload-resource]', err);
        return NextResponse.json({ error: err.message || 'Unknown error' }, { status: 500 });
    }
}
