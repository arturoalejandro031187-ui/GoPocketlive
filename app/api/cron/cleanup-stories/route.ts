import { NextRequest, NextResponse } from 'next/server';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { deleteStoryFromR2, isValidStoryKey } from '@/lib/stories/r2-stories.service';

export const dynamic = 'force-dynamic';

const CHUNK_SIZE = 100; // Borrar en lotes de 100

// ─── GET /api/cron/cleanup-stories ─── Job de limpieza (Vercel Cron) ─
export async function GET(req: NextRequest) {
    // ── Seguridad: solo el scheduler de Vercel puede llamar esto ──
    const authHeader = req.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET?.trim();

    if (!cronSecret) {
        console.error('[cron/cleanup-stories] CRON_SECRET no configurado en env vars');
        return NextResponse.json({ error: 'Server misconfigured' }, { status: 500 });
    }
    if (authHeader !== `Bearer ${cronSecret}`) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const admin = supabaseLiveDataAdmin();
    let totalDeleted = 0;
    let r2Errors = 0;

    try {
        // Procesar en chunks hasta que no haya más expiradas
        while (true) {
            // Llamar a la RPC SECURITY DEFINER que hace el fetch+delete atómico en DB
            const { data: expired, error: rpcErr } = await admin
                .rpc('get_and_delete_expired_stories', { p_limit: CHUNK_SIZE });

            if (rpcErr) {
                console.error('[cron/cleanup-stories] RPC error:', rpcErr);
                break;
            }

            if (!expired || expired.length === 0) break; // No hay más expiradas

            // Borrar de R2 con validación de prefijo y manejo de errores por item
            for (const row of expired as { r2_key: string; thumbnail_url: string | null }[]) {
                try {
                    // Validar key antes de borrar (evitar path traversal)
                    if (!isValidStoryKey(row.r2_key)) {
                        console.error('[cron/cleanup-stories] Key inválida ignorada:', row.r2_key);
                        r2Errors++;
                        continue;
                    }
                    await deleteStoryFromR2(row.r2_key, row.thumbnail_url);
                } catch (e) {
                    // Registrar para conciliación manual pero continuar con el resto
                    console.error('[cron/cleanup-stories] R2 delete failed for key:', row.r2_key, e);
                    r2Errors++;
                }
            }

            totalDeleted += expired.length;

            // Si el chunk vino lleno, puede haber más
            if (expired.length < CHUNK_SIZE) break;
        }

        console.log(`[cron/cleanup-stories] Completado: ${totalDeleted} historias eliminadas, ${r2Errors} errores R2`);

        return NextResponse.json({
            ok: true,
            deleted: totalDeleted,
            r2_errors: r2Errors,
            timestamp: new Date().toISOString(),
        });
    } catch (e) {
        console.error('[cron/cleanup-stories] Error fatal:', e);
        return NextResponse.json({ error: 'Error interno en el cron' }, { status: 500 });
    }
}
