import { create } from 'zustand';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '../supabase';

export interface Profile {
  id: string;
  full_name: string | null;
  first_name: string | null;
  last_name: string | null;
  nickname: string | null;
  phone: string | null;
  avatar_url: string | null;
  avatar_ring_color: string | null;
  bio: string | null;
}

interface AuthState {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  setSession: (session: Session | null) => void;
  setProfile: (profile: Profile | null) => void;
  setLoading: (v: boolean) => void;
  loadProfile: (userId: string) => Promise<void>;
  signOut: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  user: null,
  profile: null,
  loading: true, // start as loading — we don't know auth state yet

  setSession: (session) =>
    set({ session, user: session?.user ?? null }),

  setProfile: (profile) => set({ profile }),

  setLoading: (loading) => set({ loading }),

  loadProfile: async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id,full_name,first_name,last_name,nickname,phone,avatar_url,avatar_ring_color,bio')
        .eq('id', userId)
        .maybeSingle();
      if (error) {
        console.warn('[AuthStore] loadProfile Supabase:', error.message);
      }
      if (data) {
        set({ profile: data as Profile });
        return;
      }

      // Fallback: perfil en Live vía API (merge Auth+Live). Evita mandar a "completa registro"
      // cuando PostgREST directo no devuelve fila pero el servidor sí conoce al usuario.
      const { data: sessWrap } = await supabase.auth.getSession();
      const token = sessWrap?.session?.access_token;
      if (!token) {
        set({ profile: null });
        return;
      }
      const base = (process.env.EXPO_PUBLIC_API_URL || 'https://live.gopocket.com.mx').replace(/\/+$/, '');
      const res = await fetch(`${base}/api/profile`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const j = (await res.json().catch(() => ({}))) as { profile?: Record<string, unknown> };
      if (res.ok && j.profile && typeof j.profile === 'object') {
        const merged = profileFromApiPayload(j.profile);
        if (merged) {
          set({ profile: merged });
          return;
        }
      }
      set({ profile: null });
    } catch (e) {
      console.warn('[AuthStore] loadProfile error:', e);
      set({ profile: null });
    }
  },

  signOut: async () => {
    try {
      await supabase.auth.signOut();
    } catch (e) {
      console.warn('[AuthStore] signOut error:', e);
    }
    set({ session: null, user: null, profile: null });
  },
}));

/** Mapea el objeto `profile` del GET/PUT `/api/profile` (merge Auth+Live) al shape del store. */
export function profileFromApiPayload(row: Record<string, unknown> | null | undefined): Profile | null {
    if (!row || typeof row.id !== 'string' || !row.id.trim()) return null;
    return {
        id: row.id,
        full_name: (row.full_name as string | null | undefined) ?? null,
        first_name: (row.first_name as string | null | undefined) ?? null,
        last_name: (row.last_name as string | null | undefined) ?? null,
        nickname: (row.nickname as string | null | undefined) ?? null,
        phone: (row.phone as string | null | undefined) ?? null,
        avatar_url: (row.avatar_url as string | null | undefined) ?? null,
        avatar_ring_color: (row.avatar_ring_color as string | null | undefined) ?? null,
        bio: (row.bio as string | null | undefined) ?? null,
    };
}

export function displayName(profile: Profile | null, user: User | null): string {
  if (profile?.nickname) return profile.nickname;
  if (profile?.full_name) return profile.full_name;
  if (profile?.first_name) return profile.first_name;
  return user?.email?.split('@')[0] ?? 'Usuario';
}

/**
 * Gate de onboarding: solo exige completar el formulario si en Supabase Live **no existe**
 * ninguna fila en `profiles` para el usuario. Si ya hay registro (aunque nickname/phone vayan vacíos
 * por desfase o migración), se deja entrar a la app.
 */
export function hasProfileRecord(profile: Profile | null): boolean {
  return Boolean(profile?.id && String(profile.id).trim().length > 0);
}
