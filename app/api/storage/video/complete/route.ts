import { NextRequest, NextResponse } from 'next/server';
import { HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { isR2Configured } from '@/lib/r2.service';
import { userVideoR2Prefix } from '@/lib/storage/videoStorageCatalog';
import {
    shouldTranscodePostVideoKey,
    triggerPostVideoTranscode,
} from '@/lib/social/triggerPostVideoTranscodeServer';

export const dynamic = 'force-dynamic';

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

/**
 * POST /api/storage/video/complete
 * body: { key, title? }
 * Tras PUT a R2, registra el archivo y descuenta de la cuota lógica (used_bytes).
 */
export async function POST(req: NextRequest) {
    try {
        if (!isR2Configured()) {
            return NextResponse.json({ error: 'R2 no configurado' }, { status: 500 });
        }

        const auth = await requireAuth(req);
        const userId = auth.effectiveUserId;
        const admin = supabaseLiveDataAdmin();

        const body = (await req.json().catch(() => null)) as {
            key?: string;
            title?: string;
            description?: string;
            thumbnail_url?: string;
            thumbnail_r2_key?: string;
            visibility?: string;
            channelId?: string;
        } | null;
        const key = String(body?.key || '').trim();
        const title = typeof body?.title === 'string' ? body.title : '';
        const description = typeof body?.description === 'string' ? body.description.trim().slice(0, 2000) : '';
        const thumbnailUrl = typeof body?.thumbnail_url === 'string' ? body.thumbnail_url.trim().slice(0, 2000) : '';
        const thumbnailR2Key = typeof body?.thumbnail_r2_key === 'string' ? body.thumbnail_r2_key.trim().slice(0, 500) : '';
        const rawVisibility = String(body?.visibility || 'public');
        const visibility = ['public', 'subscribers', 'private'].includes(rawVisibility) ? rawVisibility : 'public';

        if (!key) {
            return NextResponse.json({ error: 'Falta key' }, { status: 400 });
        }

        const channelIdRaw = typeof body?.channelId === 'string' ? body.channelId.trim() : '';
        const legacyPrefix = userVideoR2Prefix(userId);
        const scopedPrefix = channelIdRaw ? userVideoR2Prefix(userId, channelIdRaw) : null;
        const keyOk =
            key.startsWith(legacyPrefix) || (scopedPrefix ? key.startsWith(scopedPrefix) : false);
        if (!keyOk) {
            return NextResponse.json({ error: 'Clave no válida para este usuario' }, { status: 403 });
        }

        const bucket = cleanEnv(process.env.R2_BUCKET_NAME);
        const publicBase = cleanEnv(process.env.R2_PUBLIC_URL).replace(/\/$/, '');
        if (!bucket || !publicBase) {
            return NextResponse.json({ error: 'R2 mal configurado' }, { status: 500 });
        }

        const client = getR2Client();
        let contentLength = 0;
        let contentType = '';
        try {
            const head = await client.send(
                new HeadObjectCommand({
                    Bucket: bucket,
                    Key: key,
                }),
            );
            contentLength = Number(head.ContentLength || 0);
            contentType = String(head.ContentType || '').trim();
        } catch {
            return NextResponse.json(
                { error: 'No se encontró el archivo en R2. Espera unos segundos y reintenta, o vuelve a subir.' },
                { status: 400 },
            );
        }

        if (!contentLength || contentLength <= 0) {
            return NextResponse.json({ error: 'Archivo vacío o no disponible' }, { status: 400 });
        }

        const publicUrl = `${publicBase}/${key}`;

        const pChannelId =
            channelIdRaw ||
            (() => {
                const m = /^user-videos\/[^/]+\/([0-9a-f-]{36})\//i.exec(key);
                return m?.[1] || '';
            })();

        const { data: rpcResult, error: rpcErr } = await admin.rpc('storage_video_complete_upload', {
            p_user_id: userId,
            p_key: key,
            p_bytes: contentLength,
            p_title: title.slice(0, 200),
            p_public_url: publicUrl,
            p_content_type: contentType,
            p_description: description || null,
            p_thumbnail_url: thumbnailUrl || null,
            p_thumbnail_r2_key: thumbnailR2Key || null,
            p_visibility: visibility,
            p_channel_id: pChannelId || null,
        });

        if (rpcErr) {
            console.error('[storage/video/complete] rpc', rpcErr);
            return NextResponse.json({ error: 'Error al registrar el archivo' }, { status: 500 });
        }

        const row = rpcResult as {
            ok?: boolean;
            error?: string;
            file_id?: string;
            used_bytes?: number;
            quota_bytes?: number;
        } | null;

        if (!row?.ok) {
            const err = row?.error || 'unknown';
            if (err === 'quota_exceeded') {
                return NextResponse.json(
                    {
                        error: 'El archivo supera tu cuota restante. Compra más almacenamiento o borra vídeos.',
                        code: 'QUOTA_EXCEEDED',
                    },
                    { status: 402 },
                );
            }
            if (err === 'duplicate_key') {
                return NextResponse.json({ error: 'Este archivo ya estaba registrado.' }, { status: 409 });
            }
            return NextResponse.json({ error: 'No se pudo completar el registro' }, { status: 400 });
        }

        /** Misma cola que posts sociales: MOV/HEVC/WebM del almacén de canal → H.264 en worker. */
        const ctLower = contentType.toLowerCase();
        if (ctLower.startsWith('video/') && shouldTranscodePostVideoKey(key)) {
            await triggerPostVideoTranscode(publicUrl, key);
        }

        return NextResponse.json({
            ok: true,
            file_id: row.file_id,
            used_bytes: row.used_bytes,
            public_url: publicUrl,
            bytes: contentLength,
        });
    } catch (e: unknown) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
        }
        console.error('[storage/video/complete]', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}
