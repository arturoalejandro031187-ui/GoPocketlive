'use client';

import { createContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase/client';
import { normalizeBusinessHandle } from '@/lib/business/assertBusinessHandleAvailable';
import {
    GP_ACTIVE_BUSINESS_PROFILE_ID_KEY as SESSION_KEY,
    GP_ACTIVE_BUSINESS_SNAPSHOT_KEY as SESSION_SNAPSHOT_KEY,
} from '@/lib/social/businessActingStorageKeys';
import { patchShellCacheBusiness } from '@/lib/social/shellSessionCache';
import { clearActingCreatorChannel } from '@/lib/social/creatorChannelActingStorage';

export type BusinessProfile = {
    id: string;
    name: string;
    handle: string;
    bio: string | null;
    avatar_url: string | null;
    cover_url: string | null;
    category: string | null;
    gopocket_seller_id: string | null;
    avatar_ring_color?: string | null;
    business_name_changed_at?: string | null;
    handle_changed_at?: string | null;
    is_active: boolean;
    created_at: string;
    unread_notifications_count?: number;
};

type ActiveProfileCtx = {
    /** null = perfil personal del usuario */
    activeBusinessProfile: BusinessProfile | null;
    businessProfiles: BusinessProfile[];
    loading: boolean;
    switchProfile: (profile: BusinessProfile | null) => void;
    refreshProfiles: () => Promise<void>;
};

function readBrowserStorage(key: string): string | null {
    if (typeof window === 'undefined') return null;
    try {
        const v = localStorage.getItem(key);
        if (v != null) return v;
        const legacy = sessionStorage.getItem(key);
        if (legacy != null) {
            try {
                localStorage.setItem(key, legacy);
            } catch {
                /* ignore */
            }
            sessionStorage.removeItem(key);
            return legacy;
        }
        return null;
    } catch {
        try {
            return sessionStorage.getItem(key);
        } catch {
            return null;
        }
    }
}

function writeBrowserStorage(key: string, value: string | null) {
    if (typeof window === 'undefined') return;
    try {
        if (value == null) {
            localStorage.removeItem(key);
            sessionStorage.removeItem(key);
        } else {
            localStorage.setItem(key, value);
            sessionStorage.removeItem(key);
        }
    } catch {
        try {
            if (value == null) sessionStorage.removeItem(key);
            else sessionStorage.setItem(key, value);
        } catch {
            /* ignore */
        }
    }
}

function readSnapshotBusiness(): BusinessProfile | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = readBrowserStorage(SESSION_SNAPSHOT_KEY);
        if (!raw) return null;
        const j = JSON.parse(raw) as Record<string, unknown>;
        const id = typeof j.id === 'string' ? j.id : null;
        const handle = normalizeBusinessHandle(typeof j.handle === 'string' ? j.handle : '');
        if (!id || !handle) return null;
        const name = typeof j.name === 'string' && j.name.trim() ? String(j.name).trim() : handle;
        return {
            id,
            name,
            handle,
            bio: typeof j.bio === 'string' ? j.bio : null,
            avatar_url: typeof j.avatar_url === 'string' ? j.avatar_url : null,
            cover_url: typeof j.cover_url === 'string' ? j.cover_url : null,
            category: typeof j.category === 'string' ? j.category : null,
            gopocket_seller_id: typeof j.gopocket_seller_id === 'string' ? j.gopocket_seller_id : null,
            avatar_ring_color: typeof j.avatar_ring_color === 'string' ? j.avatar_ring_color : null,
            business_name_changed_at:
                typeof j.business_name_changed_at === 'string' ? j.business_name_changed_at : null,
            handle_changed_at: typeof j.handle_changed_at === 'string' ? j.handle_changed_at : null,
            is_active: true,
            created_at: typeof j.created_at === 'string' ? String(j.created_at) : new Date(0).toISOString(),
        };
    } catch {
        return null;
    }
}

