import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import sharp from 'sharp';
import { deleteR2Keys } from '@/lib/r2.service';

export { inferStoryMimeType } from '@/lib/stories/story-mime-infer';

// ============================================================
// Stories R2 Service — GoPocket Live
//
// Almacenamiento: Cloudflare R2 (API S3, CDN vía R2_PUBLIC_URL).
// · Imágenes: redimensionadas/comprimidas aquí (Sharp → WebP vertical).
// · Vídeo: se sube tal cual (sin Cloudflare Stream ni transcodificado en servidor);
//   la miniatura WebP la genera el cliente cuando el navegador lo permite.
//
// Valida prefijo stories/ en keys (evita path traversal).
// ============================================================

const STORY_PREFIX = 'stories/';
const MAX_IMAGE_BYTES = 600 * 1024;   // 600 KB para imágenes de historia
const MAX_VIDEO_BYTES = 10 * 1024 * 1024; // 10 MB para videos
const MAX_THUMB_BYTES = 80 * 1024;    // 80 KB thumbnail

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime', 'video/3gpp'];

const cleanEnv = (v?: string) => (v || '').replace(/[\r\n]+/g, '').trim();

function getS3Client(): S3Client {
    return new S3Client({
        region: 'auto',
        endpoint: cleanEnv(process.env.R2_ENDPOINT),
        credentials: {
            accessKeyId: cleanEnv(process.env.R2_ACCESS_KEY_ID),
            secretAccessKey: cleanEnv(process.env.R2_SECRET_ACCESS_KEY),
        },
    });
}

function getPublicUrl(key: string): string {
    const base = cleanEnv(process.env.R2_PUBLIC_URL).replace(/\/$/, '');
    return `${base}/${key}`;
}

/** Valida que una r2_key sea de stories (evita path traversal en borrado) */
export function isValidStoryKey(key: string): boolean {
    if (!key || typeof key !== 'string') return false;
    const normalized = key.replace(/\\/g, '/').trim();
    // Sin componentes ".." ni caracteres peligrosos
    if (normalized.includes('..') || normalized.includes('\0')) return false;
    return normalized.startsWith(STORY_PREFIX);
}

/** Valida tipo MIME en el servidor (no confiar solo en el cliente) */
export function validateStoryFile(mimeType: string, sizeBytes: number): { ok: true } | { ok: false; error: string } {
    const mt = mimeType.trim();
    const isImage = ALLOWED_IMAGE_TYPES.includes(mt);
    const isVideo = ALLOWED_VIDEO_TYPES.includes(mt);

    if (!isImage && !isVideo) {
        return { ok: false, error: `Tipo de archivo no permitido: ${mimeType || '(vacío)'}` };
    }
    if (isImage && sizeBytes > MAX_IMAGE_BYTES * 10) { // 6MB raw antes de comprimir
        return { ok: false, error: 'Imagen demasiado grande (máx 6 MB antes de comprimir)' };
    }
    if (isVideo && sizeBytes > MAX_VIDEO_BYTES) {
        return { ok: false, error: `Video demasiado grande (máx ${MAX_VIDEO_BYTES / 1024 / 1024} MB)` };
    }
    return { ok: true };
}

export interface StoryUploadResult {
    mediaUrl: string;
    r2Key: string;
    thumbnailUrl: string | null;
    mediaType: 'image' | 'video';
}

/**
 * Sube una IMAGEN de historia a R2 con compresión Sharp.
 * Resolución: 1080x1920 (vertical 9:16), max 600 KB
 */
export async function uploadStoryImage(
    buffer: Buffer,
    userId: string,
    mimeType: string
): Promise<StoryUploadResult> {
    // Comprimir imagen vertical (9:16 story)
    const optimized = await compressStoryImage(buffer);

    const ts = Date.now();
    const rand = Math.random().toString(36).slice(2, 8);
    const key = `${STORY_PREFIX}${userId}/${ts}-${rand}.webp`;

    await getS3Client().send(new PutObjectCommand({
        Bucket: cleanEnv(process.env.R2_BUCKET_NAME),
        Key: key,
        Body: optimized,
        ContentType: 'image/webp',
        CacheControl: 'public, max-age=86400', // 24h cache (expire al mismo tiempo que la historia)
    }));

    // Thumbnail (versión pequeña para la barra de stories)
    const thumb = await compressThumb(buffer);
    const thumbKey = `${STORY_PREFIX}${userId}/${ts}-${rand}-thumb.webp`;
    await getS3Client().send(new PutObjectCommand({
        Bucket: cleanEnv(process.env.R2_BUCKET_NAME),
        Key: thumbKey,
        Body: thumb,
        ContentType: 'image/webp',
        CacheControl: 'public, max-age=86400',
    }));

    return {
        mediaUrl: getPublicUrl(key),
        r2Key: key,
        thumbnailUrl: getPublicUrl(thumbKey),
        mediaType: 'image',
    };
}

