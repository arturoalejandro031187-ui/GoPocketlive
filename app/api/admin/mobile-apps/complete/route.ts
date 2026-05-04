import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';
import { publicUrlForKey } from '@/lib/mobileApkR2';

export const dynamic = 'force-dynamic';

type CompleteBody = {
    key?: string;
    version_name?: string;
    version_code?: number;
    file_size_bytes?: number;
    release_notes?: string | null;
};

/**
 * POST — Registra el APK ya subido a R2 y lo marca como última versión Android.
 */
export async function POST(req: NextRequest) {
    const auth = await requireGlobalOrStaffMenuApi(req, 'admin_apps_movil');
    if (auth instanceof NextResponse) return auth;

    const { user, db } = auth;

    let body: CompleteBody;
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
    }

    const key = String(body.key || '').trim();
    const versionName = String(body.version_name || '').trim();
    const versionCode = Number(body.version_code);
    const fileSizeBytes =
        body.file_size_bytes != null && Number.isFinite(Number(body.file_size_bytes))
            ? Math.floor(Number(body.file_size_bytes))
            : null;

    if (!key.startsWith('mobile/android/')) {
        return NextResponse.json({ error: 'Clave de almacenamiento inválida' }, { status: 400 });
    }
    if (!versionName || versionName.length > 64) {
        return NextResponse.json({ error: 'version_name requerido (máx 64 caracteres)' }, { status: 400 });
    }
    if (!Number.isInteger(versionCode) || versionCode < 1) {
        return NextResponse.json({ error: 'version_code debe ser un entero ≥ 1' }, { status: 400 });
    }

    const publicUrl = publicUrlForKey(key);
    const notes =
        body.release_notes != null && String(body.release_notes).trim() !== ''
            ? String(body.release_notes).trim().slice(0, 4000)
            : null;

    const { data: inserted, error: insErr } = await db
        .from('mobile_app_releases')
        .insert({
            platform: 'android',
            version_name: versionName,
            version_code: versionCode,
            storage_key: key,
            public_url: publicUrl,
            file_size_bytes: fileSizeBytes,
            release_notes: notes,
            is_latest: true,
            created_by: user.id,
        })
        .select('id')
        .single();

    if (insErr) {
        const code = (insErr as { code?: string }).code;
        const msg = insErr.message || 'Error al guardar';
        if (code === '23505' || msg.toLowerCase().includes('duplicate') || msg.toLowerCase().includes('unique')) {
            return NextResponse.json({ error: 'Ya existe una versión con ese version_code' }, { status: 409 });
        }
        return NextResponse.json({ error: msg }, { status: 500 });
    }

    const newId = inserted.id as string;

    await db.from('mobile_app_releases').update({ is_latest: false }).eq('platform', 'android').neq('id', newId);

    return NextResponse.json({ ok: true, id: newId, public_url: publicUrl });
}
