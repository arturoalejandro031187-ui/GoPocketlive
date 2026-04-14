import { NextRequest, NextResponse } from 'next/server';
import { getRifaTickets } from '@/lib/rifaTickets.service';

export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const sessionId = String(searchParams.get('session_id') || '').trim();
        if (!sessionId) return NextResponse.json({ error: 'session_id requerido' }, { status: 400 });
        const tickets = await getRifaTickets(sessionId);
        return NextResponse.json({ ok: true, tickets });
    } catch (e: any) {
        return NextResponse.json({ error: e?.message || 'Error inesperado' }, { status: 500 });
    }
}