/**
 * Sube un VIDEO de historia a R2 tal como viene (ya comprimido en cliente).
 * El servidor valida size y MIME. Genera thumbnail via primer frame si hay canvas API
 * (en serverless no hay, así que thumbnail viene del cliente como imagen opcional).
 */
export async function uploadStoryVideo(
    buffer: Buffer,
    userId: string,
    mimeType: string,
    thumbnailBuffer: Buffer | null,
): Promise<StoryUploadResult> {
    const ts = Date.now();
    const rand = Math.random().toString(36).slice(2, 8);
    const ext = mimeType === 'video/webm' ? 'webm' : 'mp4';
    const key = `${STORY_PREFIX}${userId}/${ts}-${rand}.${ext}`;

    await getS3Client().send(new PutObjectCommand({
        Bucket: cleanEnv(process.env.R2_BUCKET_NAME),
        Key: key,
        Body: buffer,
        ContentType: mimeType,
        CacheControl: 'public, max-age=86400',
    }));

    let thumbnailUrl: string | null = null;
    if (thumbnailBuffer && thumbnailBuffer.length > 0) {
        const thumb = await compressThumb(thumbnailBuffer);
        const thumbKey = `${STORY_PREFIX}${userId}/${ts}-${rand}-thumb.webp`;
        await getS3Client().send(new PutObjectCommand({
            Bucket: cleanEnv(process.env.R2_BUCKET_NAME),
            Key: thumbKey,
            Body: thumb,
            ContentType: 'image/webp',
            CacheControl: 'public, max-age=86400',
        }));
        thumbnailUrl = getPublicUrl(thumbKey);
    }

    return {
        mediaUrl: getPublicUrl(key),
        r2Key: key,
        thumbnailUrl,
        mediaType: 'video',
    };
}

/**
 * Elimina archivos de historia de R2 con validación estricta de prefijo.
 * NUNCA borra si la key no empieza con stories/
 */
export async function deleteStoryFromR2(r2Key: string, thumbnailUrl: string | null): Promise<void> {
    const keysToDelete: string[] = [];

    if (isValidStoryKey(r2Key)) {
        keysToDelete.push(r2Key);
    } else {
        console.error('[stories-r2] Key inválida ignorada:', r2Key);
    }

    // Extraer key del thumbnail si existe
    if (thumbnailUrl) {
        const base = cleanEnv(process.env.R2_PUBLIC_URL).replace(/\/$/, '');
        if (base && thumbnailUrl.startsWith(base + '/')) {
            const thumbKey = thumbnailUrl.replace(base + '/', '');
            if (isValidStoryKey(thumbKey)) keysToDelete.push(thumbKey);
        }
    }

    if (keysToDelete.length > 0) {
        await deleteR2Keys(keysToDelete);
    }
}

// ─── Helpers de compresión ──────────────────────────────────

async function compressStoryImage(input: Buffer): Promise<Buffer> {
    // 1080x1920 (vertical 9:16), max 600 KB
    let quality = 85;
    let width = 1080;
    let height = 1920;

    for (let pass = 0; pass < 6; pass++) {
        let q = quality;
        while (q >= 50) {
            const out = await sharp(input)
                .rotate()
                .resize({ width, height, fit: 'inside', withoutEnlargement: true })
                .webp({ quality: q, effort: 5 })
                .toBuffer();
            if (out.length <= MAX_IMAGE_BYTES) return out;
            q -= 8;
        }
        width = Math.max(540, Math.floor(width * 0.85));
        height = Math.max(960, Math.floor(height * 0.85));
        quality = Math.max(50, quality - 5);
    }

    // Último recurso: jpeg agresivo
    return sharp(input).rotate().resize({ width: 720, height: 1280, fit: 'inside' }).webp({ quality: 45 }).toBuffer();
}

async function compressThumb(input: Buffer): Promise<Buffer> {
    // 270x480 thumbnail, max 80 KB
    return sharp(input)
        .rotate()
        .resize({ width: 270, height: 480, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 70, effort: 4 })
        .toBuffer();
}
