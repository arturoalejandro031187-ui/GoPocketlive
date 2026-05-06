import { NextRequest, NextResponse } from 'next/server';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { ensureLiveProfileForStories } from '@/lib/profile/ensureUserProfiles';
import {
    validateStoryFile,
    uploadStoryImage,
    uploadStoryVideo,
    inferStoryMimeType,
} from '@/lib/stories/r2-stories.service';
import {
    shouldTranscodePostVideoKey,
    triggerPostVideoTranscode,
} from '@/lib/social/triggerPostVideoTranscodeServer';

export const dynamic = 'force-dynamic';

// ─── POST /api/stories ─── Crear nueva historia ─────────────
export async function POST(req: NextRequest) {
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const authAdmin = supabaseAuthAdmin();
    const { data: { user } } = await authAdmin.auth.getUser(token);
    if (!user) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 401 });

    const ensured = await ensureLiveProfileForStories(user);
    if (!ensured.ok) {
        return NextResponse.json({ error: ensured.error }, { status: 503 });
    }

    // Validar Content-Length antes de procesar el body
    const contentLength = Number(req.headers.get('content-length') || 0);
    if (contentLength > 12 * 1024 * 1024) { // 12 MB límite absoluto del body
        return NextResponse.json({ error: 'Archivo demasiado grande' }, { status: 413 });
    }

    let formData: FormData;
    try {
        formData = await req.formData();
    } catch {
        return NextResponse.json({ error: 'FormData inválido' }, { status: 400 });
    }

    const businessProfileIdRaw = (formData.get('business_profile_id') as string | null)?.trim() || '';
    const businessProfileId = /^[0-9a-f-]{36}$/i.test(businessProfileIdRaw)
        ? businessProfileIdRaw.toLowerCase()
        : null;

    const admin = supabaseLiveDataAdmin();

    if (businessProfileId) {
        const { data: bp } = await admin
            .from('business_profiles')
            .select('id, owner_id')
            .eq('id', businessProfileId)
            .maybeSingle();
        if (!bp || String((bp as { owner_id: string }).owner_id) !== user.id) {
            return NextResponse.json({ error: 'No autorizado para publicar en este negocio' }, { status: 403 });
        }
    }

    const file = formData.get('file') as File | null;
    const thumbnailFile = formData.get('thumbnail') as File | null; // Solo para videos
    const durationSec = Number(formData.get('duration_sec') || 0) || null;

    if (!file) return NextResponse.json({ error: 'No se recibió archivo' }, { status: 400 });

    const effectiveMime = inferStoryMimeType({ type: file.type, name: file.name });
    if (!effectiveMime) {
        return NextResponse.json(
            { error: 'No se pudo detectar el tipo de archivo. Usa MP4, WebM o MOV.' },
            { status: 400 }
        );
    }

    // ── Validación server-side de MIME y tamaño ─────────────
    const validation = validateStoryFile(effectiveMime, file.size);
    if (!validation.ok) {
        return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const isVideo = effectiveMime.startsWith('video/');
    const buffer = Buffer.from(await file.arrayBuffer());

    try {
        let uploadResult;

        if (isVideo) {
            const thumbBuffer = thumbnailFile
                ? Buffer.from(await thumbnailFile.arrayBuffer())
                : null;
            uploadResult = await uploadStoryVideo(buffer, user.id, effectiveMime, thumbBuffer);
            if (shouldTranscodePostVideoKey(uploadResult.r2Key)) {
                await triggerPostVideoTranscode(uploadResult.mediaUrl, uploadResult.r2Key);
            }
        } else {
            try {
                uploadResult = await uploadStoryImage(buffer, user.id, effectiveMime);
            } catch (imgErr: unknown) {
                const msg = imgErr instanceof Error ? imgErr.message : String(imgErr);
                console.error('[stories POST] Imagen / Sharp:', msg);
                const isHeic =
                    /heic|heif|libheif|HEIF|HEIC/i.test(msg) ||
                    effectiveMime.includes('heic') ||
                    effectiveMime.includes('heif');
                return NextResponse.json(
                    {
                        error: isHeic
                            ? 'No se pudo procesar HEIC/HEIF en el servidor. Abre la foto en la galería, exporta como JPG y vuelve a subirla.'
                            : 'No se pudo procesar la imagen. Prueba con JPG o PNG, o una foto más pequeña.',
                    },
                    { status: 422 }
                );
            }
        }

        // ── Insertar en DB ──────────────────────────────────
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
        const insertRow: Record<string, unknown> = {
            user_id: user.id,
            media_url: uploadResult.mediaUrl,
            r2_key: uploadResult.r2Key,
            thumbnail_url: uploadResult.thumbnailUrl,
            media_type: uploadResult.mediaType,
            duration_sec: isVideo ? durationSec : null,
            expires_at: expiresAt,
        };
        if (businessProfileId) insertRow.business_profile_id = businessProfileId;

        const { data: story, error: insErr } = await admin
            .from('stories')
            .insert(insertRow as any)
            .select('id, created_at, expires_at')
            .single();

        if (insErr) {
            console.error('[stories POST] DB insert failed:', insErr);
            const code = (insErr as { code?: string }).code;
            const hint =
                code === '23503'
                    ? 'Perfil no encontrado en la base de datos Live. Vuelve a iniciar sesión e inténtalo de nuevo.'
                    : 'Error al guardar la historia';
            return NextResponse.json({ error: hint }, { status: 500 });
        }

        return NextResponse.json({ ok: true, story }, { status: 201 });
    } catch (e) {
        console.error('[stories POST]', e);
        return NextResponse.json({ error: 'Error interno al subir la historia' }, { status: 500 });
    }
}

