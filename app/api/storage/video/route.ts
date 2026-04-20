import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { VIDEO_STORAGE_PLANS, VIDEO_STORAGE_FREE_QUOTA_BYTES, getRecommendedStoragePlanId } from '@/lib/storage/videoStorageCatalog';
import { USER_VIDEO_FILES_LIST_COLUMNS } from '@/lib/storage/userVideoFilesListSelect';
import { fetchPocketCashBalance } from '@/lib/storage/pocketCashBalance';

export const dynamic = 'force-dynamic';

async function ensureStorageRow(admin: ReturnType<typeof supabaseLiveDataAdmin>, userId: string) {
    const { data: row } = await admin.from('user_video_storage').select('*').eq('user_id', userId).maybeSingle();
    if (row) return row;
    const { data: inserted, error } = await admin
        .from('user_video_storage')
        .insert({
            user_id: userId,
            quota_bytes: VIDEO_STORAGE_FREE_QUOTA_BYTES,
            used_bytes: 0,
        })
        .select('*')
        .single();
    if (error) {
        console.error('[storage/video] ensure row', error);
        return null;
    }
    return inserted;
}

/**
 * GET /api/storage/video
 * Cuota, uso, lista de archivos, planes (MXN), saldo PocketCash e historial de suscripciones.
 * Refresca la cuota automáticamente al detectar suscripciones vencidas (Lazy Expiration).
 */
export async function GET(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const userId = auth.effectiveUserId;
        const admin = supabaseLiveDataAdmin();
        const channelIdFilter = req.nextUrl.searchParams.get('channelId')?.trim() || '';

        if (channelIdFilter) {
            const { data: chOk, error: chErr } = await admin
                .from('creator_channels')
                .select('id')
                .eq('id', channelIdFilter)
                .eq('owner_id', userId)
                .maybeSingle();
            if (chErr) return NextResponse.json({ error: chErr.message }, { status: 500 });
            if (!chOk) return NextResponse.json({ error: 'Canal no válido o sin permiso' }, { status: 403 });
        }

        // 1. Asegurar fila de almacenamiento
        await ensureStorageRow(admin, userId);

        // 2. Refrescar cuota silenciosamente (detecta vencimientos y recalcula totales acumulados)
        await admin.rpc('storage_video_refresh_quota', { p_user_id: userId });

        // 3. Leer cuota actualizada después del refresco
        const { data: storage } = await admin
            .from('user_video_storage')
            .select('quota_bytes, used_bytes')
            .eq('user_id', userId)
            .maybeSingle();

        if (!storage) {
            return NextResponse.json({ error: 'No se pudo inicializar el almacenamiento' }, { status: 500 });
        }

        // 4. Listar archivos (columnas alineadas con migraciones user_video_files)
        let filesQuery = admin
            .from('user_video_files')
            .select(USER_VIDEO_FILES_LIST_COLUMNS)
            .eq('user_id', userId);
        if (channelIdFilter) {
            filesQuery = filesQuery.eq('channel_id', channelIdFilter);
        }
        const { data: files, error: fErr } = await filesQuery.order('created_at', { ascending: false }).limit(200);

        if (fErr) {
            console.error('[storage/video] list files', fErr.message, fErr);
            return NextResponse.json({ error: 'Error al listar archivos' }, { status: 500 });
        }

        // 5. Historial de suscripciones (activas + vencidas para mostrar historial completo)
        const { data: subsRaw } = await admin
            .from('user_video_subscriptions')
            .select('id, plan_id, plan_name, quota_bytes, price_mxn, created_at, expires_at')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(50);

        const now = new Date();
        const subscriptions = (subsRaw || []).map((s) => {
            const exp = new Date(s.expires_at);
            const msLeft = exp.getTime() - now.getTime();
            const daysLeft = Math.max(0, Math.ceil(msLeft / (1000 * 60 * 60 * 24)));
            return {
                ...s,
                active: msLeft > 0,
                days_remaining: daysLeft,
            };
        });

        const quota = Number(storage.quota_bytes) || 0;
        const used = Number(storage.used_bytes) || 0;
        const pocketBalance = await fetchPocketCashBalance(userId);
        const recommended_plan_id = getRecommendedStoragePlanId(quota, used);

        return NextResponse.json({
            ok: true,
            storage: {
                quota_bytes: quota,
                used_bytes: used,
                free_tier_bytes: VIDEO_STORAGE_FREE_QUOTA_BYTES,
            },
            subscriptions,
            files: files ?? [],
            plans: VIDEO_STORAGE_PLANS,
            recommended_plan_id,
            pocket_balance_mxn: pocketBalance,
        });
    } catch (e: unknown) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
        }
        console.error('[storage/video] GET', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}
