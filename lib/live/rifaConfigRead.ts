import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';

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

/** Config rifa guardada en R2 (`live-configs/{sessionId}/rifa.json`). */
export async function readRifaConfigFromR2(sessionId: string): Promise<Record<string, unknown>> {
    const bucket = cleanEnv(process.env.R2_BUCKET_NAME);
    if (!bucket) return {};
    const key = `live-configs/${sessionId}/rifa.json`;
    try {
        const out = await getR2Client().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        if (!out.Body) return {};
        const txt = await streamToString(out.Body);
        const parsed = JSON.parse(txt);
        return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch (e: any) {
        if (e?.name === 'NoSuchKey' || e?.$metadata?.httpStatusCode === 404) return {};
        return {};
    }
}