// ─── GET /api/stories?user_id=&only_following=true&business_profile_id= ──────────
export async function GET(req: NextRequest) {
    const url = new URL(req.url);
    const userId = url.searchParams.get('user_id')?.trim();
    const businessWallId = url.searchParams.get('business_profile_id')?.trim();
    const onlyFollowing = url.searchParams.get('only_following') === 'true';

    // Auth opcional para saber si el viewer ya vio cada historia
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    let viewerId: string | null = null;
    if (token) {
        const { data: { user } } = await supabaseAuthAdmin().auth.getUser(token);
        viewerId = user?.id ?? null;
    }

    const admin = supabaseLiveDataAdmin();

    /** Sin embed `profiles(...)`: en algunos proyectos PostgREST falla el join y el GET dev olvía 500 → barra vacía. */
    const STORIES_SELECT = [
        'id',
        'user_id',
        'business_profile_id',
        'media_url',
        'thumbnail_url',
        'media_type',
        'duration_sec',
        'created_at',
        'expires_at',
    ].join(',');

    const baseStoriesQuery = () =>
        admin
            .from('stories')
            .select(STORIES_SELECT)
            .gt('expires_at', new Date().toISOString())
            .order('created_at', { ascending: false })
            .limit(100);

    let query;
    if (businessWallId && /^[0-9a-f-]{36}$/i.test(businessWallId)) {
        query = baseStoriesQuery().eq('business_profile_id', businessWallId.toLowerCase());
    } else if (userId) {
        query = baseStoriesQuery().eq('user_id', userId).is('business_profile_id', null);
    } else if (onlyFollowing && viewerId) {
        const { data: follows } = await admin
            .from('social_follows')
            .select('following_id')
            .eq('follower_id', viewerId);
        const followedIds = (follows || []).map((f: any) => f.following_id);
        // Incluir siempre al propio usuario en su feed
        followedIds.push(viewerId);
        query = baseStoriesQuery()
            .in('user_id', followedIds.length > 0 ? followedIds : ['__no_match__'])
            .is('business_profile_id', null);
    } else {
        query = baseStoriesQuery().is('business_profile_id', null);
    }

    const { data: storiesRaw, error } = await query;

    if (error) {
        console.error('[stories GET]', error);
        return NextResponse.json({ error: 'Error al cargar historias' }, { status: 500 });
    }

    const storiesList = storiesRaw || [];
    const userIds = [...new Set(storiesList.map((s: { user_id: string }) => s.user_id).filter(Boolean))];
    const profileById = new Map<
        string,
        { id: string; nickname: string | null; full_name: string | null; avatar_url: string | null; avatar_ring_color: string | null }
    >();
    if (userIds.length > 0) {
        const { data: profRows, error: profErr } = await admin
            .from('profiles')
            .select('id, nickname, full_name, avatar_url, avatar_ring_color')
            .in('id', userIds);
        if (profErr) {
            console.error('[stories GET] profiles batch:', profErr);
        }
        for (const p of profRows || []) {
            profileById.set(p.id, p as any);
        }
    }

    const stories = storiesList.map((s: any) => ({
        ...s,
        profiles: profileById.get(s.user_id) ?? null,
    }));

    // Si hay viewer, marcar cuáles ya vio
    let viewedIds = new Set<string>();
    if (viewerId && stories && stories.length > 0) {
        const storyIds = stories.map((s: any) => s.id);
        const { data: views } = await admin
            .from('story_views')
            .select('story_id')
            .in('story_id', storyIds)
            .eq('viewer_id', viewerId);
        viewedIds = new Set((views || []).map((v: any) => v.story_id));
    }

    const result = (stories || []).map((s: any) => ({
        ...s,
        viewed: viewerId ? viewedIds.has(s.id) : false,
    }));

    return NextResponse.json({ ok: true, stories: result });
}