function writeSnapshot(profile: BusinessProfile | null) {
    if (typeof window === 'undefined') return;
    if (!profile) {
        writeBrowserStorage(SESSION_SNAPSHOT_KEY, null);
        void supabase.auth.getSession().then(({ data }) => {
            const uid = data.session?.user?.id;
            if (uid) patchShellCacheBusiness(uid, null);
        });
        return;
    }
    writeBrowserStorage(
        SESSION_SNAPSHOT_KEY,
        JSON.stringify({
            id: profile.id,
            handle: profile.handle,
            name: profile.name,
            bio: profile.bio,
            avatar_url: profile.avatar_url,
            cover_url: profile.cover_url,
            category: profile.category,
            gopocket_seller_id: profile.gopocket_seller_id,
            avatar_ring_color: profile.avatar_ring_color ?? null,
            business_name_changed_at: profile.business_name_changed_at ?? null,
            handle_changed_at: profile.handle_changed_at ?? null,
            created_at: profile.created_at,
        })
    );
    void supabase.auth.getSession().then(({ data }) => {
        const uid = data.session?.user?.id;
        if (!uid) return;
        patchShellCacheBusiness(uid, {
            id: profile.id,
            name: profile.name,
            handle: profile.handle,
            avatar_url: profile.avatar_url,
            avatar_ring_color: profile.avatar_ring_color ?? null,
        });
    });
}

/** Contexto exportado para `useBusinessProfile` en `@/hooks/useBusinessProfile` (único patrón recomendado). */
export const BusinessProfileContext = createContext<ActiveProfileCtx>({
    activeBusinessProfile: null,
    businessProfiles: [],
    loading: false,
    switchProfile: () => {},
    refreshProfiles: async () => {},
});

export function BusinessProfileProvider({ children }: { children: ReactNode }) {
    const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
    const [active, setActive] = useState<BusinessProfile | null>(() => readSnapshotBusiness());
    const [loading, setLoading] = useState(true);

    const fetchProfiles = useCallback(async () => {
        const {
            data: { session },
        } = await supabase.auth.getSession();
        if (!session) {
            setLoading(false);
            return;
        }

        try {
            const res = await fetch('/api/business-profiles', {
                headers: { Authorization: `Bearer ${session.access_token}` },
            });
            if (!res.ok) throw new Error('fetch error');
            const json = (await res.json()) as { profiles: BusinessProfile[] };
            const list = json.profiles || [];
            setProfiles(list);

            // Sincronizar perfil activo: id guardado, o estado previo (p. ej. snapshot antes del fetch)
            setActive((prev) => {
                const savedId = readBrowserStorage(SESSION_KEY);
                if (savedId) {
                    const found = list.find((p) => p.id === savedId);
                    if (found) {
                        writeSnapshot(found);
                        return found;
                    }
                    writeBrowserStorage(SESSION_KEY, null);
                    writeSnapshot(null);
                    return null;
                }
                if (prev?.id) {
                    const found = list.find((p) => p.id === prev.id);
                    if (found) {
                        writeSnapshot(found);
                        return found;
                    }
                    writeSnapshot(null);
                    return null;
                }
                return prev;
            });
        } catch {
            setProfiles([]);
        }
        setLoading(false);
    }, []);

    useEffect(() => {
        void fetchProfiles();
    }, [fetchProfiles]);

    /** Otras pestañas del mismo origen: `localStorage` dispara `storage` aquí. */
    useEffect(() => {
        const onStorage = (e: StorageEvent) => {
            if (e.storageArea !== localStorage) return;
            if (e.key !== SESSION_KEY && e.key !== SESSION_SNAPSHOT_KEY) return;
            const savedId = readBrowserStorage(SESSION_KEY);
            if (!savedId) {
                setActive(null);
                void fetchProfiles();
                return;
            }
            const snap = readSnapshotBusiness();
            if (snap?.id === savedId) setActive(snap);
            void fetchProfiles();
        };
        window.addEventListener('storage', onStorage);
        return () => window.removeEventListener('storage', onStorage);
    }, [fetchProfiles]);

    const switchProfile = useCallback((profile: BusinessProfile | null) => {
        clearActingCreatorChannel();
        setActive(profile);
        writeSnapshot(profile);
        writeBrowserStorage(SESSION_KEY, profile ? profile.id : null);
        window.dispatchEvent(new CustomEvent('gp-profile-switch', { detail: profile }));
    }, []);

    return (
        <BusinessProfileContext.Provider
            value={{
                activeBusinessProfile: active,
                businessProfiles: profiles,
                loading,
                switchProfile,
                refreshProfiles: fetchProfiles,
            }}
        >
            {children}
        </BusinessProfileContext.Provider>
    );
}
