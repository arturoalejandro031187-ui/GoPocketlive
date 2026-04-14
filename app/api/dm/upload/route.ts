import { NextRequest, NextResponse } from 'next/server';
import { uploadImageToR2, uploadRawToR2, isR2Configured } from '@/lib/r2.service';
import { dmGetUser } from '../_auth';

export const dynamic = 'force-dynamic';

const MAX_IMAGE = 10 * 1024 * 1024;
const MAX_VIDEO = 80 * 1024 * 1024;
const MAX_FILE = 25 * 1024 * 1024;

function detectKind(mime: string): 'image' | 'video' | 'file' {
    if (mime.startsWith('image/')) return 'image';
    if (mime.startsWith('video/')) return 'video';
    return 'file';
}

export async function POST(req: NextRequest) {
    const user = await dmGetUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (!isR2Configured()) {
        return NextResponse.json({ error: 'Almacenamiento no configurado' }, { status: 500 });
    }

    let formData: FormData;
    try {
        formData = await req.formData();
    } catch {
        return NextResponse.json({ error: 'FormData inválido' }, { status: 400 });
    }

    const file = formData.get('file') as File | null;
    if (!file || !(file instanceof Blob)) {
        return NextResponse.json({ error: 'Falta archivo' }, { status: 400 });
    }

    const mime = file.type || 'application/octet-stream';
    const kind = detectKind(mime);
    const size = file.size;

    if (kind === 'image' && size > MAX_IMAGE) {
        return NextResponse.json({ error: 'Imagen máx. 10MB' }, { status: 400 });
    }
    if (kind === 'video' && size > MAX_VIDEO) {
        return NextResponse.json({ error: 'Vídeo máx. 80MB' }, { status: 400 });
    }
    if (kind === 'file' && size > MAX_FILE) {
        return NextResponse.json({ error: 'Archivo máx. 25MB' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const folder = `dm/${user.id}`;

    try {
        if (kind === 'image') {
            const result = await uploadImageToR2(buffer, folder, file.name || 'image');
            return NextResponse.json({
                kind: 'image' as const,
                url: result.url,
                mime: 'image/webp',
                file_name: file.name,
                size_bytes: size,
                variants: result.variants,
            });
        }

        const raw = await uploadRawToR2(buffer, folder, file.name || 'file', mime);
        return NextResponse.json({
            kind,
            url: raw.url,
            mime,
            file_name: file.name,
            size_bytes: size,
        });
    } catch (e: any) {
        console.error('[dm/upload]', e);
        return NextResponse.json({ error: e?.message || 'Error al subir' }, { status: 500 });
    }
}
