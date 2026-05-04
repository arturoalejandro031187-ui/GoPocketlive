import { NextRequest, NextResponse } from 'next/server';
import { requireAdminForLiveData } from '@/lib/auth/middleware';
import { ForbiddenError, UnauthorizedError } from '@/lib/utils/errors';

/**
 * Variante de `requireAdminForLiveData` que devuelve `NextResponse` en lugar de lanzar
 * (útil en rutas API que ya manejan errores con JSON).
 */
export async function tryRequireAdminForLiveMenu(
    req: NextRequest,
    staffMenuKey: string,
): Promise<{ ok: true; userId: string } | { ok: false; response: NextResponse }> {
    try {
        const r = await requireAdminForLiveData(req, { staffMenuKey });
        return { ok: true, userId: r.userId };
    } catch (e: unknown) {
        if (e instanceof UnauthorizedError) {
            return { ok: false, response: NextResponse.json({ error: 'No autorizado' }, { status: 401 }) };
        }
        if (e instanceof ForbiddenError) {
            return { ok: false, response: NextResponse.json({ error: 'Prohibido' }, { status: 403 }) };
        }
        const msg = e instanceof Error ? e.message : 'Error interno';
        return { ok: false, response: NextResponse.json({ error: msg }, { status: 500 }) };
    }
}
