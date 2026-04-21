import type { SupabaseClient } from '@supabase/supabase-js';
import {
    deleteR2Keys,
    deleteWebpImageVariantKeysByBasePrefix,
    deleteR2Folder,
    extractR2ObjectKeyFromPublicUrl,
    isR2Configured,
} from '@/lib/r2.service';
import { userVideoR2Prefix } from '@/lib/storage/videoStorageCatalog';

async function deleteR2UrlFully(url: string | null | undefined): Promise<void> {
    if (!isR2Configured()) return;
    const k = extractR2ObjectKeyFromPublicUrl(url);
    if (!k) return;
    if (/\.webp$/i.test(k)) {
        const base = k.replace(/-(thumb|medium|large)\.webp$/i, '');
        await deleteWebpImageVariantKeysByBasePrefix(base);
    } else {
        await deleteR2Keys([k]);
    }
}

function collectStringsFromImagesField(images: unknown): string[] {
    if (!images) return [];
    if (Array.isArray(images)) return images.filter((u): u is string => typeof u === 'string' && u.trim().length > 0);
    return [];
}

/**
 * Borra vídeos del canal (RPC + R2), carpeta R2 del canal, portada/avatar del canal y la fila `creator_channels`.
 */
export async function purgeCreatorChannelCompletely(
    admin: SupabaseClient,
    channelId: string,
): Promise<{ ok: boolean; error?: string }> {
    const { data: chRow, error: chErr } = await admin
        .from('creator_channels')
        .select('id, owner_id, avatar_url, cover_url')
        .eq('id', channelId)
        .maybeSingle();
    if (chErr) return { ok: false, error: chErr.message };
    if (!chRow) return { ok: false, error: 'Canal no encontrado' };

    const ownerId = String((chRow as { owner_id: string }).owner_id);

    const { data: fileRows, error: listErr } = await admin.from('user_video_files').select('id').eq('channel_id', channelId);
    if (listErr) return { ok: false, error: listErr.message };

    for (const fr of fileRows || []) {
        const fid = String((fr as { id: string }).id);
        const { data: rpcResult, error: rpcErr } = await admin.rpc('storage_video_delete_file', {
            p_user_id: ownerId,
            p_file_id: fid,
        });
        if (rpcErr) {
            console.warn('[purge channel] rpc delete video', fid, rpcErr);
            continue;
        }
        const row = rpcResult as { ok?: boolean; r2_key?: string; thumbnail_r2_key?: string } | null;
        if (!row?.ok) continue;
        if (isR2Configured() && row.thumbnail_r2_key) {
            try {
                await deleteWebpImageVariantKeysByBasePrefix(row.thumbnail_r2_key);
            } catch (e) {
                console.warn('[purge channel] thumb variants', e);
            }
        }
        if (isR2Configured() && row.r2_key) {
            try {
                await deleteR2Keys([row.r2_key]);
            } catch (e) {
                console.warn('[purge channel] r2 main', e);
            }
        }
    }

    if (isR2Configured()) {
        try {
            await deleteR2Folder(userVideoR2Prefix(ownerId, channelId));
        } catch (e) {
            console.warn('[purge channel] folder sweep', e);
        }
    }

    await deleteR2UrlFully((chRow as { avatar_url?: string | null }).avatar_url);
    await deleteR2UrlFully((chRow as { cover_url?: string | null }).cover_url);

    const { error: delErr } = await admin.from('creator_channels').delete().eq('id', channelId);
    if (delErr) return { ok: false, error: delErr.message };
    return { ok: true };
}

/**
 * Elimina R2 de publicaciones e historias del negocio, filas relacionadas y `business_profiles`.
 */
export async function purgeBusinessProfileCompletely(
    admin: SupabaseClient,
    businessProfileId: string,
): Promise<{ ok: boolean; error?: string }> {
    const { data: bp, error: bpErr } = await admin
        .from('business_profiles')
        .select('id, avatar_url, cover_url')
        .eq('id', businessProfileId)
        .maybeSingle();
    if (bpErr) return { ok: false, error: bpErr.message };
    if (!bp) return { ok: false, error: 'Perfil no encontrado' };

    const { data: posts, error: pErr } = await admin.from('social_posts').select('id, images').eq('business_profile_id', businessProfileId);
    if (pErr) return { ok: false, error: pErr.message };

    for (const p of posts || []) {
        for (const url of collectStringsFromImagesField((p as { images?: unknown }).images)) {
            await deleteR2UrlFully(url);
        }
    }
    const { error: delPostsErr } = await admin.from('social_posts').delete().eq('business_profile_id', businessProfileId);
    if (delPostsErr) return { ok: false, error: delPostsErr.message };

    const { data: stories, error: sErr } = await admin
        .from('stories')
        .select('id, media_url, thumbnail_url')
        .eq('business_profile_id', businessProfileId);
    if (sErr) return { ok: false, error: sErr.message };

    for (const s of stories || []) {
        await deleteR2UrlFully((s as { media_url?: string | null }).media_url);
        await deleteR2UrlFully((s as { thumbnail_url?: string | null }).thumbnail_url);
    }
    const { error: delStoriesErr } = await admin.from('stories').delete().eq('business_profile_id', businessProfileId);
    if (delStoriesErr) return { ok: false, error: delStoriesErr.message };

    await deleteR2UrlFully((bp as { avatar_url?: string | null }).avatar_url);
    await deleteR2UrlFully((bp as { cover_url?: string | null }).cover_url);

    const { error: delBpErr } = await admin.from('business_profiles').delete().eq('id', businessProfileId);
    if (delBpErr) return { ok: false, error: delBpErr.message };
    return { ok: true };
}
