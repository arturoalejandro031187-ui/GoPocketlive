import type { User } from '@supabase/supabase-js';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { isTrivialRepeatedString } from '@/lib/social/profileValidation';

function metaString(meta: Record<string, unknown> | undefined, ...keys: string[]) {
    if (!meta) return '';
    for (const k of keys) {
        const v = meta[k];
        if (typeof v === 'string' && v.trim()) return v.trim();
    }
    return '';
}

function slugifyNickname(raw: string) {
    const s = raw.toLowerCase().replace(/@/g, '').replace(/[^a-z0-9]/g, '').slice(0, 40);
    return s || '';
}

async function nicknameTaken(admin: ReturnType<typeof supabaseAdminAuth>, candidate: string, userId: string) {
    const { data: a } = await admin.from('profiles').select('id').ilike('nickname', candidate).neq('id', userId).maybeSingle();
    if (a) return true;
    const { data: b } = await admin.from('profiles').select('id').ilike('nickname', `@${candidate}`).neq('id', userId).maybeSingle();
    return Boolean(b);
}

async function pickUniqueNickname(
    admin: ReturnType<typeof supabaseAdminAuth>,
    userId: string,
    base: string
) {
    let candidate = base || `user${userId.replace(/-/g, '').slice(0, 12)}`;
    if (candidate.length < 3) candidate = `u${userId.replace(/-/g, '').slice(0, 10)}`;
    for (let i = 0; i < 12; i++) {
        const c = i === 0 ? candidate : `${base}${Math.floor(1000 + Math.random() * 9000)}`;
        if (!(await nicknameTaken(admin, c, userId))) return c;
    }
    return `${base}${userId.slice(0, 8)}`;
}

export type EnsureProfilesResult =
    | { ok: true; profile: Record<string, unknown>; liveOk: boolean }
    | { ok: false; error: string };

/**
 * Garantiza fila `profiles` en Auth y, si es posible, espejo en Live (misma lógica que POST /api/auth/ensure-profile).
 * Imprescindible antes de insertar en tablas Live con FK a `profiles(id)` (p. ej. stories).
 */
export async function ensureUserProfilesInAuthAndLive(user: User): Promise<EnsureProfilesResult> {
    try {
        const meta = (user.user_metadata || {}) as Record<string, unknown>;
        const emailLocal = user.email?.split('@')[0] || '';

        const derivedName =
            metaString(meta, 'full_name', 'fullName', 'name', 'display_name', 'displayName', 'nickname', 'username') ||
            (emailLocal ? emailLocal.charAt(0).toUpperCase() + emailLocal.slice(1) : 'Usuario');

        const derivedAvatar = metaString(meta, 'avatar_url', 'picture', 'avatar_url_public');

        const authAdmin = supabaseAdminAuth();
        const { data: existing } = await authAdmin.from('profiles').select('id, full_name, nickname, avatar_url').eq('id', user.id).maybeSingle();

        const full_name = existing?.full_name?.trim() || derivedName;
        let nickname = existing?.nickname?.trim() || '';
        if (!nickname) {
            let fromMeta = slugifyNickname(metaString(meta, 'nickname', 'username', 'preferred_username'));
            const fromEmail = slugifyNickname(emailLocal);
            let base = fromMeta || fromEmail || slugifyNickname(derivedName);
            if (isTrivialRepeatedString(base, 6) || base.length < 3) {
                base = fromEmail && !isTrivialRepeatedString(fromEmail, 6) ? fromEmail : `user${user.id.replace(/-/g, '').slice(0, 10)}`;
            }
            nickname = await pickUniqueNickname(authAdmin, user.id, base);
        }

        const avatar_url = existing?.avatar_url?.trim() || derivedAvatar || null;

        const payload = {
            id: user.id,
            email: user.email ?? null,
            full_name,
            nickname,
            avatar_url,
            updated_at: new Date().toISOString(),
        };

        const authUpsert = await authAdmin.from('profiles').upsert(payload);
        if (authUpsert.error) {
            return { ok: false, error: authUpsert.error.message || 'Error al guardar perfil' };
        }

        let liveOk = true;
        try {
            const liveAdmin = supabaseAdminLive();
            const liveUpsert = await liveAdmin.from('profiles').upsert(payload);
            if (liveUpsert.error) {
                console.warn('[ensureUserProfiles] live mirror:', liveUpsert.error.message);
                liveOk = false;
            }
        } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : String(e);
            console.warn('[ensureUserProfiles] live client:', msg);
            liveOk = false;
        }

        return { ok: true, profile: payload, liveOk };
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error';
        return { ok: false, error: msg };
    }
}

/**
 * Solo comprueba / crea fila en Live vía `ensureUserProfilesInAuthAndLive` (idempotente).
 * Tras el upsert, **verifica** lectura en Live: si PostgREST no devolvió error pero la fila no está,
 * reintenta upsert (evita carreras / caché) antes de fallar.
 */
export async function ensureLiveProfileForStories(user: User): Promise<{ ok: true } | { ok: false; error: string }> {
    const r = await ensureUserProfilesInAuthAndLive(user);
    if (!r.ok) return { ok: false, error: r.error };
    if (!r.liveOk) {
        return {
            ok: false,
            error:
                'Tu perfil no está sincronizado con el servidor Live. Cierra sesión y vuelve a entrar, o reintenta en unos segundos.',
        };
    }

    const live = supabaseAdminLive();
    const verify = async () => {
        const { data, error } = await live.from('profiles').select('id').eq('id', user.id).maybeSingle();
        if (error) return { ok: false as const, error: error.message };
        if (data?.id) return { ok: true as const };
        return { ok: false as const, error: '' };
    };

    let v = await verify();
    if (v.ok) return { ok: true };

    const retry = await live.from('profiles').upsert(r.profile);
    if (retry.error) {
        return { ok: false, error: retry.error.message || 'No se pudo sincronizar tu perfil en Live.' };
    }
    v = await verify();
    if (v.ok) return { ok: true };

    return {
        ok: false,
        error: 'Tu perfil no aparece en el servidor Live tras sincronizar. Cierra sesión y vuelve a entrar.',
    };
}
