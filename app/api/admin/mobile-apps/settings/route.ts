import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';

export const dynamic = 'force-dynamic';

const SETTINGS_ID = 1;

/**
 * GET — Versión mínima obligatoria (Android).
 */
export async function GET(req: NextRequest) {
    const auth = await requireGlobalOrStaffMenuApi(req, 'admin_apps_movil');
    if (auth instanceof NextResponse) return auth;

    const { db } = auth;

    const { data, error } = await db
        .from('mobile_app_android_settings')
        .select('minimum_version_code, updated_at')
        .eq('id', SETTINGS_ID)
        .maybeSingle();

    if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
        minimum_version_code: data?.minimum_version_code ?? null,
        updated_at: data?.updated_at ?? null,
    });
}

type PatchBody = {
    minimum_version_code?: number | null;
};

/**
 * PATCH — Define la versión mínima: clientes con version_code menor deben actualizar (update_required).
 * Pasa null para no exigir mínimo (solo avisos de “hay novedades”).
 */
export async function PATCH(req: NextRequest) {
    const auth = await requireGlobalOrStaffMenuApi(req, 'admin_apps_movil');
    if (auth instanceof NextResponse) return auth;

    const { db } = auth;

    let body: PatchBody;
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
    }

    const raw = body.minimum_version_code;
    let minimum_version_code: number | null;
    if (raw === null || raw === undefined || raw === '') {
        minimum_version_code = null;
    } else {
        const n = Number(raw);
        if (!Number.isInteger(n) || n < 1) {
            return NextResponse.json({ error: 'minimum_version_code debe ser un entero ≥ 1 o null' }, { status: 400 });
        }
        minimum_version_code = n;
    }

    const { data, error } = await db
        .from('mobile_app_android_settings')
        .upsert(
            {
                id: SETTINGS_ID,
                minimum_version_code,
                updated_at: new Date().toISOString(),
            },
            { onConflict: 'id' },
        )
        .select('minimum_version_code, updated_at')
        .single();

    if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
        minimum_version_code: data.minimum_version_code,
        updated_at: data.updated_at,
    });
}
