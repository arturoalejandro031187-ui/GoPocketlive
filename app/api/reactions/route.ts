import { NextRequest, NextResponse } from 'next/server';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

// POST: registrar reacciones y actualizar ranking del live
// Batch: acumulamos reacciones en el cliente y enviamos cada 5s para no saturar
export async function POST(req: NextRequest) {
    try {
        const admin = supabaseLiveDataAdmin();
        const body = await req.json();
        const { session_id, count = 1 } = body;

        if (!session_id) return NextResponse.json({ error: 'session_id required' }, { status: 400 });

        const n = Math.min(Math.max(1, parseInt(count)), 50); // max 50 por batch

        // Increment reaction_score atomically — if column doesn't exist yet, fail gracefully
        const { error } = await admin.rpc('increment_live_reaction_score', {
            p_session_id: session_id,
            p_count: n,
        });

        if (error) {
            // Fallback: direct update if RPC doesn't exist
            const { data: session } = await admin
                .from('live_sessions')
                .select('reaction_score')
                .eq('id', session_id)
                .single();

            if (session) {
                await admin
                    .from('live_sessions')
                    .update({ reaction_score: (session.reaction_score || 0) + n })
                    .eq('id', session_id);
            }
        }

        return NextResponse.json({ ok: true });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
