import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { UnauthorizedError } from '@/lib/utils/errors';
import { getRifaTickets } from '@/lib/rifaTickets.service';
import { getMergedRifaConfig, mergedTotalTickets } from '@/lib/live/rifaMergedConfig';

export const dynamic = 'force-dynamic';

/** Espectador: pedir participar en rifa gratuita (queda pendiente hasta que el host apruebe). */
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const body = await req.json();
        const sessionId = String(body?.session_id || '').trim();
        const buyerName = typeof body?.buyer_name === 'string' ? body.buyer_name.trim().slice(0, 80) : '';
        const ticketRaw = body?.ticket_number;
        const ticketNumber = typeof ticketRaw === 'number' ? ticketRaw : Number(ticketRaw);

        if (!sessionId || !buyerName) {
            return NextResponse.json({ error: 'session_id y buyer_name son requeridos' }, { status: 400 });
        }
        if (!Number.isFinite(ticketNumber) || ticketNumber < 1 || !Number.isInteger(ticketNumber)) {
            return NextResponse.json({ error: 'ticket_number inválido: elige un número de boleto entero ≥ 1' }, { status: 400 });
        }

        const admin = supabaseLiveDataAdmin();
        const { data: session, error: se } = await admin
            .from('live_sessions')
            .select('id, status, price')
            .eq('id', sessionId)
            .maybeSingle();
        if (se) return NextResponse.json({ error: se.message }, { status: 500 });
        if (!session) return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });
        if (session.status !== 'live') {
            return NextResponse.json({ error: 'La sesión no está en vivo' }, { status: 400 });
        }

        const sessionPrice = Number(session.price ?? 0);
        if (!Number.isFinite(sessionPrice) || sessionPrice > 0) {
            return NextResponse.json(
                { error: 'Las solicitudes de participación solo aplican a rifas gratuitas. Para rifa de pago usa comprar boleto.' },
                { status: 400 }
            );
        }

        const { data: pending, error: pe } = await admin
            .from('live_rifa_participation_requests')
            .select('id')
            .eq('session_id', sessionId)
            .eq('user_id', auth.effectiveUserId)
            .eq('status', 'pending')
            .maybeSingle();
        if (pe) return NextResponse.json({ error: pe.message }, { status: 500 });
        if (pending) {
            return NextResponse.json({ error: 'Ya enviaste una solicitud pendiente' }, { status: 409 });
        }

        const merged = await getMergedRifaConfig(sessionId);
        const total = mergedTotalTickets(merged);
        if (ticketNumber > total) {
            return NextResponse.json({ error: `Ese número no existe (máximo ${total} boletos)` }, { status: 400 });
        }

        const sold = await getRifaTickets(sessionId);
        const soldSet = new Set(sold.map((t) => t.ticket_number).filter((n) => Number.isFinite(n) && n > 0));
        if (soldSet.has(ticketNumber)) {
            return NextResponse.json({ error: 'Ese boleto ya está vendido o asignado; elige otro número' }, { status: 409 });
        }

        const { data: row, error } = await admin
            .from('live_rifa_participation_requests')
            .insert({
                session_id: sessionId,
                user_id: auth.effectiveUserId,
                buyer_name: buyerName,
                status: 'pending',
                ticket_number: ticketNumber,
            })
            .select('id, session_id, user_id, buyer_name, status, ticket_number, created_at, decided_at')
            .single();

        if (error) {
            const em = String(error.message || '');
            if (em.includes('live_rifa_part_req_one_pending')) {
                return NextResponse.json({ error: 'Ya enviaste una solicitud pendiente' }, { status: 409 });
            }
            if (em.includes('live_rifa_part_pending_session_ticket_uniq') || em.includes('duplicate key')) {
                return NextResponse.json(
                    { error: 'Otro espectador ya tiene una solicitud pendiente para ese número. Elige otro boleto.' },
                    { status: 409 }
                );
            }
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ ok: true, request: row });
    } catch (e: any) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: e.message }, { status: 401 });
        }
        return NextResponse.json({ error: e?.message || 'Error' }, { status: 500 });
    }
}
