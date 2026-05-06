/**
 * Caché de sesión/perfil para el shell: evita parpadeo de avatar al recargar o volver a la app.
 * Incluye snapshot mínimo del modo empresa (logo, nombre, handle) alineado con `BusinessProfileContext`.
 * La imagen (URL) puede ser larga → va en localStorage; cookie solo guarda referencia mínima (uid).
 */

import {
    GP_ACTIVE_BUSINESS_PROFILE_ID_KEY,
    GP_ACTIVE_BUSINESS_SNAPSHOT_KEY,
} from '@/lib/social/businessActingStorageKeys';

const SHELL_CACHE_KEY = 'gp_shell_session_v1';
const DASH_USER_KEY = 'gp_dash_user';
const DASH_PROFILE_KEY = 'gp_dash_profile';
const COOKIE_UID = 'gp_uid';

export type ShellBusinessSnap = {
    id: string;
    name: string;
    handle: string;
    avatar_url: string | null;
    avatar_ring_color?: string | null;
};

type CachedPayload = {
    userId: string;
    user: { id: string; email?: string };
    profile: Record<string, unknown> | null;
    business: ShellBusinessSnap | null;
    updatedAt: number;
};

function setUidCookie(userId: string) {
    if (typeof document === 'undefined') return;
    const secure = typeof window !== 'undefined' && window.location?.protocol === 'https:' ? ';Secure' : '';
    const maxAge = 60 * 60 * 24 * 365;
    document.cookie = `${COOKIE_UID}=${encodeURIComponent(userId)};path=/;max-age=${maxAge};SameSite=Lax${secure}`;
}

function clearUidCookie() {
    if (typeof document === 'undefined') return;
    document.cookie = `${COOKIE_UID}=;path=/;max-age=0;SameSite=Lax`;
}

function readExistingBusinessForUser(userId: string): ShellBusinessSnap | null {
    try {
        const raw = window.localStorage.getItem(SHELL_CACHE_KEY);
        if (!raw) return null;
        const j = JSON.parse(raw) as CachedPayload;
        if (j?.userId !== userId) return null;
        return j.business ?? null;
    } catch {
        return null;
    }
}

export function readShellCache(): {
    user: Record<string, unknown>;
    profile: Record<string, unknown> | null;
    business: ShellBusinessSnap | null;
} | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = window.localStorage.getItem(SHELL_CACHE_KEY);
        if (raw) {
            const j = JSON.parse(raw) as CachedPayload;
            if (j?.userId && j?.user?.id === j.userId) {
                return {
                    user: j.user as Record<string, unknown>,
                    profile: j.profile,
                    business: j.business ?? null,
                };
            }
        }
    } catch {
        /* noop */
    }
    try {
        const uRaw = window.sessionStorage.getItem(DASH_USER_KEY);
        const pRaw = window.sessionStorage.getItem(DASH_PROFILE_KEY);
        if (!uRaw || !pRaw) return null;
        const user = JSON.parse(uRaw) as Record<string, unknown>;
        const profile = JSON.parse(pRaw) as Record<string, unknown>;
        const uid = typeof user?.id === 'string' ? user.id : null;
        const pid = typeof profile?.id === 'string' ? profile.id : null;
        if (uid && pid && uid === pid) {
            return { user, profile, business: null };
        }
    } catch {
        /* noop */
    }
    return null;
}

/**
 * @param business `undefined` = no tocar empresa en caché; `null` = modo personal; objeto = modo empresa.
 */
export function writeShellCache(
    user: { id: string; email?: string | null } | Record<string, unknown> | null,
    profile: Record<string, unknown> | null,
    business?: ShellBusinessSnap | null
): void {
    if (typeof window === 'undefined') return;
    const id = user && typeof (user as { id?: unknown }).id === 'string' ? (user as { id: string }).id : null;
    if (!id) {
        clearShellCache();
        return;
    }
    try {
        const email =
            typeof (user as { email?: unknown }).email === 'string'
                ? ((user as { email: string }).email as string)
                : undefined;
        const nextBusiness =
            business === undefined ? readExistingBusinessForUser(id) ?? null : business;
        const payload: CachedPayload = {
            userId: id,
            user: { id, ...(email ? { email } : {}) },
            profile: profile && typeof profile === 'object' ? profile : null,
            business: nextBusiness,
            updatedAt: Date.now(),
        };
        window.localStorage.setItem(SHELL_CACHE_KEY, JSON.stringify(payload));
        window.sessionStorage.setItem(DASH_USER_KEY, JSON.stringify(user));
        if (profile) window.sessionStorage.setItem(DASH_PROFILE_KEY, JSON.stringify(profile));
        setUidCookie(id);
    } catch {
        /* noop */
    }
}

/** Actualiza solo el bloque empresa dentro de la caché del shell (p. ej. tras `writeSnapshot` en contexto). */
export function patchShellCacheBusiness(userId: string, business: ShellBusinessSnap | null): void {
    if (typeof window === 'undefined') return;
    try {
        const raw = window.localStorage.getItem(SHELL_CACHE_KEY);
        if (!raw) return;
        const j = JSON.parse(raw) as CachedPayload;
        if (j.userId !== userId) return;
        j.business = business;
        j.updatedAt = Date.now();
        window.localStorage.setItem(SHELL_CACHE_KEY, JSON.stringify(j));
    } catch {
        /* noop */
    }
}

export function clearShellCache(): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.removeItem(SHELL_CACHE_KEY);
        window.sessionStorage.removeItem(DASH_USER_KEY);
        window.sessionStorage.removeItem(DASH_PROFILE_KEY);
        window.localStorage.removeItem(GP_ACTIVE_BUSINESS_PROFILE_ID_KEY);
        window.localStorage.removeItem(GP_ACTIVE_BUSINESS_SNAPSHOT_KEY);
        window.sessionStorage.removeItem(GP_ACTIVE_BUSINESS_PROFILE_ID_KEY);
        window.sessionStorage.removeItem(GP_ACTIVE_BUSINESS_SNAPSHOT_KEY);
        clearUidCookie();
    } catch {
        /* noop */
    }
}
