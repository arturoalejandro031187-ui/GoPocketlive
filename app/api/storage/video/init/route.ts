import { NextRequest, NextResponse } from 'next/server';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { isR2Configured } from '@/lib/r2.service';
import {
    extFromMime,
    isAllowedUserVideoMime,
    userVideoR2Prefix,
    VIDEO_STORAGE_MAX_SINGLE_FILE_BYTES,
    VIDEO_STORAGE_FREE_QUOTA_BYTES,
} from '@/lib/storage/videoStorageCatalog';
import { resolvePublicChannel } from '@/lib/creatorChannels/resolvePublicChannel';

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
 * POST /api/storage/video/init
 * body: { filename, mimeType, size }
 * Devuelve URL firmada PUT si hay cuota disponible.
 */
export async function POST(req: NextRequest) {
    try {
        if (!isR2Configured()) {
            return NextResponse.json({ error: 'Almacenamiento R2 no configurado' }, { status: 500 });
        }

        const auth = await requireAuth(req);
        const userId = auth.effectiveUserId;
        const admin = supabaseLiveDataAdmin();

        const body = (await req.json().catch(() => null)) as {
            filename?: string;
            mimeType?: string;
            size?: number;
            /** UUID de `creator_channels` donde se guarda el archivo */
            channelId?: string;
        } | null;

        const filename = String(body?.filename || '').trim();
        let mimeType = String(body?.mimeType || '').trim().toLowerCase();
        const size = Number(body?.size || 0);

        if (!filename || !Number.isFinite(size) || size <= 0) {
            return NextResponse.json({ error: 'Datos de archivo inválidos' }, { status: 400 });
        }

        if (!mimeType) {
            if (/\.mp4$/i.test(filename)) mimeType = 'video/mp4';
            else if (/\.webm$/i.test(filename)) mimeType = 'video/webm';
            else if (/\.mov$/i.test(filename)) mimeType = 'video/quicktime';
            else if (/\.m4v$/i.test(filename)) mimeType = 'video/x-m4v';
            else if (/\.ogv$/i.test(filename) || /\.ogg$/i.test(filename)) mimeType = 'video/ogg';
        }

        if (!isAllowedUserVideoMime(mimeType)) {
            return NextResponse.json(
                { error: 'Formato no permitido. Usa MP4, WEBM, MOV/M4V u OGG (vídeo).' },
                { status: 400 },
            );
        }

        if (size > VIDEO_STORAGE_MAX_SINGLE_FILE_BYTES) {
            return NextResponse.json(
                { error: `El archivo supera el máximo por subida (${Math.floor(VIDEO_STORAGE_MAX_SINGLE_FILE_BYTES / (1024 * 1024 * 1024))} GB).` },
                { status: 400 },
            );
        }

        let { data: storage } = await admin.from('user_video_storage').select('quota_bytes, used_bytes').eq('user_id', userId).maybeSingle();
        if (!storage) {
            await admin.from('user_video_storage').insert({
                user_id: userId,
                quota_bytes: VIDEO_STORAGE_FREE_QUOTA_BYTES,
                used_bytes: 0,
            });
            storage = { quota_bytes: VIDEO_STORAGE_FREE_QUOTA_BYTES, used_bytes: 0 };
        }

        const remaining = Number(storage.quota_bytes) - Number(storage.used_bytes);
        if (remaining < size) {
            return NextResponse.json(
                {
                    error: 'Cuota insuficiente. Amplía tu plan con PocketCash en «Almacén de vídeos».',
                    code: 'QUOTA_EXCEEDED',
                    remaining_bytes: Math.max(0, remaining),
                    quota_bytes: storage.quota_bytes,
                    used_bytes: storage.used_bytes,
                },
                { status: 402 },
            );
        }

        const rawChannelId = typeof body?.channelId === 'string' ? body.channelId.trim() : '';
        let scopedChannelId: string | null = null;
        if (rawChannelId) {
            const resolved = await resolvePublicChannel(admin, rawChannelId, { viewerUserId: userId });
            if ('error' in resolved) {
                return NextResponse.json({ error: 'Canal no válido o sin acceso' }, { status: 400 });
            }
            if (resolved.channel.owner_id.toLowerCase() !== String(userId).toLowerCase()) {
                return NextResponse.json({ error: 'Este canal no te pertenece' }, { status: 403 });
            }
            if (resolved.channel.id === resolved.channel.owner_id) {
                return NextResponse.json({ error: 'Migración de canales pendiente en el servidor' }, { status: 503 });
            }
            scopedChannelId = resolved.channel.id;
        } else {
            const { data: defRow } = await admin
                .from('creator_channels')
                .select('id')
                .eq('owner_id', userId)
                .eq('is_default', true)
                .maybeSingle();
            if (defRow?.id) scopedChannelId = String(defRow.id);
        }

        const ext = extFromMime(mimeType) || 'mp4';
        const key = `${userVideoR2Prefix(userId, scopedChannelId)}${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
        const bucket = cleanEnv(process.env.R2_BUCKET_NAME);
        const publicUrl = cleanEnv(process.env.R2_PUBLIC_URL).replace(/\/$/, '');
        if (!bucket || !publicUrl) {
            return NextResponse.json({ error: 'R2 mal configurado' }, { status: 500 });
        }

        const contentType =
            ext === 'mp4'
                ? 'video/mp4'
                : ext === 'webm'
                  ? 'video/webm'
                  : ext === 'mov'
                    ? 'video/quicktime'
                    : ext === 'm4v'
                      ? 'video/x-m4v'
                      : 'video/ogg';

        const client = getR2Client();
        const uploadUrl = await getSignedUrl(
            client,
            new PutObjectCommand({
                Bucket: bucket,
                Key: key,
                ContentType: contentType,
                CacheControl: 'public, max-age=31536000',
            }),
            { expiresIn: 60 * 20 },
        );

        return NextResponse.json({
            ok: true,
            uploadUrl,
            key,
            contentType,
            fileUrl: `${publicUrl}/${key}`,
            expiresInSeconds: 60 * 20,
            channelId: scopedChannelId,
        });
    } catch (e: unknown) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
        }
        console.error('[storage/video/init]', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}
