import { NextRequest, NextResponse } from 'next/server';
import { uploadImageToR2, isR2Configured } from '@/lib/r2.service';
import { supabaseAdmin } from '@/lib/supabase/admin';

// ═══════════════════════════════════════════════════════════════════════════════
// Upload API — Images go to Cloudflare R2 with auto WebP optimization
// Supports: event thumbnails, ad images, profile pics
// ═══════════════════════════════════════════════════════════════════════════════

/** Algunos sistemas envían PNG/JPEG con `type` vacío o application/octet-stream */
function mimeFromFilename(name: string): string | null {
    const ext = (name.split('.').pop() || '').toLowerCase();
    const map: Record<string, string> = {
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        jfif: 'image/jpeg',
        pjpeg: 'image/jpeg',
        webp: 'image/webp',
        gif: 'image/gif',
        bmp: 'image/bmp',
        svg: 'image/svg+xml',
        avif: 'image/avif',
        tif: 'image/tiff',
        tiff: 'image/tiff',
    };
    return map[ext] ?? null;
}

function mimeFromMagic(buf: Buffer): string | null {
    if (buf.length < 12) return null;
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
    if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return 'image/gif';
    if (buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50) {
        return 'image/webp';
    }
    if (buf[0] === 0x42 && buf[1] === 0x4d) return 'image/bmp';
    const head = buf.subarray(0, Math.min(256, buf.length)).toString('utf8').trimStart();
    if (head.startsWith('<svg') || head.startsWith('<?xml')) return 'image/svg+xml';
    return null;
}

function isLikelyImage(file: File, buffer: Buffer): boolean {
    const t = (file.type || '').toLowerCase();
    if (t.startsWith('image/')) return true;
    if (t === '' || t === 'application/octet-stream' || t === 'binary/octet-stream') {
        return !!(mimeFromFilename(file.name) || mimeFromMagic(buffer));
    }
    return false;
}

export async function POST(req: NextRequest) {
    try {
        // Auth check
        const authHeader = req.headers.get('authorization');
        const token = authHeader?.replace('Bearer ', '');
        if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const admin = supabaseAdmin();
        const { data: { user } } = await admin.auth.getUser(token);
        if (!user) return NextResponse.json({ error: 'Token inválido' }, { status: 401 });

        // Parse form data
        const formData = await req.formData();
        const file = formData.get('file') as File;
        const folder = (formData.get('folder') as string) || 'live-uploads';

        if (!file) return NextResponse.json({ error: 'No se proporcionó archivo' }, { status: 400 });
        if (file.size > 10 * 1024 * 1024) return NextResponse.json({ error: 'Máximo 10MB' }, { status: 400 });

        const buffer = Buffer.from(await file.arrayBuffer());
        if (!isLikelyImage(file, buffer)) {
            return NextResponse.json(
                { error: 'Solo se permiten imágenes (PNG, JPG, WebP, GIF…). Si es PNG y falla, renombra el archivo con extensión .png' },
                { status: 400 }
            );
        }

        if (!isR2Configured()) {
            return NextResponse.json(
                { error: 'R2 no configurado. Todas las imágenes deben guardarse en Cloudflare R2.' },
                { status: 500 }
            );
        }

        const result = await uploadImageToR2(buffer, folder, file.name);
        return NextResponse.json({
            url: result.url,
            key: result.key,
            variants: result.variants,
            provider: 'r2',
        });
    } catch (e: any) {
        console.error('[Upload] Error:', e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
