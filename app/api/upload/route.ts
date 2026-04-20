import { NextRequest, NextResponse } from 'next/server';
import { uploadImageToR2, isR2Configured } from '@/lib/r2.service';
import { supabaseAdmin } from '@/lib/supabase/admin';

// ═══════════════════════════════════════════════════════════════════════════════
// Upload API — Images go to Cloudflare R2 with auto WebP optimization
// Supports: event thumbnails, ad images, profile pics
// ═══════════════════════════════════════════════════════════════════════════════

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
        if (!file.type.startsWith('image/')) return NextResponse.json({ error: 'Solo se permiten imágenes' }, { status: 400 });
        if (file.size > 10 * 1024 * 1024) return NextResponse.json({ error: 'Máximo 10MB' }, { status: 400 });

        const buffer = Buffer.from(await file.arrayBuffer());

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
