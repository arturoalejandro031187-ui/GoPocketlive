import { NextRequest, NextResponse } from 'next/server';
import { requireAdminForLiveData } from '@/lib/auth/middleware';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { getPublicSiteBaseUrl } from '@/lib/og/siteBaseUrl';
import {
    buildAdminAnalyticsOverviewFallback,
    isRpcMissingError,
} from '@/lib/admin/adminAnalyticsOverviewFallback';

export const dynamic = 'force-dynamic';

function sinceIso(days: number): string {
    return new Date(Date.now() - Math.max(1, days) * 24 * 60 * 60 * 1000).toISOString();
}

function previewText(body: string | null | undefined, max = 160) {
    const t = String(body || '')
        .replace(/\s+/g, ' ')
        .trim();
    if (!t) return '';
    return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

function firstImageUrl(images: unknown): string | null {
    if (!Array.isArray(images)) return null;
    const first = images.find((x) => typeof x === 'string' && String(x).trim().length > 0);
    return first ? String(first).trim() : null;
}

function buildPostPublicUrl(args: {
    siteBase: string;
    postId: string;
    userId: string | null;
    nickname: string | null;
    businessProfileId: string | null;
    businessHandle: string | null;
}): string | null {
    const base = args.siteBase.replace(/\/+$/, '');
    const pid = String(args.postId || '').trim();
    if (!pid) return null;

    const bizHandle = String(args.businessHandle || '')
        .replace(/^@+/, '')
        .trim()
        .toLowerCase();
    if (args.businessProfileId && bizHandle) {
        return `${base}/negocio/${encodeURIComponent(bizHandle)}`;
    }

    const nick = String(args.nickname || '')
        .replace(/^@+/, '')
        .trim();
    const uid = String(args.userId || '').trim();
    const seg = nick || uid;
    if (!seg) return null;
    return `${base}/perfil/${encodeURIComponent(seg)}/p/${encodeURIComponent(pid)}`;
}

type CountRow = { key: string; count: number };

function asCountRows(v: unknown): CountRow[] {
    if (!Array.isArray(v)) return [];
    const out: CountRow[] = [];
    for (const row of v) {
        if (!row || typeof row !== 'object') continue;
        const o = row as Record<string, unknown>;
        const key = String(o.key ?? '');
        const c = o.count;
        const count = typeof c === 'number' ? c : Number(c);
        if (!key || !Number.isFinite(count)) continue;
        out.push({ key, count });
    }
    return out;
}

function asTotals(v: unknown): {
    page_views: number;
    post_views: number;
    unique_visitors: number;
    unique_guest_visitors: number;
    unique_sessions: number;
    unique_post_visitors: number;
    guest_page_views: number;
} {
    const d = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
    const n = (x: unknown) => {
        const v0 = typeof x === 'number' ? x : Number(x);
        return Number.isFinite(v0) ? Math.trunc(v0) : 0;
    };
    return {
        page_views: n(d.page_views),
        post_views: n(d.post_views),
        unique_visitors: n(d.unique_visitors),
        unique_guest_visitors: n(d.unique_guest_visitors),
        unique_sessions: n(d.unique_sessions),
        unique_post_visitors: n(d.unique_post_visitors),
        guest_page_views: n(d.guest_page_views),
    };
}

export async function GET(req: NextRequest) {
    try {
        await requireAdminForLiveData(req, { staffMenuKey: 'admin_analitica' });
        const days = Number(new URL(req.url).searchParams.get('days') || 7);
        const since = sinceIso(Number.isFinite(days) ? days : 7);
        const db = supabaseAdminLive();
        const siteBase = getPublicSiteBaseUrl();

        const { data: rawAgg, error: rpcErr } = await db.rpc('admin_web_analytics_overview', { p_since: since });

        let agg: Record<string, unknown> | null = null;
        let fallbackMeta: { warning: string | null; usedFallback: boolean } = {
            warning: null,
            usedFallback: false,
        };

        if (rpcErr && isRpcMissingError(rpcErr.message)) {
            try {
                const fb = await buildAdminAnalyticsOverviewFallback(db, since);
                agg = fb.agg as Record<string, unknown>;
                fallbackMeta = {
                    usedFallback: true,
                    warning:
                        fb.warning ||
                        'La función SQL admin_web_analytics_overview no está en la base. Los totales de vistas son exactos; visitantes únicos y tops pueden ser parciales. Ejecuta en Supabase la migración 20260528140000_admin_web_analytics_overview_rpc.sql.',
                };
            } catch (fallbackErr: unknown) {
                const m = fallbackErr instanceof Error ? fallbackErr.message : 'Error al calcular analítica sin RPC';
                return NextResponse.json(
                    {
                        error: m,
                        hint: 'Ejecuta en el SQL Editor de Supabase (proyecto Live) el archivo supabase/migrations/20260528140000_admin_web_analytics_overview_rpc.sql para crear la función admin_web_analytics_overview.',
                    },
                    { status: 500 }
                );
            }
        } else if (rpcErr) {
            return NextResponse.json(
                {
                    error: rpcErr.message,
                    hint: 'Si el error menciona admin_web_analytics_overview, aplica la migración 20260528140000_admin_web_analytics_overview_rpc.sql en Supabase.',
                },
                { status: 500 }
            );
        } else {
            agg = rawAgg as Record<string, unknown> | null;
        }
        if (!agg || typeof agg !== 'object') {
            return NextResponse.json({ error: 'Respuesta vacía de analítica' }, { status: 500 });
        }

        const totals = asTotals(agg.totals);
        const topPages = asCountRows(agg.top_pages);
        const topGuestPages = asCountRows(agg.top_guest_pages);
        const topPosts = asCountRows(agg.top_posts);
        const topSources = asCountRows(agg.traffic_sources);
        const topSocial = asCountRows(agg.social_sources);

        const topPostIds = topPosts.map((p) => p.key).filter(Boolean);
        const postById = new Map<
            string,
            {
                id: string;
                body: string | null;
                images: unknown;
                user_id: string | null;
                business_profile_id: string | null;
            }
        >();
        const profileById = new Map<string, { id: string; nickname: string | null; full_name: string | null }>();
        const bizById = new Map<string, { id: string; name: string | null; handle: string | null }>();

        if (topPostIds.length) {
            const { data: postRows2, error: postMetaErr } = await db
                .from('social_posts')
                .select('id, body, images, user_id, business_profile_id')
                .in('id', topPostIds);
            if (!postMetaErr && Array.isArray(postRows2)) {
                for (const row of postRows2 as any[]) {
                    if (row?.id) postById.set(String(row.id), row);
                }
            }

            const userIds = [...new Set([...postById.values()].map((p) => String(p.user_id || '')).filter(Boolean))];
            const bizIds = [...new Set([...postById.values()].map((p) => String(p.business_profile_id || '')).filter(Boolean))];

            const [profRes, bizRes] = await Promise.all([
                userIds.length
                    ? db.from('profiles').select('id, nickname, full_name').in('id', userIds)
                    : Promise.resolve({ data: [] as any[], error: null } as any),
                bizIds.length
                    ? db.from('business_profiles').select('id, name, handle').in('id', bizIds)
                    : Promise.resolve({ data: [] as any[], error: null } as any),
            ]);

            if (!profRes.error && Array.isArray(profRes.data)) {
                for (const row of profRes.data as any[]) {
                    if (row?.id) profileById.set(String(row.id), row);
                }
            }
            if (!bizRes.error && Array.isArray(bizRes.data)) {
                for (const row of bizRes.data as any[]) {
                    if (row?.id) bizById.set(String(row.id), row);
                }
            }
        }

        const top_posts_detail = topPosts.map(({ key, count }) => {
            const post = postById.get(key);
            const uid = post?.user_id ? String(post.user_id) : '';
            const prof = uid ? profileById.get(uid) : undefined;
            const bizId = post?.business_profile_id ? String(post.business_profile_id) : '';
            const biz = bizId ? bizById.get(bizId) : undefined;

            const title = previewText(post?.body || '', 140) || '(publicación sin texto)';
            const thumb = firstImageUrl(post?.images);

            const author = biz?.name?.trim()
                ? `${biz.name.trim()}${biz.handle ? ` (@${String(biz.handle).replace(/^@+/, '')})` : ''}`
                : (prof?.full_name || prof?.nickname || uid || '—').toString();

            const url = post
                ? buildPostPublicUrl({
                      siteBase,
                      postId: String(post.id),
                      userId: uid || null,
                      nickname: prof?.nickname ?? null,
                      businessProfileId: bizId || null,
                      businessHandle: biz?.handle ?? null,
                  })
                : null;

            return {
                post_id: key,
                views: count,
                title,
                thumbnail_url: thumb,
                author_label: author,
                public_url: url,
            };
        });

        return NextResponse.json({
            ok: true,
            range_days: days,
            since,
            totals,
            top_pages: topPages,
            top_guest_pages: topGuestPages,
            top_posts: topPosts,
            top_posts_detail: top_posts_detail,
            traffic_sources: topSources,
            social_sources: topSocial,
            analytics_fallback: fallbackMeta.usedFallback,
            warning: fallbackMeta.warning,
        });
    } catch (e: any) {
        const msg = e?.message || 'Error interno';
        const status = /No autorizado|Unauthorized|Forbidden/i.test(msg) ? 403 : 500;
        return NextResponse.json({ error: msg }, { status });
    }
}
