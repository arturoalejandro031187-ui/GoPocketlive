import { NextRequest, NextResponse } from 'next/server';
import { PutBucketCorsCommand, S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { supabaseAdminAuth } from '@/lib/supabase/multi-client';
import {
  isPostVideoMime,
  postVideoExtensionFromMime,
  postVideoExtensionFromName,
} from '@/lib/social/postAttachmentMedia';

const POST_VIDEO_MAX_BYTES = 300 * 1024 * 1024;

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

let corsConfigured = false;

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

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  const token = authHeader?.replace('Bearer ', '');
  if (!token) return NextResponse.json({ error: 'Unauthorized (no token)' }, { status: 401 });

  const adminAuth = supabaseAdminAuth();
  const { data: { user }, error: authErr } = await adminAuth.auth.getUser(token);
  if (authErr || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const bucket = cleanEnv(process.env.R2_BUCKET_NAME);
  const publicUrl = cleanEnv(process.env.R2_PUBLIC_URL).replace(/\/$/, '');
  if (!bucket || !publicUrl) {
    return NextResponse.json({ error: 'Servidor mal configurado (R2)' }, { status: 500 });
  }

  const body = (await req.json().catch(() => null)) as {
    filename?: string;
    mimeType?: string;
    size?: number;
  } | null;

  const filename = String(body?.filename || '').trim();
  const mimeType = String(body?.mimeType || '').trim().toLowerCase();
  const size = Number(body?.size || 0);

  if (!filename || !Number.isFinite(size) || size <= 0) {
    return NextResponse.json({ error: 'Datos de archivo inválidos' }, { status: 400 });
  }
  if (size > POST_VIDEO_MAX_BYTES) {
    return NextResponse.json({ error: 'Vídeo demasiado grande (máx 300MB)' }, { status: 400 });
  }

  const ext = postVideoExtensionFromMime(mimeType) ?? postVideoExtensionFromName(filename);
  const validByMime = mimeType ? isPostVideoMime(mimeType) : false;
  const validByExt = Boolean(ext);
  if (!validByMime && !validByExt) {
    return NextResponse.json({ error: 'Vídeo no permitido (solo MP4, WEBM u OGG)' }, { status: 400 });
  }

  const key = `social/${user.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  const contentType =
    ext === 'mp4'
      ? 'video/mp4'
      : ext === 'webm'
        ? 'video/webm'
        : ext === 'ogg'
          ? 'video/ogg'
          : ext === 'mov'
            ? 'video/quicktime'
            : 'video/x-m4v';
  const client = getR2Client();
  try {
    await ensureBucketCors(client, bucket);
  } catch {
    // Si no hay permiso para mutar CORS, intentamos continuar.
    // El cliente seguirá pudiendo subir en buckets ya configurados.
  }

  const uploadUrl = await getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
      CacheControl: 'public, max-age=31536000',
    }),
    { expiresIn: 60 * 15 },
  );

  return NextResponse.json(
    {
      uploadUrl,
      key,
      contentType,
      fileUrl: `${publicUrl}/${key}`,
      expiresInSeconds: 60 * 15,
    },
    { status: 200 },
  );
}
