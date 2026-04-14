import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';

const cleanEnv = (v?: string) => (v || '').replace(/['"\r\n\s]+/g, '');

function getR2Client(): S3Client {
    const endpoint = cleanEnv(process.env.R2_ENDPOINT);
    const accessKeyId = cleanEnv(process.env.R2_ACCESS_KEY_ID);
    const secretAccessKey = cleanEnv(process.env.R2_SECRET_ACCESS_KEY);
    return new S3Client({
        region: 'auto',
        endpoint,
        credentials: { accessKeyId, secretAccessKey },
    });
}

const streamToString = async (stream: any) =>
    await new Promise<string>((resolve, reject) => {
        const chunks: Buffer[] = [];
        stream.on('data', (chunk: Buffer | Uint8Array) => chunks.push(Buffer.from(chunk)));
        stream.on('error', reject);
        stream.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    });

async function readRifaConfig(sessionId: string): Promise<Record<string, unknown>> {
    const bucket = cleanEnv(process.env.R2_BUCKET_NAME);
    if (!bucket) return {};
    const key = `live-configs/${sessionId}/rifa.json`;
    try {
        const out = await getR2Client().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        if (!out.Body) return {};
        const txt = await streamToString(out.Body);
        const parsed = JSON.parse(txt);
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e: any) {
        if (e?.name === 'NoSuchKey' || e?.$metadata?.httpStatusCode === 404) return {};
        return {};
    }
}

export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const sessionId = String(searchParams.get('session_id') || '').trim();
        if (!sessionId) return NextResponse.json({ error: 'session_id requerido' }, { status: 400 });
        const config = await readRifaConfig(sessionId);
        return NextResponse.json({ ok: true, config });
    } catch (e: any) {
        return NextResponse.json({ error: e?.message || 'Error inesperado' }, { status: 500 });
    }
}

export async function PATCH(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const admin = supabaseLiveDataAdmin();
        const body = await req.json();

        const sessionId = String(body?.session_id || '').trim();
        if (!sessionId) {
            return NextResponse.json({ error: 'session_id requerido' }, { status: 400 });
        }

        const { data: session, error: sessionError } = await admin
            .from('live_sessions')
            .select('id, host_id')
            .eq('id', sessionId)
            .maybeSingle();

        if (sessionError) return NextResponse.json({ error: sessionError.message }, { status: 500 });
        if (!session) return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });
        if (session.host_id !== auth.effectiveUserId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 });

        const patchConfig = body?.event_config && typeof body.event_config === 'object' ? body.event_config : {};
        const prevConfig = await readRifaConfig(sessionId);
        const mergedConfig = { ...prevConfig, ...patchConfig };

        const nextPrice = Number.parseFloat(String(body?.price ?? '0'));
        const safePrice = Number.isFinite(nextPrice) ? nextPrice : 0;

        const { error: updateError } = await admin
            .from('live_sessions')
            .update({ price: safePrice })
            .eq('id', sessionId);

        if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });
        const bucket = cleanEnv(process.env.R2_BUCKET_NAME);
        if (!bucket) return NextResponse.json({ error: 'R2_BUCKET_NAME no configurado' }, { status: 500 });
        const key = `live-configs/${sessionId}/rifa.json`;
        await getR2Client().send(
            new PutObjectCommand({
                Bucket: bucket,
                Key: key,
                Body: Buffer.from(JSON.stringify(mergedConfig)),
                ContentType: 'application/json',
            })
        );
        return NextResponse.json({ ok: true });
    } catch (e: any) {
        return NextResponse.json({ error: e?.message || 'Error inesperado' }, { status: 500 });
    }
}
