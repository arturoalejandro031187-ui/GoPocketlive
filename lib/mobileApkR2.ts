import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const cleanEnv = (v?: string) => (v || '').replace(/['"\r\n\s]+/g, '');

export const APK_MAX_BYTES = 200 * 1024 * 1024;

export function getMobileApkR2Client(): S3Client {
    return new S3Client({
        region: 'auto',
        endpoint: cleanEnv(process.env.R2_ENDPOINT),
        credentials: {
            accessKeyId: cleanEnv(process.env.R2_ACCESS_KEY_ID),
            secretAccessKey: cleanEnv(process.env.R2_SECRET_ACCESS_KEY),
        },
    });
}

export function getR2PublicBase(): string {
    const raw = cleanEnv(process.env.R2_PUBLIC_URL);
    return raw.replace(/\/$/, '');
}

export function publicUrlForKey(key: string): string {
    return `${getR2PublicBase()}/${key}`;
}

export function isR2ConfiguredForApk(): boolean {
    return Boolean(
        cleanEnv(process.env.R2_ENDPOINT) &&
            cleanEnv(process.env.R2_ACCESS_KEY_ID) &&
            cleanEnv(process.env.R2_SECRET_ACCESS_KEY) &&
            cleanEnv(process.env.R2_BUCKET_NAME) &&
            cleanEnv(process.env.R2_PUBLIC_URL),
    );
}

export function buildApkStorageKey(originalName: string): string {
    const safe = originalName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'app.apk';
    return `mobile/android/${Date.now()}-${Math.random().toString(36).slice(2, 10)}-${safe}`;
}

export async function presignApkUpload(key: string): Promise<{ uploadUrl: string; expiresInSeconds: number }> {
    const bucket = cleanEnv(process.env.R2_BUCKET_NAME);
    const client = getMobileApkR2Client();
    const uploadUrl = await getSignedUrl(
        client,
        new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            ContentType: 'application/vnd.android.package-archive',
            CacheControl: 'public, max-age=3600',
        }),
        { expiresIn: 60 * 20 },
    );
    return { uploadUrl, expiresInSeconds: 60 * 20 };
}

export async function deleteApkObject(key: string): Promise<void> {
    const bucket = cleanEnv(process.env.R2_BUCKET_NAME);
    if (!bucket || !key) return;
    const client = getMobileApkR2Client();
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}
