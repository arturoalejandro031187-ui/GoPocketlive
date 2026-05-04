import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';
import { APK_MAX_BYTES, buildApkStorageKey, isR2ConfiguredForApk, presignApkUpload, publicUrlForKey } from '@/lib/mobileApkR2';

export const dynamic = 'force-dynamic';

/**
 * POST { filename, sizeBytes } — URL firmada para subir el APK directo a R2 (evita límite de body en Vercel).
 */
export async function POST(req: NextRequest) {
    const auth = await requireGlobalOrStaffMenuApi(req, 'admin_apps_movil');
    if (auth instanceof NextResponse) return auth;

    if (!isR2ConfiguredForApk()) {
        return NextResponse.json(
            { error: 'R2 no configurado (R2_ENDPOINT, R2_BUCKET_NAME, R2_PUBLIC_URL, claves).' },
            { status: 503 },
        );
    }

    let body: { filename?: string; sizeBytes?: number };
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
    }

    const filename = String(body.filename || '').trim();
    const sizeBytes = Number(body.sizeBytes);
    if (!filename.toLowerCase().endsWith('.apk')) {
        return NextResponse.json({ error: 'Solo se permiten archivos .apk' }, { status: 400 });
    }
    if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > APK_MAX_BYTES) {
        return NextResponse.json({ error: `Tamaño inválido (máx ${Math.round(APK_MAX_BYTES / (1024 * 1024))} MB)` }, { status: 400 });
    }

    const key = buildApkStorageKey(filename);
    try {
        const { uploadUrl, expiresInSeconds } = await presignApkUpload(key);
        return NextResponse.json({
            uploadUrl,
            key,
            publicUrl: publicUrlForKey(key),
            expiresInSeconds,
        });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error al firmar subida';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
