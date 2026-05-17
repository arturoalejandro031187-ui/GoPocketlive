import { NextRequest, NextResponse } from 'next/server';
import { deleteR2Folder, isR2Configured, uploadRawToR2Key, compressWebpToTarget } from '@/lib/r2.service';

/**
 * POST /api/live/upload-slide
 * Recibe una imagen JPEG (como blob) de una página PDF renderizada,
 * la sube al bucket live-resources bajo live-slides/{sessionId}/{pageIndex}.jpg
 * y devuelve la URL pública.
 *
 * Body: FormData { file: Blob, sessionId: string, pageIndex: number }
 */
export async function POST(req: NextRequest) {
    try {
        const formData = await req.formData();
        const file = formData.get('file') as File;
        const sessionId = formData.get('sessionId') as string;
        const type = formData.get('type') as string | null;
        const pageIndex = formData.get('pageIndex') as string | null;

        if (!file || !sessionId) {
            return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
        }
        if (!isR2Configured()) {
            return NextResponse.json(
                { error: 'R2 no configurado. Todas las imágenes deben guardarse en Cloudflare R2.' },
                { status: 500 }
            );
        }

        let path: string;
        let contentType: string;

        if (type === 'reader') {
            // PDF completo: el cliente usa /api/live/pdf-reader-upload-init + PUT a R2 (evita límite de cuerpo en Vercel).
            // Mantener por compatibilidad / herramientas internas.
            path = `live-slides/${sessionId}/reader_${Date.now()}.pdf`;
            contentType = 'application/pdf';
        } else {
            // Slide image (JPEG page)
            if (pageIndex === null || pageIndex === undefined) {
                return NextResponse.json({ error: 'Missing pageIndex for slide upload' }, { status: 400 });
            }
            path = `live-slides/${sessionId}/${pageIndex}.webp`;
            contentType = 'image/webp';
        }

        const original = Buffer.from(await file.arrayBuffer());
        let payload = original;
        let finalContentType = contentType;
        let finalPath = path;

        // Reader PDF no se toca. Imágenes de slides sí se optimizan.
        if (type !== 'reader' && contentType.startsWith('image/')) {
            payload = await compressWebpToTarget(original, {
                maxWidth: 1600,
                maxHeight: 1600,
                fit: 'inside',
                targetBytes: 200 * 1024,
                initialQuality: 70,
                minQuality: 36,
            });
            finalContentType = 'image/webp';
            finalPath = `live-slides/${sessionId}/${pageIndex}.webp`;
        }

        const { url, key } = await uploadRawToR2Key(payload, finalPath, finalContentType);
        return NextResponse.json({ url, path: key });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || 'Unknown error' }, { status: 500 });
    }
}

/**
 * DELETE /api/live/upload-slide?sessionId=xxx
 * Limpia todas las slides de un live al terminar la sesión.
 */
export async function DELETE(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const sessionId = searchParams.get('sessionId');

        if (!sessionId) {
            return NextResponse.json({ error: 'Missing sessionId' }, { status: 400 });
        }
        if (!isR2Configured()) {
            return NextResponse.json(
                { error: 'R2 no configurado. No se puede limpiar slides.' },
                { status: 500 }
            );
        }

        const deleted = await deleteR2Folder(`live-slides/${sessionId}/`);
        console.log(`[cleanup-slides] Deleted ${deleted} slides for session ${sessionId}`);
        return NextResponse.json({ deleted });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || 'Unknown error' }, { status: 500 });
    }
}
