import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { mergeRifaTickets, replaceRifaTickets } from '@/lib/rifaTickets.service';

type ImportTicket = {
    ticket_number: number;
    buyer_name: string;
};

export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const admin = supabaseLiveDataAdmin();
        const body = await req.json();

        const sessionId = String(body?.session_id || '').trim();
        const replace = Boolean(body?.replace);
        const rows = Array.isArray(body?.rows) ? body.rows : [];
        if (!sessionId) return NextResponse.json({ error: 'session_id requerido' }, { status: 400 });
        if (rows.length === 0) return NextResponse.json({ error: 'No hay filas para importar' }, { status: 400 });

        const { data: session, error: sessionError } = await admin
            .from('live_sessions')
            .select('id, host_id')
            .eq('id', sessionId)
            .maybeSingle();
        if (sessionError) return NextResponse.json({ error: sessionError.message }, { status: 500 });
        if (!session) return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });
        if (session.host_id !== auth.effectiveUserId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 });

        const normalized: ImportTicket[] = rows
            .map((r: any) => ({
                ticket_number: Number(r?.ticket_number),
                buyer_name: String(r?.buyer_name || '').trim().slice(0, 80),
            }))
            .filter((r: ImportTicket) => Number.isFinite(r.ticket_number) && r.ticket_number > 0 && !!r.buyer_name);

        if (normalized.length === 0) {
            return NextResponse.json({ error: 'CSV inválido: sin filas válidas' }, { status: 400 });
        }

        const hostTicketOpts = { ownerUserIdForAnonymous: String(session.host_id) };

        if (replace) {
            await replaceRifaTickets(sessionId, normalized, hostTicketOpts);
            return NextResponse.json({
                ok: true,
                inserted: normalized.length,
                skipped: 0,
                total_received: normalized.length,
            });
        }

        const mergeResult = await mergeRifaTickets(sessionId, normalized, hostTicketOpts);

        return NextResponse.json({
            ok: true,
            inserted: mergeResult.inserted,
            skipped: mergeResult.skipped,
            total_received: normalized.length,
        });
    } catch (e: any) {
        return NextResponse.json({ error: e?.message || 'Error inesperado' }, { status: 500 });
    }
}
