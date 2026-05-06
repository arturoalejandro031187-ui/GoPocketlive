import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { deleteR2Keys } from '@/lib/r2.service';
import { endLiveSessionServer } from '@/lib/live/end-session-server';
import { cleanupLiveSessionR2Assets } from '@/lib/live/cleanup-live-session-r2';
import { userCanModerateSocialPost, userCanDeleteSocialPost } from '@/lib/social/postModeration';
import { persistSocialPostLinkPreview } from '@/lib/link-preview/persistSocialPostLinkPreview';

function parseR2KeyFromUrl(url: string): string | null {
    try {
        const u = new URL(url);
        const p = u.pathname.replace(/^\/+/, '');
        return p || null;
    } catch {
        return null;
    }
}

// DELETE /api/social/posts/[id]
export async function DELETE(req: NextRequest, props: { params: Promise<{ id: string }> }) {
    const params = await props.params;
    const authAdmin = supabaseAdminAuth();
    const liveAdmin = supabaseAdminLive();
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // Validar JWT contra el proyecto Auth (fuente de sesión del cliente).
    const { data: { user }, error: authErr } = await authAdmin.auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // Verify ownership
    // Tolerar entornos donde social_* pueda estar en Live o Auth.
    const candidates = [liveAdmin, authAdmin];
    let post: any = null;
    let dbForDelete: any = null;

    for (const db of candidates) {
        let res = await db
            .from('social_posts')
            .select('id, user_id, images, live_session_id, business_profile_id, community_id')
            .eq('id', params.id)
            .maybeSingle();
        if (res.error) {
            res = await db.from('social_posts').select('id, user_id, images, live_session_id, community_id').eq('id', params.id).maybeSingle();
        }
        if (res.error) {
            res = await db.from('social_posts').select('id, user_id, images, community_id').eq('id', params.id).maybeSingle();
        }
        if (res.data) {
            post = res.data;
            dbForDelete = db;
            break;
        }
    }

    if (!post || !dbForDelete) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const allowed = await userCanDeleteSocialPost(liveAdmin, user.id, post);
    if (!allowed) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const imageUrls: string[] = Array.isArray((post as any).images) ? (post as any).images : [];
    const r2KeysFromPost = imageUrls
        .map(parseR2KeyFromUrl)
        .filter((k): k is string => Boolean(k));

    // También limpiar imágenes adjuntas en comentarios del post.
    const { data: comments } = await dbForDelete
        .from('social_comments')
        .select('image_url')
        .eq('post_id', params.id);
    const r2KeysFromComments = (comments || [])
        .map((c: any) => parseR2KeyFromUrl(c?.image_url || ''))
        .filter((k): k is string => Boolean(k));

    const r2Keys = [...new Set([...r2KeysFromPost, ...r2KeysFromComments])];

    const liveSid = typeof (post as { live_session_id?: string | null }).live_session_id === 'string'
        ? String((post as { live_session_id?: string }).live_session_id).trim()
        : '';

    if (liveSid) {
        try {
            const { data: sess } = await liveAdmin.from('live_sessions').select('id, status').eq('id', liveSid).maybeSingle();
            if (sess?.status === 'live') {
                await endLiveSessionServer(liveSid, 0);
            } else {
                await cleanupLiveSessionR2Assets(liveSid);
            }
        } catch (e) {
            console.error('[social/posts DELETE] live cleanup:', e);
            try {
                await cleanupLiveSessionR2Assets(liveSid);
            } catch {
                /* ignore */
            }
        }
    }

    if (r2Keys.length > 0) {
        try {
            await deleteR2Keys(r2Keys);
        } catch (e: any) {
            console.error('[social/posts/delete] R2 delete error:', e?.message || e);
            return NextResponse.json({ error: 'No se pudo borrar la imagen en R2' }, { status: 500 });
        }
    }

    const { error } = await dbForDelete
        .from('social_posts')
        .delete()
        .eq('id', params.id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
}
export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
    const params = await props.params;
    const authAdmin = supabaseAdminAuth();
    const liveAdmin = supabaseAdminLive();
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { data: { user }, error: authErr } = await authAdmin.auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const bodyData = await req.json().catch(() => ({}));
    const newBody = typeof bodyData.body === 'string' ? bodyData.body.trim() : '';
    const rawImages: string[] = Array.isArray(bodyData.images) ? bodyData.images : [];
    const expectedUpdatedAt = bodyData.expected_updated_at;
    const pinInRequest =
        typeof bodyData.is_pinned_to_profile === 'boolean' ? bodyData.is_pinned_to_profile : null;
    const wantsPinOnly =
        pinInRequest !== null &&
        !Object.prototype.hasOwnProperty.call(bodyData, 'body') &&
        !Object.prototype.hasOwnProperty.call(bodyData, 'images');

    // Normalizing and deduplicating
    const newImages = [...new Set(rawImages.filter(i => typeof i === 'string' && i.trim().length > 0))];

    const candidates = [liveAdmin, authAdmin];
    let post: any = null;
    let dbForUpdate: any = null;

    for (const db of candidates) {
        let res = await db
            .from('social_posts')
            .select(
                'id, user_id, images, updated_at, created_at, business_profile_id, is_share, shared_post_id, community_id, is_pinned_to_profile, pinned_to_profile_at'
            )
            .eq('id', params.id)
            .maybeSingle();
        if (res.error) {
            res = await db
                .from('social_posts')
                .select('id, user_id, images, updated_at, created_at, business_profile_id, is_share, shared_post_id, community_id')
                .eq('id', params.id)
                .maybeSingle();
        }
        if (res.error) {
            res = await db
                .from('social_posts')
                .select('id, user_id, images, updated_at, created_at, is_share, shared_post_id')
                .eq('id', params.id)
                .maybeSingle();
        }
        if (res.data) {
            post = res.data;
            dbForUpdate = db;
            break;
        }
    }

    if (!post || !dbForUpdate) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const allowedPatch = await userCanModerateSocialPost(liveAdmin, user.id, post);
    if (!allowedPatch) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    // Optimistic Concurrency Control
    const currentVersion = post.updated_at || post.created_at;
    if (expectedUpdatedAt && currentVersion !== expectedUpdatedAt) {
        return NextResponse.json({ error: 'El post fue modificado en otra sesion', current_version: currentVersion }, { status: 409 });
    }

    const isoNow = new Date().toISOString();
    const MAX_PROFILE_PINS = 8;

    if (wantsPinOnly && pinInRequest !== null) {
        if (post.community_id != null && String(post.community_id).trim() !== '') {
            return NextResponse.json(
                { error: 'Las publicaciones de grupo no se pueden fijar en el perfil' },
                { status: 400 }
            );
        }
        if (pinInRequest === true) {
            let countQ = dbForUpdate
                .from('social_posts')
                .select('id', { count: 'exact', head: true })
                .eq('is_pinned_to_profile', true)
                .neq('id', params.id)
                .is('community_id', null);
            if (post.business_profile_id) {
                countQ = countQ.eq('business_profile_id', post.business_profile_id);
            } else {
                countQ = countQ.eq('user_id', post.user_id).is('business_profile_id', null);
            }
            const { count: pinCount, error: cErr } = await countQ;
            if (cErr) {
                const msg = (cErr.message || '').toLowerCase();
                if (!msg.includes('is_pinned_to_profile')) {
                    return NextResponse.json({ error: cErr.message }, { status: 500 });
                }
            } else if ((pinCount ?? 0) >= MAX_PROFILE_PINS) {
                return NextResponse.json(
                    { error: `Solo puedes fijar hasta ${MAX_PROFILE_PINS} publicaciones en el perfil` },
                    { status: 400 }
                );
            }
        }
        const pinPayload: Record<string, unknown> = {
            is_pinned_to_profile: pinInRequest,
            pinned_to_profile_at: pinInRequest ? isoNow : null,
            updated_at: isoNow,
        };
        const { error: pinErr } = await dbForUpdate.from('social_posts').update(pinPayload).eq('id', params.id);
        if (pinErr) {
            const msg = (pinErr.message || '').toLowerCase();
            if (msg.includes('is_pinned_to_profile') || msg.includes('pinned_to_profile_at')) {
                return NextResponse.json(
                    { error: 'Tu base de datos aún no tiene la función de fijar. Aplica la migración más reciente.' },
                    { status: 503 }
                );
            }
            return NextResponse.json({ error: pinErr.message }, { status: 500 });
        }
        return NextResponse.json({ ok: true, updated_at: isoNow, is_pinned_to_profile: pinInRequest });
    }

    if (newBody.length === 0 && newImages.length === 0) {
        return NextResponse.json({ error: 'El post no puede estar vacio' }, { status: 400 });
    }
    if (newBody.length > 2000) {
        return NextResponse.json({ error: 'El texto es muy largo' }, { status: 400 });
    }
    if (newImages.length > 15) {
        return NextResponse.json({ error: 'Máximo 15 imágenes' }, { status: 400 });
    }

    // Calcular fotos huérfanas
    const oldImages: string[] = Array.isArray(post.images) ? post.images : [];
    const orphanedUrls = oldImages.filter(url => !newImages.includes(url));

    // Strict URL Prefix Validation (only delete own objects)
    const keysToDelete = orphanedUrls
        .map(parseR2KeyFromUrl)
        .filter((k): k is string => Boolean(k) && k.startsWith(`social/${user.id}/`));

    console.log(`[social/posts/PATCH] Editando ${params.id}. Borrando de R2: ${keysToDelete.length} files.`);

    const updateRow: Record<string, unknown> = {
        body: newBody || null,
        images: newImages,
        updated_at: isoNow,
    };
    if (pinInRequest !== null && (post.community_id == null || String(post.community_id).trim() === '')) {
        if (pinInRequest === true) {
            let countQ = dbForUpdate
                .from('social_posts')
                .select('id', { count: 'exact', head: true })
                .eq('is_pinned_to_profile', true)
                .neq('id', params.id)
                .is('community_id', null);
            if (post.business_profile_id) {
                countQ = countQ.eq('business_profile_id', post.business_profile_id);
            } else {
                countQ = countQ.eq('user_id', post.user_id).is('business_profile_id', null);
            }
            const { count: pinCount, error: cErr } = await countQ;
            if (!cErr && (pinCount ?? 0) >= MAX_PROFILE_PINS) {
                return NextResponse.json(
                    { error: `Solo puedes fijar hasta ${MAX_PROFILE_PINS} publicaciones en el perfil` },
                    { status: 400 }
                );
            }
        }
        updateRow.is_pinned_to_profile = pinInRequest;
        updateRow.pinned_to_profile_at = pinInRequest ? isoNow : null;
    }

    const { error: updateError } = await dbForUpdate.from('social_posts').update(updateRow).eq('id', params.id);

    if (updateError) {
        const msg = (updateError.message || '').toLowerCase();
        if (msg.includes('is_pinned_to_profile') || msg.includes('pinned_to_profile_at')) {
            delete updateRow.is_pinned_to_profile;
            delete updateRow.pinned_to_profile_at;
            const { error: retryErr } = await dbForUpdate.from('social_posts').update(updateRow).eq('id', params.id);
            if (retryErr) return NextResponse.json({ error: retryErr.message }, { status: 500 });
        } else {
            return NextResponse.json({ error: updateError.message }, { status: 500 });
        }
    }

    const skipLp =
        Boolean((post as { shared_post_id?: string | null }).shared_post_id) ||
        (post as { is_share?: boolean }).is_share === true;
    await persistSocialPostLinkPreview(dbForUpdate, params.id, newBody, { skipExternalPreview: skipLp });

    // Borrado asíncrono con tolerancia
    if (keysToDelete.length > 0) {
        deleteR2Keys(keysToDelete).catch(err => {
            console.error('[social/posts/PATCH] Async R2 delete failed:', err);
        });
    }

    return NextResponse.json({ ok: true, updated_at: isoNow });
}
