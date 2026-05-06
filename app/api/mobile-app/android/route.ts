import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

/**
 * GET público — Última versión Android + política de actualización.
 *
 * Query opcional: `installed_version_code` — entero del APK instalado (BuildConfig.VERSION_CODE).
 * Respuesta incluye `update_available` y `update_required` cuando envías ese parámetro.
 *
 * La app debe llamar este endpoint al abrirse (o cada X horas) y mostrar diálogo si `update_required`
 * o aviso opcional si `update_available`. Notificaciones fuera de la app (banner sistema) requieren FCM.
 */
export async function GET(req: NextRequest) {
    try {
        const db = supabaseAdminLive();

        const installedRaw = req.nextUrl.searchParams.get('installed_version_code');
        let installed: number | null = null;
        if (installedRaw != null && installedRaw !== '') {
            const n = parseInt(installedRaw, 10);
            if (Number.isFinite(n) && n >= 0) installed = n;
        }

        const { data: settingsRow } = await db
            .from('mobile_app_android_settings')
            .select('minimum_version_code')
            .eq('id', 1)
            .maybeSingle();

        const minimum_version_code =
            settingsRow?.minimum_version_code != null && Number.isFinite(Number(settingsRow.minimum_version_code))
                ? Number(settingsRow.minimum_version_code)
                : null;

        const { data, error } = await db
            .from('mobile_app_releases')
            .select('version_name, version_code, public_url, file_size_bytes, release_notes, created_at')
            .eq('platform', 'android')
            .eq('is_latest', true)
            .maybeSingle();

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        if (!data) {
            return NextResponse.json({
                available: false,
                platform: 'android' as const,
                minimum_version_code,
                installed_version_code: installed,
                update_available: null,
                update_required: null,
            });
        }

        const latestCode = data.version_code as number;

        const update_available = installed != null ? installed < latestCode : null;

        const update_required =
            installed != null
                ? minimum_version_code != null && installed < minimum_version_code
                : null;

        return NextResponse.json({
            available: true,
            platform: 'android' as const,
            version_name: data.version_name,
            version_code: latestCode,
            minimum_version_code,
            download_url: data.public_url,
            file_size_bytes: data.file_size_bytes,
            release_notes: data.release_notes,
            published_at: data.created_at,
            installed_version_code: installed,
            update_available,
            update_required,
        });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error del servidor';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
