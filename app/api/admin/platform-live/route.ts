import { NextRequest, NextResponse } from 'next/server';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

// GET: Obtener estado de plataforma + videos + anuncios
export async function GET(req: NextRequest) {
    try {
        const admin = supabaseLiveDataAdmin();

        // 1. Obtener sesión de plataforma activa
        let { data: session } = await admin
            .from('live_sessions')
            .select('*')
            .eq('is_platform', true)
            .eq('status', 'live')
            .maybeSingle();

        // 2. Obtener videos de plataforma (offline)
        const { data: videos } = await admin
            .from('platform_videos')
            .select('*')
            .eq('is_active', true)
            .order('sort_order', { ascending: true });

        // 3. Obtener anuncios activos (overlay y product_spotlight)
        const now = new Date().toISOString();
        const { data: ads } = await admin
            .from('live_ad_campaigns')
            .select('*')
            .eq('is_active', true)
            .or(`start_date.is.null,start_date.lte.${now}`)
            .or(`end_date.is.null,end_date.gte.${now}`)
            .order('priority', { ascending: false });

        // 4. Verificar si OBS está emitiendo realmente (si hay sesión)
        let obsOnline = false;
        if (session) {
            try {
                // Usamos fetch HEAD para verificar si el manifiesto m3u8 existe y es accesible
                const hlsUrl = `https://livekit.gopocket.com.mx/hls/${session.id}.m3u8`;
                const r = await fetch(hlsUrl, { method: 'HEAD', signal: AbortSignal.timeout(3000) });
                obsOnline = r.ok;
            } catch { }
        }

        return NextResponse.json({
            session,
            videos: videos || [],
            ads: ads || [],
            obs_online: obsOnline,
        });
    } catch (e: any) {
        console.error('[Platform Live API] Error:', e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
