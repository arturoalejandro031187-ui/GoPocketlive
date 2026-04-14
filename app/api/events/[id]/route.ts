import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';

// ═══════════════════════════════════════════════════════════════════════════════
// Event Detail API — Get full event details + questions
// ═══════════════════════════════════════════════════════════════════════════════

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;
        const baseLive = supabaseAdminLive();
        const baseMain = supabaseAdminAuth();

        // Parallel lookup to minimize latency (Hybrid Approach)
        const [liveRes, mainRes] = await Promise.all([
            baseLive.from('live_sessions').select('*').eq('id', id).maybeSingle(),
            baseMain.from('live_sessions').select('*').eq('id', id).maybeSingle()
        ]);

        const event = liveRes.data || mainRes.data;
        const source = liveRes.data ? 'Standalone' : (mainRes.data ? 'Main' : 'None');

        console.log(`[Event API] ID=${id} Source=${source}`);

        if (!event) {
            return NextResponse.json({ error: 'Evento no encontrado' }, { status: 404 });
        }

        // Get host profile (use the same DB where session was found)
        let host = { display_name: 'Anónimo', avatar_url: null as string | null, bio: '' };
        if (event.host_id) {
            const admin = source === 'Standalone' ? baseLive : baseMain;
            const { data: profile } = await admin
                .from('profiles')
                .select('full_name, nickname, avatar_url, bio')
                .eq('id', event.host_id)
                .single();
            if (profile) {
                host = {
                    display_name: profile.full_name || profile.nickname || 'Anónimo',
                    avatar_url: profile.avatar_url,
                    bio: profile.bio || '',
                };
            }
        }

        return NextResponse.json({ event, host });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
