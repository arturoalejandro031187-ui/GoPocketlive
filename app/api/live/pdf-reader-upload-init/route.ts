import { PutBucketCorsCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { getR2PublicUrl, isR2Configured } from '@/lib/r2.service';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 25 * 1024 * 1024;
const cleanEnv = (v?: string) => (v || '').replace(/['"\r\n\s]+/g, '');

let corsConfigured = false;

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

async function ensureBucketCors(client: S3Client, bucket: string) {
    if (corsConfigured) return;
    await client.send(
        new PutBucketCorsCommand({
            Bucket: bucket,
            CORSConfiguration: {
                CORSRules: [
                    {
                        AllowedMethods: ['GET', 'HEAD', 'PUT', 'POST'],
                        AllowedOrigins: ['*'],
                        AllowedHeaders: ['*'],
                        ExposeHeaders: ['ETag'],
                        MaxAgeSeconds: 3600,
                    },
                ],
            },
        }),
    );
    corsConfigured = true;
}

/**
 * POST /api/live/pdf-reader-upload-init
 * Devuelve URL firmada para subir el PDF directo a R2 (evita límite de cuerpo de Vercel/Next en /api/live/upload-slide).
 */
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const body = (await req.json().catch(() => null)) as {
            sessionId?: string;
            fileName?: string;
            sizeBytes?: number;
        } | null;

        const sessionId = String(body?.sessionId || '').trim();
        const fileName = String(body?.fileName || '').trim();
        const sizeBytes = Number(body?.sizeBytes);

        if (!sessionId) {
            return NextResponse.json({ error: 'sessionId requerido' }, { status: 400 });
        }
        if (!fileName.toLowerCase().endsWith('.pdf')) {
            return NextResponse.json({ error: 'Solo se permiten archivos PDF' }, { status: 400 });
        }
        if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
            return NextResponse.json({ error: 'Tamaño de archivo inválido' }, { status: 400 });
        }
        if (sizeBytes > MAX_BYTES) {
            return NextResponse.json(
                { error: `PDF demasiado grande (máx ${MAX_BYTES / (1024 * 1024)} MB)` },
                { status: 400 },
            );
        }
        if (!isR2Configured()) {
            return NextResponse.json({ error: 'Almacenamiento R2 no configurado' }, { status: 500 });
        }

        const admin = supabaseLiveDataAdmin();
        const { data: liveSession, error: sErr } = await admin
            .from('live_sessions')
            .select('host_id')
            .eq('id', sessionId)
            .maybeSingle();

        if (sErr) return NextResponse.json({ error: sErr.message }, { status: 500 });
        if (!liveSession) return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });
        if (liveSession.host_id !== auth.effectiveUserId) {
            return NextResponse.json({ error: 'Solo el anfitrión puede subir el PDF de esta sesión' }, { status: 403 });
        }

        const bucket = cleanEnv(process.env.R2_BUCKET_NAME);
        if (!bucket) {
            return NextResponse.json({ error: 'R2 mal configurado' }, { status: 500 });
        }

        const key = `live-slides/${sessionId}/reader_${Date.now()}.pdf`;
        const client = getR2Client();
        try {
            await ensureBucketCors(client, bucket);
        } catch {
            /* sin permiso CORS o ya configurado */
        }

        const uploadUrl = await getSignedUrl(
            client,
            new PutObjectCommand({
                Bucket: bucket,
                Key: key,
                ContentType: 'application/pdf',
                CacheControl: 'public, max-age=31536000',
            }),
            { expiresIn: 60 * 15 },
        );

        const url = getR2PublicUrl(key);
        return NextResponse.json({ uploadUrl, url, path: key });
    } catch (e: unknown) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
        }
        const msg = e instanceof Error ? e.message : 'Error';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
