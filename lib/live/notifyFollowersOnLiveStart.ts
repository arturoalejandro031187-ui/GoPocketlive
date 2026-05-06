import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { emitNotificationBatch } from '@/lib/notifications/emit';

const LIVE_SITE = 'https://live.gopocket.com.mx';

function buildLiveStartedEmailHtml(opts: {
    hostName: string;
    sessionTitle: string;
    watchUrl: string;
}): string {
    const { hostName, sessionTitle, watchUrl } = opts;
    return `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 20px;">
            <div style="background: linear-gradient(135deg, #E91E63, #9C27B0); border-radius: 16px; padding: 24px; text-align: center; color: white;">
                <p style="font-size: 40px; margin: 0;">🔴</p>
                <h1 style="margin: 8px 0; font-size: 22px;">${hostName} está EN VIVO</h1>
                <p style="opacity: 0.9; font-size: 14px; margin: 4px 0;">${sessionTitle}</p>
                <a href="${watchUrl}"
                    style="display: inline-block; margin-top: 16px; padding: 12px 32px; background: white; color: #E91E63; font-weight: bold; text-decoration: none; border-radius: 12px; font-size: 14px;">
                    Ver Live Ahora →
                </a>
            </div>
            <p style="text-align: center; color: #999; font-size: 11px; margin-top: 16px;">
                Recibes este aviso porque sigues a ${hostName} en GoPocket
            </p>
        </div>
    `;
}

/**
 * Notifica (in-app + email vía pipeline) a quienes siguen al host en social_follows.
 * Idempotente razonable: llamar una vez al pasar la sesión a live.
 */
export async function notifyFollowersOnLiveStart(opts: {
    sessionId: string;
    hostId: string;
    title?: string | null;
}): Promise<{ followerCount: number }> {
    const db = supabaseAdminLive();
    const { data: followers, error } = await db
        .from('social_follows')
        .select('follower_id')
        .eq('following_id', opts.hostId);

    if (error) {
        console.error('[notifyFollowersOnLiveStart] social_follows query:', error);
        return { followerCount: 0 };
    }

    const ids = (followers || []).map((f: { follower_id: string }) => f.follower_id).filter(Boolean);
    if (ids.length === 0) return { followerCount: 0 };

    const { data: hostProfile } = await db
        .from('profiles')
        .select('full_name, nickname')
        .eq('id', opts.hostId)
        .maybeSingle();

    const hostName =
        hostProfile?.full_name || hostProfile?.nickname || 'Streamer';
    const sessionTitle = (opts.title && String(opts.title).trim()) || 'Transmisión en vivo';
    const watchPath = `/live/${opts.sessionId}`;
    const watchUrl = `${LIVE_SITE}${watchPath}`;

    await emitNotificationBatch(ids, {
        kind: 'live_started',
        title: `🔴 ${hostName} está en vivo`,
        body: sessionTitle,
        linkTo: watchPath,
        data: {
            creator_name: hostName,
            session_id: opts.sessionId,
            host_id: opts.hostId,
        },
        emailHtml: buildLiveStartedEmailHtml({ hostName, sessionTitle, watchUrl }),
        emailSubject: `🔴 ${hostName} está EN VIVO`,
    });

    return { followerCount: ids.length };
}
