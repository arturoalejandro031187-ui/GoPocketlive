import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

const cleanEnv = (v?: string) => (v || '').replace(/['"\r\n\s]+/g, '');

function getR2Client(): S3Client {
    return new S3Client({
        region: 'auto',
        endpoint: cleanEnv(process.env.R2_ENDPOINT),
        credentials: {
            accessKeyId: cleanEnv(process.env.R2_ACCESS_KEY_ID),
            secretAccessKey: cleanEnv(process.env.R2_SECRET_ACCESS_KEY),
        },
    });
}

export async function POST(req: NextRequest) {
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const adminAuth = supabaseAdminAuth();
    const { data: { user }, error: authErr } = await adminAuth.auth.getUser(token);
    if (authErr || !user) {
        return NextResponse.json({ error: 'Sesión inválida' }, { status: 401 });
    }

    const bucket = cleanEnv(process.env.R2_BUCKET_NAME);
    const publicUrl = cleanEnv(process.env.R2_PUBLIC_URL).replace(/\/$/, '');
    if (!bucket || !publicUrl) {
        return NextResponse.json({ error: 'Configuración R2 faltante' }, { status: 500 });
    }

    try {
        const formData = await req.formData();
        const file = formData.get('file') as File | null;
        if (!file) return NextResponse.json({ error: 'No se recibió archivo' }, { status: 400 });

        // Validación estricta de PDF
        if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
            return NextResponse.json({ error: 'Solo se permiten archivos PDF' }, { status: 400 });
        }
        if (file.size > 5 * 1024 * 1024) {
            return NextResponse.json({ error: 'Archivo demasiado grande (máx 5MB)' }, { status: 400 });
        }

        const buffer = Buffer.from(await file.arrayBuffer());
        
        // Validación de Magic Bytes %PDF
        const magic = buffer.slice(0, 4).toString();
        if (magic !== '%PDF') {
            return NextResponse.json({ error: 'El archivo no es un PDF válido' }, { status: 400 });
        }

        const timestamp = Date.now();
        const key = `contracts/${user.id}/contract-${timestamp}.pdf`;

        await getR2Client().send(new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: buffer,
            ContentType: 'application/pdf',
            CacheControl: 'private, no-cache',
        }));

        const url = `${publicUrl}/${key}`;

        // Actualizar perfil
        const updateData = {
            creator_contract_url: url,
            creator_contract_uploaded_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        };

        const { error: upErr } = await adminAuth.from('profiles').update(updateData).eq('id', user.id);
        if (upErr) {
            console.error('[upload-contract] DB error:', upErr);
            return NextResponse.json({ error: 'Error al actualizar el perfil' }, { status: 500 });
        }

        // Sincronizar con Live DB si aplica
        try {
            await supabaseAdminLive().from('profiles').update(updateData).eq('id', user.id);
        } catch { /* noop */ }

        return NextResponse.json({ ok: true, url }, { status: 200 });
    } catch (e: any) {
        console.error('[upload-contract] Error:', e);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}
