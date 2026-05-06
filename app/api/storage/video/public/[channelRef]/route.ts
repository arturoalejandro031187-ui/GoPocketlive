import { NextRequest, NextResponse } from 'next/server';
import { tryRequireAuth } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { resolvePublicChannel } from '@/lib/creatorChannels/resolvePublicChannel';

export const dynamic = 'force-dynamic';

/** Misma portada/logo para todos los viewers: canal + perfil como respaldo. */
function firstNonEmptyUrl(...candidates: (string | null | undefined)[]): string | null {
    for (const c of candidates) {
        const t = typeof c === 'string' ? c.trim() : '';
        if (t) return t;
    }
    return null;
}

/**
 * GET /api/storage/video/public/:channelRef
 * channelRef: UUID de `creator_channels`, UUID de perfil (canal por defecto), o slug del canal.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ channelRef: string }> }) {
    const { channelRef: raw } = await ctx.params;
    const channelRef = String(raw || '').trim();
    if (!channelRef) {
        return NextResponse.json({ error: 'Parámetro inválido' }, { status: 400 });
    }

    const auth = await tryRequireAuth(req);
    const viewerId = auth?.effectiveUserId?.toLowerCase() ?? null;

    const admin = supabaseLiveDataAdmin();
    const resolved = await resolvePublicChannel(admin, channelRef, { viewerUserId: viewerId });
    if ('error' in resolved) {
        return NextResponse.json({ error: resolved.error }, { status: resolved.status });
    }

    const { channel, ownerProfile } = resolved;
    const ownerId = channel.owner_id.toLowerCase();
    const isLegacySynthetic = channel.id === channel.owner_id;
    const isOwnerViewer = Boolean(viewerId && viewerId === ownerId);

    let viewerIsSubscriber = false;
    let subscriptionExpiresAt: string | null = null;

    if (viewerId && !isOwnerViewer) {
        const nowIso = new Date().toISOString();
        let subRow: { expires_at?: string } | null = null;

        const { data: byChannel } = await admin
            .from('canal_subscriptions')
            .select('status, expires_at')
            .eq('subscriber_id', viewerId)
            .eq('channel_id', channel.id)
            .eq('status', 'active')
            .gt('expires_at', nowIso)
            .order('expires_at', { ascending: false })
            .limit(1)
            .maybeSingle();

        if (byChannel) subRow = byChannel;
        if (!subRow) {
            const { data: byOwner } = await admin
                .from('canal_subscriptions')
                .select('status, expires_at')
                .eq('subscriber_id', viewerId)
                .eq('channel_owner_id', ownerId)
                .eq('status', 'active')
                .gt('expires_at', nowIso)
                .order('expires_at', { ascending: false })
                .limit(1)
                .maybeSingle();
            subRow = byOwner ?? null;
        }

        if (subRow) {
            viewerIsSubscriber = true;
            subscriptionExpiresAt = typeof subRow.expires_at === 'string' ? subRow.expires_at : null;
        }
    }

    let filesQuery = admin.from('user_video_files').select('*').eq('user_id', ownerId);
    if (!isLegacySynthetic) {
        filesQuery = filesQuery.eq('channel_id', channel.id);
    }

    const { data: filesRaw, error: fErr } = await filesQuery.order('created_at', { ascending: false }).limit(200);

    if (fErr) {
        console.error('[storage/video/public] files', fErr);
        return NextResponse.json({ error: 'No se pudo listar el canal' }, { status: 500 });
    }

    const rows = Array.isArray(filesRaw) ? filesRaw : [];

    const files = isOwnerViewer
        ? rows
        : rows.filter((r) => {
              const v = (r as Record<string, unknown>).visibility;
              return v !== 'private';
          });

    const asNonNegativeCount = (v: unknown): number => {
        const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
        if (!Number.isFinite(n) || n < 0) return 0;
        return Math.trunc(n);
    };

    const filesNormalized = files.map((r) => {
        const o = r as Record<string, unknown>;
        return {
            ...o,
            view_count: asNonNegativeCount(o.view_count),
            play_count: asNonNegativeCount(o.play_count),
            visibility:
                typeof o.visibility === 'string' && o.visibility
                    ? o.visibility
                    : 'public',
        };
    });

    let followerCount = 0;
    if (!isLegacySynthetic) {
        const { count, error: cErr } = await admin
            .from('channel_follows')
            .select('channel_id', { count: 'exact', head: true })
            .eq('channel_id', channel.id);
        if (!cErr && typeof count === 'number') followerCount = count;
    }

    const displayName =
        (channel.display_name && channel.display_name.trim()) ||
        ownerProfile.nickname?.replace(/^@+/, '').trim() ||
        ownerProfile.full_name?.trim() ||
        'Canal';

    return NextResponse.json({
        ok: true,
        channel: {
            id: channel.id,
            slug: channel.slug,
            owner_id: channel.owner_id,
        },
        owner: {
            id: ownerId,
            nickname: ownerProfile.nickname,
            full_name: ownerProfile.full_name,
            avatar_url: ownerProfile.avatar_url,
            canal_name: displayName,
            canal_avatar_url: firstNonEmptyUrl(channel.avatar_url, ownerProfile.canal_avatar_url, ownerProfile.avatar_url),
            canal_cover_url: firstNonEmptyUrl(channel.cover_url, ownerProfile.canal_cover_url),
            canal_cover_focal_x: channel.cover_focal_x,
            canal_cover_focal_y: channel.cover_focal_y,
            subscription_mode: channel.subscription_mode,
            canal_subscription_price_daily: channel.canal_subscription_price_daily,
            canal_subscription_price_weekly: channel.canal_subscription_price_weekly,
            canal_subscription_price_monthly: channel.canal_subscription_price_monthly,
            canal_subscription_price_six_months: channel.canal_subscription_price_six_months,
            canal_subscription_benefits: channel.canal_subscription_benefits,
        },
        files: filesNormalized,
        viewer_is_subscriber: viewerIsSubscriber,
        subscription_expires_at: subscriptionExpiresAt,
        follower_count: followerCount,
    });
}
