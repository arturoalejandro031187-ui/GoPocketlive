import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { UnauthorizedError } from '@/lib/utils/errors';
import { getRifaTickets, reserveRifaTicket } from '@/lib/rifaTickets.service';
import { getMergedRifaConfig, mergedTotalTickets } from '@/lib/live/rifaMergedConfig';

export const dynamic = 'force-dynamic';

function firstFreeTicketNumber(total: number, sold: Set<number>): number | null {
    for (let i = 1; i <= total; i += 1) {
        if (!sold.has(i)) return i;
    }
    return null;
}

/** Host: aprobar o rechazar una solicitud de participación (rifa gratuita). */
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const body = await req.json();
        const requestId = String(body?.request_id || '').trim();
        const action = String(body?.action || '').trim().toLowerCase();

        if (!requestId || (action !== 'approve' && action !== 'reject')) {
            return NextResponse.json({ error: 'request_id y action (approve|reject) requeridos' }, { status: 400 });
        }

        const admin = supabaseLiveDataAdmin();
        const { data: reqRow, error: re } = await admin
            .from('live_rifa_participation_requests')
            .select('id, session_id, user_id, buyer_name, status, ticket_number')
            .eq('id', requestId)
            .maybeSingle();
        if (re) return NextResponse.json({ error: re.message }, { status: 500 });
        if (!reqRow) return NextResponse.json({ error: 'Solicitud no encontrada' }, { status: 404 });
        if (reqRow.status !== 'pending') {
            return NextResponse.json({ error: 'Esta solicitud ya fue procesada' }, { status: 409 });
        }

        const { data: session, error: se } = await admin
            .from('live_sessions')
            .select('id, host_id, price')
            .eq('id', reqRow.session_id)
            .maybeSingle();
        if (se) return NextResponse.json({ error: se.message }, { status: 500 });
        if (!session || session.host_id !== auth.effectiveUserId) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
        }

        const sessionPrice = Number(session.price ?? 0);
        if (!Number.isFinite(sessionPrice) || sessionPrice > 0) {
            return NextResponse.json({ error: 'Esta sesión no es rifa gratuita' }, { status: 400 });
        }

        const decidedAt = new Date().toISOString();

        if (action === 'reject') {
            const { error: up } = await admin
                .from('live_rifa_participation_requests')
                .update({ status: 'rejected', decided_at: decidedAt })
                .eq('id', requestId)
                .eq('status', 'pending');
            if (up) return NextResponse.json({ error: up.message }, { status: 500 });
            return NextResponse.json({ ok: true, status: 'rejected' });
        }

        const tickets = await getRifaTickets(reqRow.session_id);
        const uid = String(reqRow.user_id || '');

        const merged = await getMergedRifaConfig(reqRow.session_id);
        const total = mergedTotalTickets(merged);
        const soldSet = new Set(tickets.map((t) => t.ticket_number).filter((n) => Number.isFinite(n) && n > 0));

        const requested = reqRow.ticket_number != null ? Number(reqRow.ticket_number) : NaN;
        let ticketNum: number | null = null;
        if (Number.isFinite(requested) && requested >= 1 && Number.isInteger(requested) && requested <= total) {
            if (soldSet.has(requested)) {
                return NextResponse.json(
                    { error: 'Ese boleto ya no está libre. Rechaza la solicitud o pide al espectador que envíe otro número.' },
                    { status: 409 }
                );
            }
            ticketNum = requested;
        } else {
            ticketNum = firstFreeTicketNumber(total, soldSet);
        }
        if (ticketNum == null) {
            return NextResponse.json({ error: 'No hay boletos disponibles' }, { status: 409 });
        }

        try {
            await reserveRifaTicket(reqRow.session_id, {
                buyer_id: uid,
                buyer_name: String(reqRow.buyer_name || 'Participante'),
                ticket_number: ticketNum,
            });
        } catch (e: any) {
            return NextResponse.json({ error: e?.message || 'No se pudo asignar el boleto' }, { status: 409 });
        }

        const { error: up } = await admin
            .from('live_rifa_participation_requests')
            .update({
                status: 'approved',
                ticket_number: ticketNum,
                decided_at: decidedAt,
            })
            .eq('id', requestId)
            .eq('status', 'pending');
        if (up) {
            console.error('[rifa-participation/decide] boleto reservado pero no se pudo marcar solicitud', requestId, up.message);
            return NextResponse.json({ error: 'Boleto asignado pero falló actualizar la solicitud; revisa en panel.' }, { status: 500 });
        }

        return NextResponse.json({ ok: true, status: 'approved', ticket_number: ticketNum });
    } catch (e: any) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: e.message }, { status: 401 });
        }
        return NextResponse.json({ error: e?.message || 'Error' }, { status: 500 });
    }
}
