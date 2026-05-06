import { NextRequest, NextResponse } from 'next/server';

// Aumentar timeout a 5 minutos para dar tiempo a la transcodificación FFmpeg en Hetzner.
// El default de Vercel es 60s, insuficiente para videos grandes.
export const maxDuration = 300;
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { assertUserIsPlatformBot, canAdminOverrideBotUpload } from '@/lib/admin/botProfileGuard';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { compressWebpToTarget, deleteUserCoverInR2IfOwned } from '@/lib/r2.service';
import {
  isPostImageMime,
  isPostVideoMime,
  postVideoExtensionFromMime,
  postVideoExtensionFromName,
} from '@/lib/social/postAttachmentMedia';
import { triggerPostVideoTranscode, fetchVideoThumbnailFromTranscoder } from '@/lib/social/triggerPostVideoTranscodeServer';
import { markPostVideoPosterUrl } from '@/lib/social/postAttachmentMedia';

const cleanEnv = (v?: string) => (v || '').replace(/['"\r\n\s]+/g, '');

const POST_VIDEO_MAX_BYTES = 300 * 1024 * 1024;
const POST_IMAGE_MAX_BYTES = 15 * 1024 * 1024;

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
    if (!token) return NextResponse.json({ error: 'Unauthorized (no token)' }, { status: 401 });

    const adminAuth = supabaseAdminAuth();
    const { data: { user }, error: authErr } = await adminAuth.auth.getUser(token);
    if (authErr || !user) {
        console.error('[social/upload] Auth Error:', authErr?.message || 'No user found');
        return NextResponse.json({ error: `Unauthorized: ${authErr?.message || 'No user'}` }, { status: 401 });
    }

    const bucket = cleanEnv(process.env.R2_BUCKET_NAME);
    const publicUrl = cleanEnv(process.env.R2_PUBLIC_URL).replace(/\/$/, '');

    if (!bucket || !publicUrl) {
        console.error('[social/upload] Missing R2_BUCKET_NAME or R2_PUBLIC_URL');
        return NextResponse.json({ error: 'Servidor mal configurado (R2)' }, { status: 500 });
    }

    const formData = await req.formData();
    const files = formData.getAll('files') as File[];
    const purpose = (formData.get('purpose') as string | null)?.trim().toLowerCase() || 'post';
    const isInePurpose = purpose === 'ine_front' || purpose === 'ine_back';
    /** Portada de un canal concreto (`creator_channels`): solo sube a R2; no escribe en `profiles.cover_url`. */
    const isChannelCoverPurpose = purpose === 'channel_cover';
    const isPostPurpose =
      purpose === 'post' ||
      (!isInePurpose && purpose !== 'cover' && purpose !== 'channel_cover' && purpose !== 'avatar');

    const adminOverrideBotIdRaw = formData.get('admin_override_bot_id') as string | null;
    const adminOverrideBotId =
        typeof adminOverrideBotIdRaw === 'string' && /^[0-9a-f-]{36}$/i.test(adminOverrideBotIdRaw.trim())
            ? adminOverrideBotIdRaw.trim().toLowerCase()
            : null;
    let targetUserId = user.id;

    if (adminOverrideBotId) {
        const liveDb = supabaseAdminLive();
        const allowed = await canAdminOverrideBotUpload(liveDb, user.id);
        if (!allowed) {
            return NextResponse.json({ error: 'Prohibido' }, { status: 403 });
        }
        const botErr = await assertUserIsPlatformBot(liveDb, adminOverrideBotId);
        if (botErr) return botErr;
        targetUserId = adminOverrideBotId;
    }

    if (!files || files.length === 0) {
        return NextResponse.json({ error: 'No se enviaron archivos' }, { status: 400 });
    }
    if (isInePurpose && files.length !== 1) {
        return NextResponse.json({ error: 'La INE se sube una imagen a la vez (frente o reverso)' }, { status: 400 });
    }
    if (!isInePurpose && files.length > 15) {
        return NextResponse.json({ error: 'Máximo 15 archivos por publicación' }, { status: 400 });
    }

    let previousCoverUrl: string | null = null;
    if (purpose === 'cover') {
        const { data: row } = await adminAuth.from('profiles').select('cover_url').eq('id', targetUserId).maybeSingle();
        previousCoverUrl = (row?.cover_url as string | null) || null;
    }

    const urls: string[] = [];

    for (const file of files) {
        const buffer = Buffer.from(await file.arrayBuffer());
        const mime = (file.type || '').toLowerCase();
        const videoExtFromMime = postVideoExtensionFromMime(mime);
        const videoExtFromName = postVideoExtensionFromName(file.name);
        const isVideo =
            isPostPurpose &&
            (isPostVideoMime(mime) ||
                (!mime.startsWith('image/') &&
                    !mime &&
                    videoExtFromName !== null) ||
                (mime === 'application/octet-stream' && videoExtFromName !== null));

        if (!isPostPurpose) {
            if (!isPostImageMime(mime)) {
                return NextResponse.json({ error: 'Solo se permiten imágenes' }, { status: 400 });
            }
            if (file.size > POST_IMAGE_MAX_BYTES) {
                return NextResponse.json({ error: 'Imagen demasiado grande (máx 15MB)' }, { status: 400 });
            }
        } else if (isVideo) {
            const ext = videoExtFromMime ?? videoExtFromName;
            if (!ext) {
                return NextResponse.json(
                    { error: 'Vídeo no permitido (solo MP4, MOV, M4V, 3GP, WEBM u OGG)' },
                    { status: 400 },
                );
            }
            if (mime.startsWith('image/')) {
                return NextResponse.json({ error: 'Tipo de archivo no válido' }, { status: 400 });
            }
            if (!isPostVideoMime(mime) && mime && mime !== 'application/octet-stream') {
                return NextResponse.json({ error: 'Vídeo no permitido (solo MP4, MOV, M4V, 3GP, WEBM u OGG)' }, { status: 400 });
            }
            if (file.size > POST_VIDEO_MAX_BYTES) {
                return NextResponse.json({ error: 'Vídeo demasiado grande (máx 300MB)' }, { status: 400 });
            }

            const folder = `social/${targetUserId}`;
            const videoExt = videoExtFromMime ?? videoExtFromName ?? 'mp4';
            const key = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2)}.${videoExt}`;
            const contentType = isPostVideoMime(mime) ? mime : 'video/mp4';

            // 1. Sube el video original a R2 inmediatamente (el usuario no espera)
            await getR2Client().send(
                new PutObjectCommand({
                    Bucket: bucket,
                    Key: key,
                    Body: buffer,
                    ContentType: contentType,
                    CacheControl: 'public, max-age=31536000',
                }),
            );

            const videoUrl = `${publicUrl}/${key}`;

            // 2. Avisa a Hetzner para transcoding async (await garantiza que el job se registra
            //    antes de que Vercel devuelva la respuesta y congele el proceso).
            await triggerPostVideoTranscode(videoUrl, key);

            // 3. Intentar obtener un frame del video como poster sidecar para el OG image.
            //    Timeout corto para no bloquear la respuesta. Non-fatal: si falla el usuario
            //    igual tiene el video funcionando; el OG mostrará la imagen de marca.
            try {
                const thumbBuf = await fetchVideoThumbnailFromTranscoder(videoUrl);
                if (thumbBuf && thumbBuf.byteLength > 100) {
                    const thumbKey = `${folder}/${Date.now()}-thumb.jpg`;
                    await getR2Client().send(
                        new PutObjectCommand({
                            Bucket: bucket,
                            Key: thumbKey,
                            Body: Buffer.from(thumbBuf),
                            ContentType: 'image/jpeg',
                            CacheControl: 'public, max-age=31536000',
                        }),
                    );
                    const posterUrl = markPostVideoPosterUrl(`${publicUrl}/${thumbKey}`);
                    urls.push(videoUrl);
                    urls.push(posterUrl); // sidecar: images[1] = poster del video
                    continue;
                }
            } catch (thumbErr) {
                console.warn('[social/upload] thumbnail sidecar failed (non-fatal):', (thumbErr as Error).message);
            }

            urls.push(videoUrl);
            continue;
        } else if (!isPostImageMime(mime)) {
                return NextResponse.json(
                    { error: 'Solo imágenes o vídeos MP4, MOV, M4V, 3GP, WEBM u OGG' },
                    { status: 400 },
                );
        } else if (file.size > POST_IMAGE_MAX_BYTES) {
            return NextResponse.json({ error: 'Imagen demasiado grande (máx 15MB)' }, { status: 400 });
        }

        let optimized: Buffer;
        if (purpose === 'cover' || isChannelCoverPurpose) {
            // Portada panorámica: más píxeles (mejor en escritorio / retina) y techo de peso más alto
            // para no forzar calidad crítica; pasos de calidad finos (qualityStep 4).
            optimized = await compressWebpToTarget(buffer, {
                maxWidth: 1920,
                maxHeight: 640,
                fit: 'cover',
                targetBytes: Math.floor(1.35 * 1024 * 1024),
                initialQuality: 92,
                minQuality: 74,
                qualityStep: 4,
                webpEffort: 6,
            });
        } else if (purpose === 'avatar') {
            optimized = await compressWebpToTarget(buffer, {
                maxWidth: 400,
                maxHeight: 400,
                fit: 'cover',
                targetBytes: 150 * 1024,
                initialQuality: 85,
                minQuality: 60,
            });
        } else if (isInePurpose) {
            optimized = await compressWebpToTarget(buffer, {
                maxWidth: 1600,
                maxHeight: 1600,
                fit: 'inside',
                targetBytes: 900 * 1024,
                initialQuality: 86,
                minQuality: 62,
            });
        } else {
            // Posts / Default
            optimized = await compressWebpToTarget(buffer, {
                maxWidth: 1200,
                maxHeight: 1200,
                fit: 'inside',
                targetBytes: 350 * 1024,
                initialQuality: 82,
                minQuality: 55,
            });
        }

        const folder =
            purpose === 'cover'
                ? `social/${targetUserId}/covers`
                : isChannelCoverPurpose
                  ? `social/${targetUserId}/channel-covers`
                  : purpose === 'avatar'
                    ? `social/${targetUserId}/avatars`
                    : isInePurpose
                      ? `social/${targetUserId}/ine`
                      : `social/${targetUserId}`;
        const key = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2)}.webp`;

        await getR2Client().send(new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: optimized,
            ContentType: 'image/webp',
            CacheControl: 'public, max-age=31536000',
        }));

        urls.push(`${publicUrl}/${key}`);
    }

    if (purpose === 'avatar' && urls.length > 0) {
        const payload = { avatar_url: urls[0], updated_at: new Date().toISOString() };
        const authUp = await adminAuth.from('profiles').update(payload).eq('id', targetUserId);
        if (authUp.error) {
            console.error('[social/upload] Auth avatar update:', authUp.error.message);
        }
        const liveAdmin = supabaseAdminLive();
        const liveUp = await liveAdmin.from('profiles').update(payload).eq('id', targetUserId);
        if (liveUp.error) {
            console.warn('[social/upload] Live avatar mirror:', liveUp.error.message);
        }
    } else if (purpose === 'cover' && urls.length > 0) {
        const payload = { cover_url: urls[0], updated_at: new Date().toISOString() };
        await adminAuth.from('profiles').update(payload).eq('id', targetUserId);
        try {
            await supabaseAdminLive().from('profiles').update(payload).eq('id', targetUserId);
        } catch {
            /* noop */
        }
        if (previousCoverUrl && previousCoverUrl !== urls[0]) {
            await deleteUserCoverInR2IfOwned(targetUserId, previousCoverUrl);
        }
    }
    // purpose === 'channel_cover': solo devuelve URLs; el cliente guarda en `creator_channels` vía PATCH.

    return NextResponse.json({ urls }, { status: 200 });
}
