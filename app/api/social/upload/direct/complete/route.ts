import { NextRequest, NextResponse } from 'next/server';
import { HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { supabaseAdminAuth } from '@/lib/supabase/multi-client';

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

  const body = (await req.json().catch(() => null)) as { key?: string } | null;
  const key = String(body?.key || '').trim();
  if (!key) {
    return NextResponse.json({ error: 'Falta key' }, { status: 400 });
  }

  const ownerPrefix = `social/${user.id}/`;
  if (!key.startsWith(ownerPrefix)) {
    return NextResponse.json({ error: 'No autorizado para este archivo' }, { status: 403 });
  }

  try {
    await getR2Client().send(
      new HeadObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    );
  } catch {
    return NextResponse.json({ error: 'Archivo no encontrado en R2' }, { status: 404 });
  }

  return NextResponse.json(
    {
      ok: true,
      url: `${publicUrl}/${key}`,
    },
    { status: 200 },
  );
}
