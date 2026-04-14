import { NextRequest, NextResponse } from 'next/server';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

/**
 * POST: Notify all followers of a host that a live session started.
 * Called when the host goes live.
 * Sends email notifications via Supabase Auth (user emails).
 */
export async function POST(req: NextRequest) {
    try {
        const token = req.headers.get('authorization')?.replace('Bearer ', '');
        if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const authAdmin = supabaseAuthAdmin();
        const dataAdmin = supabaseLiveDataAdmin();
        const { data: { user } } = await authAdmin.auth.getUser(token);
        if (!user) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 401 });

        const { session_id } = await req.json();

        // Verify session and that the caller is the host
        const { data: session } = await dataAdmin
            .from('live_sessions')
            .select('host_id, title, event_type')
            .eq('id', session_id)
            .single();

        if (!session || session.host_id !== user.id) {
            return NextResponse.json({ error: 'Solo el host puede notificar' }, { status: 403 });
        }

        // Get all followers of this host
        const { data: followers } = await dataAdmin
            .from('streamer_follows')
            .select('follower_id')
            .eq('host_id', user.id);

        if (!followers || followers.length === 0) {
            return NextResponse.json({ ok: true, notified: 0 });
        }

        // Get follower emails from auth.users (siempre proyecto Auth principal)
        const followerIds = followers.map(f => f.follower_id);
        const emailPromises = followerIds.map(async (fid) => {
            const { data: { user: followerUser } } = await authAdmin.auth.admin.getUserById(fid);
            return followerUser?.email;
        });

        const emails = (await Promise.all(emailPromises)).filter(Boolean) as string[];

        if (emails.length === 0) {
            return NextResponse.json({ ok: true, notified: 0 });
        }

        // Get host display name
        const { data: hostProfile } = await dataAdmin
            .from('profiles')
            .select('full_name, nickname, avatar_url')
            .eq('id', user.id)
            .maybeSingle();

        const hostName = hostProfile?.full_name || hostProfile?.nickname || user.email?.split('@')[0] || 'Streamer';
        const sessionTitle = session.title || 'Live Session';
        const liveWatchPath = `/evento/${session_id}`;
        const liveUrl = `https://live.gopocket.com.mx${liveWatchPath}`;

        // Send emails using fetch to Supabase Edge Function or direct SMTP
        // For now, we'll use a simple approach: store notifications in a table
        // and send via Supabase's built-in email (or we use the Resend API if configured)
        
        // Try Resend API (free tier: 100 emails/day)
        const resendKey = process.env.RESEND_API_KEY;
        
        let notifiedCount = 0;

        if (resendKey) {
            // Send via Resend API
            const batchSize = 50;
            for (let i = 0; i < emails.length; i += batchSize) {
                const batch = emails.slice(i, i + batchSize);
                try {
                    await fetch('https://api.resend.com/emails/batch', {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${resendKey}`,
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify(batch.map(email => ({
                            from: 'GoPocket Live <noreply@gopocket.com.mx>',
                            to: email,
                            subject: `🔴 ${hostName} está EN VIVO ahora!`,
                            html: `
                                <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 20px;">
                                    <div style="background: linear-gradient(135deg, #E91E63, #9C27B0); border-radius: 16px; padding: 24px; text-align: center; color: white;">
                                        <p style="font-size: 40px; margin: 0;">🔴</p>
                                        <h1 style="margin: 8px 0; font-size: 22px;">${hostName} está EN VIVO</h1>
                                        <p style="opacity: 0.9; font-size: 14px; margin: 4px 0;">${sessionTitle}</p>
                                        <a href="${liveUrl}" 
                                            style="display: inline-block; margin-top: 16px; padding: 12px 32px; background: white; color: #E91E63; font-weight: bold; text-decoration: none; border-radius: 12px; font-size: 14px;">
                                            Ver Live Ahora →
                                        </a>
                                    </div>
                                    <p style="text-align: center; color: #999; font-size: 11px; margin-top: 16px;">
                                        Recibes este email porque sigues a ${hostName} en GoPocket Live
                                    </p>
                                </div>
                            `,
                        }))),
                    });
                    notifiedCount += batch.length;
                } catch (e) {
                    console.error('[NotifyFollowers] Batch send error:', e);
                }
            }
        } else {
            // Fallback: log the notification (no email service configured)
            console.log(`[NotifyFollowers] Would notify ${emails.length} followers of ${hostName} going live. No RESEND_API_KEY configured.`);
            // Store in-app notifications as fallback
            const notifications = emails.map((_, idx) => ({
                user_id: followerIds[idx],
                type: 'live_notification',
                title: `🔴 ${hostName} está EN VIVO`,
                message: sessionTitle,
                link: liveWatchPath,
                read: false,
            }));
            
            // Try to insert into notifications table (may not exist)
            try {
                await dataAdmin.from('notifications').insert(notifications);
                notifiedCount = notifications.length;
            } catch {
                notifiedCount = 0;
            }
        }

        return NextResponse.json({ ok: true, notified: notifiedCount, total_followers: emails.length });
    } catch (e: any) {
        console.error('[NotifyFollowers] Error:', e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
