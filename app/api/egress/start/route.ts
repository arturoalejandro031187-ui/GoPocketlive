import { NextRequest, NextResponse } from 'next/server';
import { EgressClient } from 'livekit-server-sdk';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

/**
 * POST /api/live/egress/start
 * 
 * Starts an HLS egress for a LiveKit room, converting WebRTC → HLS segments
 * served via Caddy → Cloudflare CDN for unlimited viewers.
 * 
 * Can be triggered:
 * 1. Automatically from POST /api/viewers (replay en muro; sin depender de audiencia si MIN_VIEWERS=0)
 * 2. Manually by the host (modo cine / panel)
 *
 * Replay en R2: **una sola pista 720p30** (menos carga con muchos egress simultáneos; no cambia el WebRTC del live).
 */
export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { session_id, auto } = body;

        if (!session_id) {
            return NextResponse.json({ error: 'session_id required' }, { status: 400 });
        }

        const apiKey = (process.env.LIVEKIT_API_KEY || '').trim();
        const apiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();
        const livekitHost = (process.env.LIVEKIT_URL || '').trim().replace('wss://', 'https://');

        if (!apiKey || !apiSecret || !livekitHost) {
            return NextResponse.json({ error: 'LiveKit not configured' }, { status: 500 });
        }

        const admin = supabaseLiveDataAdmin();

        // Check if egress already active for this session
        const { data: session } = await admin
            .from('live_sessions')
            .select('id, egress_id, egress_hls_url, status')
            .eq('id', session_id)
            .maybeSingle();

        if (!session) {
            return NextResponse.json({ error: 'Session not found' }, { status: 404 });
        }

        if (session.egress_id) {
            // Egress already running — return existing HLS URL
            return NextResponse.json({
                ok: true,
                already_active: true,
                egress_id: session.egress_id,
                hls_url: session.egress_hls_url,
            });
        }

        if (session.status !== 'live') {
            return NextResponse.json({ error: 'Session is not live' }, { status: 400 });
        }

        // Start Room Composite Egress → HLS segments (via S3/R2)
        const egressClient = new EgressClient(livekitHost, apiKey, apiSecret);

        const r2Bucket = (process.env.R2_BUCKET_NAME || 'gopocket-images').trim();
        const r2AccessKey = (process.env.R2_ACCESS_KEY_ID || '').trim();
        const r2SecretKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
        const r2Endpoint = (process.env.R2_ENDPOINT || '').trim();
        const r2PublicUrl = (process.env.R2_PUBLIC_URL || '').trim();

        if (!r2AccessKey || !r2SecretKey || !r2Endpoint || !r2PublicUrl) {
            console.error('[Egress] R2 credentials missing');
            return NextResponse.json({ error: 'Storage configuration missing' }, { status: 500 });
        }

        console.log(`[Egress] Triggering room composite egress (S3/R2) for room: ${session_id}`);

        const egressInfo = await egressClient.startRoomCompositeEgress(
            session_id,
            {
                segments: {
                    filenamePrefix: `live_hls/${session_id}/segment`,
                    playlistName: 'index.m3u8',
                    livePlaylistName: 'master.m3u8',
                    segmentDuration: 4,
                    filenameSuffix: 0,
                    /** Única pista 720p para replay (muro). Ahorra CPU/banda vs ABR 1080+720+480 con muchos egress en paralelo. */
                    variants: [
                        {
                            height: 720,
                            width: 1280,
                            bitrate: 3500,
                            framerate: 30,
                            playlistName: '720p.m3u8',
                        },
                    ],
                    output: {
                        case: 's3',
                        value: {
                            bucket: r2Bucket,
                            endpoint: r2Endpoint,
                            accessKey: r2AccessKey,
                            secret: r2SecretKey,
                            forcePathStyle: true,
                            metadata: {},
                            tagging: '',
                        }
                    }
                } as any,
            },
            {
                layout: 'speaker',
                encodingOptions: {
                    audioBitrate: 160,
                    audioCodec: 2,      // AAC (Required for HLS)
                    audioFrequency: 48000,
                } as any
            }
        );

        const egressId = egressInfo.egressId;
        const hlsUrl = `${r2PublicUrl}/live_hls/${session_id}/master.m3u8`;

        console.log(`[Egress] Egress started successfully. ID: ${egressId}`);
        console.log(`[Egress] HLS URL (R2): ${hlsUrl}`);

        // Save egress info to session
        const { error: updateError } = await admin
            .from('live_sessions')
            .update({
                egress_id: egressId,
                egress_hls_url: hlsUrl,
            })
            .eq('id', session_id);
        
        if (updateError) {
            console.error('[Egress] Database update error:', updateError);
            throw new Error(`Failed to update session with egress info: ${updateError.message}`);
        }

        return NextResponse.json({
            ok: true,
            egress_id: egressId,
            hls_url: hlsUrl,
        });
    } catch (e: any) {
        console.error('[Egress] Start error:', e);
        return NextResponse.json({ error: e.message || 'Failed to start egress' }, { status: 500 });
    }
}
