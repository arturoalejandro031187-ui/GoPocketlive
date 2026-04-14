import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

// ═══════════════════════════════════════════════════════════════════════════════
// Questions API — Ask questions on events & answer them
// GET: ?event_id=X → questions for an event
//      ?seller=true → questions received by the seller
//      ?asker=true  → questions asked by the user (for "Respuestas")
// POST: Submit a question
// PUT:  Answer a question
// ═══════════════════════════════════════════════════════════════════════════════

const BLOCKED_PATTERNS = [
    /\b\d{10,}\b/,
    /\b\d{2,4}[-.\s]?\d{2,4}[-.\s]?\d{2,4}\b/,
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/,
    /https?:\/\/\S+/i,
    /www\.\S+/i,
    /@[A-Za-z0-9_]{2,}/,
    /whatsapp|whats\s*app|wsp|wapp/i,
    /telegram|tele\s*gram/i,
    /facebook\.com|fb\.com|instagram\.com|tiktok\.com/i,
];

function containsContact(text: string): boolean {
    return BLOCKED_PATTERNS.some(p => p.test(text));
}

async function getUser(req: NextRequest) {
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) return null;
    const { data: { user } } = await supabaseAdmin().auth.getUser(token);
    return user;
}

export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const eventId = searchParams.get('event_id');
        const seller = searchParams.get('seller');
        const asker = searchParams.get('asker');
        const admin = supabaseAdmin();
        const adminLive = supabaseLiveDataAdmin();

        if (eventId) {
            // Questions for a specific event
            const { data } = await admin
                .from('event_questions')
                .select('*')
                .eq('event_id', eventId)
                .order('created_at', { ascending: false });
            return NextResponse.json({ questions: data || [] });
        }

        const user = await getUser(req);
        if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        if (seller === 'true') {
            // Get questions for seller's events (sesiones viven en proyecto Live)
            const { data: events } = await adminLive
                .from('live_sessions')
                .select('id, title')
                .eq('host_id', user.id);

            const eventIds = (events || []).map(e => e.id);
            if (eventIds.length === 0) return NextResponse.json({ questions: [] });

            const { data } = await admin
                .from('event_questions')
                .select('*')
                .in('event_id', eventIds)
                .order('created_at', { ascending: false });

            // Attach event titles
            const titleMap: Record<string, string> = {};
            for (const e of (events || [])) titleMap[e.id] = e.title;

            const enriched = (data || []).map(q => ({
                ...q,
                listing_title: titleMap[q.event_id] || 'Evento',
                listing_id: q.event_id,
            }));

            return NextResponse.json({ questions: enriched });
        }

        if (asker === 'true') {
            // Questions user has asked
            const { data } = await admin
                .from('event_questions')
                .select('*')
                .eq('asker_id', user.id)
                .order('created_at', { ascending: false });

            // Get event titles
            const eventIds = [...new Set((data || []).map(q => q.event_id))];
            let titleMap: Record<string, string> = {};
            if (eventIds.length > 0) {
                const { data: events } = await adminLive
                    .from('live_sessions')
                    .select('id, title')
                    .in('id', eventIds);
                for (const e of (events || [])) titleMap[e.id] = e.title;
            }

            const enriched = (data || []).map(q => ({
                ...q,
                listing_title: titleMap[q.event_id] || 'Evento',
                listing_id: q.event_id,
            }));

            return NextResponse.json({ questions: enriched });
        }

        return NextResponse.json({ questions: [] });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const user = await getUser(req);
        if (!user) return NextResponse.json({ error: 'Inicia sesión para preguntar' }, { status: 401 });

        const body = await req.json();
        if (!body.event_id || !body.text?.trim()) {
            return NextResponse.json({ error: 'Pregunta vacía' }, { status: 400 });
        }

        if (containsContact(body.text)) {
            return NextResponse.json({ error: 'No se permite enviar datos de contacto' }, { status: 400 });
        }

        const { data, error } = await supabaseAdmin()
            .from('event_questions')
            .insert({
                event_id: body.event_id,
                asker_id: user.id,
                asker_name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Anónimo',
                text: body.text.trim(),
            })
            .select()
            .single();

        if (error) throw error;
        return NextResponse.json({ question: data });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

export async function PUT(req: NextRequest) {
    try {
        const user = await getUser(req);
        if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const body = await req.json();
        if (!body.id || !body.answer?.trim()) {
            return NextResponse.json({ error: 'Respuesta vacía' }, { status: 400 });
        }

        // Verify user owns the event (event_questions en central; live_sessions en Live)
        const admin = supabaseAdmin();
        const adminLive = supabaseLiveDataAdmin();
        const { data: q } = await admin.from('event_questions').select('event_id').eq('id', body.id).single();
        if (!q) return NextResponse.json({ error: 'Pregunta no encontrada' }, { status: 404 });

        const { data: ev } = await adminLive.from('live_sessions').select('host_id').eq('id', q.event_id).single();
        if (!ev || ev.host_id !== user.id) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
        }

        const { error } = await admin
            .from('event_questions')
            .update({ answer: body.answer.trim(), answered_at: new Date().toISOString() })
            .eq('id', body.id);

        if (error) throw error;
        return NextResponse.json({ ok: true });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
