import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import sharp from 'sharp';

// ═══════════════════════════════════════════════════════════════════════════════
// R2 Image Upload Service for GoPocket Live
// Uses same Cloudflare R2 bucket as main GoPocket app (gopocket-images)
// Generates optimized WebP thumbnails in 3 sizes
// ═══════════════════════════════════════════════════════════════════════════════

const cleanEnv = (v?: string) => (v || '').replace(/[\r\n]+/g, '').trim();

function getS3Client(): S3Client {
    const endpoint = cleanEnv(process.env.R2_ENDPOINT);
    const accessKeyId = cleanEnv(process.env.R2_ACCESS_KEY_ID);
    const secretAccessKey = cleanEnv(process.env.R2_SECRET_ACCESS_KEY);

    if (!endpoint || !accessKeyId || !secretAccessKey) {
        throw new Error('R2 environment variables not configured');
    }

    return new S3Client({
        region: 'auto',
        endpoint,
        credentials: { accessKeyId, secretAccessKey },
    });
}

function getPublicUrl(key: string): string {
    const raw = cleanEnv(process.env.R2_PUBLIC_URL) || `https://pub-${cleanEnv(process.env.CLOUDFLARE_ACCOUNT_ID)}.r2.dev`;
    const base = raw.replace(/\/$/, '');
    return `${base}/${key}`;
}

export function getR2PublicUrl(key: string): string {
    return getPublicUrl(key);
}

export function isR2Configured(): boolean {
    return !!(
        cleanEnv(process.env.R2_ENDPOINT) &&
        cleanEnv(process.env.R2_ACCESS_KEY_ID) &&
        cleanEnv(process.env.R2_SECRET_ACCESS_KEY) &&
        cleanEnv(process.env.R2_BUCKET_NAME)
    );
}

interface UploadResult {
    url: string;
    key: string;
    variants: { thumb: string; medium: string; large: string };
}

const VARIANTS = [
    { name: 'thumb', maxWidth: 260, targetBytes: 90 * 1024 },
    { name: 'medium', maxWidth: 520, targetBytes: 150 * 1024 },
    { name: 'large', maxWidth: 1080, targetBytes: 200 * 1024 },
] as const;

export async function compressWebpToTarget(
    input: Buffer,
    opts: {
        maxWidth: number;
        maxHeight: number;
        targetBytes?: number;
        minQuality?: number;
        initialQuality?: number;
        fit?: 'inside' | 'cover';
        /** Bajar calidad de a N en cada intento (default 6; portadas usan 4 para menos “bloqueo”) */
        qualityStep?: number;
        /** esfuerzo WebP 0–6, más = mejor compresión a igual calidad (más CPU) */
        webpEffort?: number;
    }
): Promise<Buffer> {
    const targetBytes = opts.targetBytes ?? 200 * 1024;
    const minQuality = opts.minQuality ?? 42;
    const qualityStep = opts.qualityStep ?? 6;
    const webpEffort = Math.min(6, Math.max(0, opts.webpEffort ?? 5));
    let quality = opts.initialQuality ?? 76;
    let width = opts.maxWidth;
    let height = opts.maxHeight;
    let best: Buffer | null = null;

    for (let pass = 0; pass < 8; pass++) {
        let localQuality = quality;
        while (localQuality >= minQuality) {
            const out = await sharp(input)
                .rotate()
                .resize({
                    width,
                    height,
                    fit: opts.fit ?? 'inside',
                    withoutEnlargement: true,
                    position: 'attention',
                })
                .webp({ quality: localQuality, effort: webpEffort })
                .toBuffer();
            best = out;
            if (out.length <= targetBytes) return out;
            localQuality -= qualityStep;
        }
        width = Math.max(420, Math.floor(width * 0.86));
        height = Math.max(220, Math.floor(height * 0.86));
        quality = Math.max(minQuality, quality - 4);
    }
    return best ?? input;
}

/**
 * Upload an image to Cloudflare R2 with auto-generated WebP thumbnails
 */
export async function uploadImageToR2(
    buffer: Buffer,
    folder: string,
    filename: string
): Promise<UploadResult> {
    const client = getS3Client();
    const bucket = cleanEnv(process.env.R2_BUCKET_NAME);
    const safeName = filename.replace(/[^a-zA-Z0-9.-]/g, '-').slice(0, 50);
    const timestamp = Date.now();
    const variants: Record<string, string> = {};

    for (const variant of VARIANTS) {
        const processed = await compressWebpToTarget(buffer, {
            maxWidth: variant.maxWidth,
            maxHeight: variant.maxWidth,
            targetBytes: variant.targetBytes,
            fit: 'inside',
        });

        const key = `${folder}/${timestamp}-${safeName}-${variant.name}.webp`;

        await client.send(new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: processed,
            ContentType: 'image/webp',
        }));

        variants[variant.name] = getPublicUrl(key);
    }

    return {
        url: variants.large,
        key: `${folder}/${timestamp}-${safeName}`,
        variants: {
            thumb: variants.thumb,
            medium: variants.medium,
            large: variants.large,
        },
    };
}

/**
 * Upload raw file (MP3, etc.) to R2 without image processing
 */
export async function uploadRawToR2(
    buffer: Buffer,
    folder: string,
    filename: string,
    contentType: string
): Promise<{ url: string; key: string }> {
    const client = getS3Client();
    const bucket = cleanEnv(process.env.R2_BUCKET_NAME);
    const safeName = filename.replace(/[^a-zA-Z0-9.-]/g, '-').slice(0, 80);
    const timestamp = Date.now();
    const key = `${folder}/${timestamp}-${safeName}`;

    await client.send(new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
    }));

    return {
        url: getPublicUrl(key),
        key,
    };
}

/**
 * Upload raw content to an explicit key (useful when the caller
 * requires deterministic paths, e.g. slide pageIndex files).
 */
export async function uploadRawToR2Key(
    buffer: Buffer,
    key: string,
    contentType: string
): Promise<{ url: string; key: string }> {
    const client = getS3Client();
    const bucket = cleanEnv(process.env.R2_BUCKET_NAME);

    await client.send(new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
    }));

    return {
        url: getPublicUrl(key),
        key,
    };
}

/** Obtiene la clave del objeto en el bucket a partir de una URL pública configurada en R2_PUBLIC_URL */
export function extractR2ObjectKeyFromPublicUrl(fullUrl: string | null | undefined): string | null {
    const raw = (fullUrl || '').trim();
    if (!raw) return null;
    const baseRaw = cleanEnv(process.env.R2_PUBLIC_URL).replace(/\/$/, '');
    if (!baseRaw) return null;
    try {
        const u = new URL(raw);
        const base = baseRaw.includes('://') ? baseRaw : `https://${baseRaw}`;
        const b = new URL(base);
        if (u.hostname.toLowerCase() !== b.hostname.toLowerCase()) return null;
        const key = decodeURIComponent(u.pathname.replace(/^\//, '')).split('?')[0];
        return key || null;
    } catch {
        return null;
    }
}

/** Portadas sociales subidas por /api/social/upload (purpose=cover) */
export function isSocialCoverKeyForUser(userId: string, key: string): boolean {
    return key.startsWith(`social/${userId}/covers/`);
}

/** Elimina la portada anterior en R2 solo si pertenece a nuestro bucket y al usuario (no borra URLs externas). */
export async function deleteUserCoverInR2IfOwned(userId: string, coverUrl: string | null | undefined): Promise<void> {
    const key = extractR2ObjectKeyFromPublicUrl(coverUrl);
    if (!key || !isSocialCoverKeyForUser(userId, key)) return;
    try {
        await deleteR2Keys([key]);
    } catch (e) {
        console.warn('[R2] deleteUserCoverInR2IfOwned:', e);
    }
}

/** Borra las 3 variantes WebP generadas por uploadImageToR2 (`key` = prefijo sin sufijo). */
export async function deleteWebpImageVariantKeysByBasePrefix(basePrefix: string | null | undefined): Promise<void> {
    const p = (basePrefix || '').trim().replace(/\/$/, '');
    if (!p) return;
    await deleteR2Keys([`${p}-thumb.webp`, `${p}-medium.webp`, `${p}-large.webp`]);
}

export async function deleteR2Keys(keys: string[]): Promise<number> {
    const sanitized = [...new Set(keys.map(k => (k || '').trim()).filter(Boolean))];
    if (sanitized.length === 0) return 0;

    const { DeleteObjectsCommand } = await import('@aws-sdk/client-s3');
    const client = getS3Client();
    const bucket = cleanEnv(process.env.R2_BUCKET_NAME);

    await client.send(new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: { Objects: sanitized.map(Key => ({ Key })) },
    }));

    return sanitized.length;
}

/**
 * Delete all objects in an R2 folder (e.g. wallpapers/sessionId)
 * Used to clean up temporary wallpapers when a live session ends
 */
export async function deleteR2Folder(folder: string): Promise<number> {
    const { ListObjectsV2Command, DeleteObjectsCommand } = await import('@aws-sdk/client-s3');
    const client = getS3Client();
    const bucket = cleanEnv(process.env.R2_BUCKET_NAME);

    const listResult = await client.send(new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: folder,
    }));

    const keys = (listResult.Contents || []).map(obj => obj.Key!).filter(Boolean);
    if (keys.length === 0) return 0;

    await client.send(new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: { Objects: keys.map(Key => ({ Key })) },
    }));

    console.log(`[R2] Deleted ${keys.length} objects from ${folder}`);
    return keys.length;
}
