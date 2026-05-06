'use client';

import { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Building2 } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { normalizeBusinessHandle } from '@/lib/business/assertBusinessHandleAvailable';
import { BusinessPublicProfileClient, type BusinessPublicProfileRow } from '@/components/business/BusinessPublicProfileClient';

export default function BusinessProfilePage() {
    const params = useParams();
    const router = useRouter();

    const handleKey = useMemo(() => {
        const raw = params?.handle;
        const seg = Array.isArray(raw) ? raw[0] : raw;
        if (!seg || typeof seg !== 'string') return '';
        try {
            return normalizeBusinessHandle(decodeURIComponent(seg));
        } catch {
            return normalizeBusinessHandle(seg);
        }
    }, [params?.handle]);

    const [profile, setProfile] = useState<BusinessPublicProfileRow | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    /** undefined = aún no se resolvió getSession inicial (evita 404 de dueño sin Bearer). */
    const [authToken, setAuthToken] = useState<string | null | undefined>(undefined);

    useEffect(() => {
        let cancelled = false;
        void supabase.auth.getSession().then(({ data }) => {
            if (!cancelled) setAuthToken(data.session?.access_token ?? null);
        });
        const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
            setAuthToken(session?.access_token ?? null);
        });
        return () => {
            cancelled = true;
            sub.subscription.unsubscribe();
        };
    }, []);

    useEffect(() => {
        if (!handleKey) {
            setLoading(false);
            setError('Ruta de negocio inválida');
            setProfile(null);
            return;
        }
        if (authToken === undefined) {
            return;
        }

        let cancelled = false;
        const fetchProfile = async () => {
            setLoading(true);
            setError(null);
            try {
                const headers: HeadersInit = { cache: 'no-store' };
                if (authToken) {
                    (headers as Record<string, string>).Authorization = `Bearer ${authToken}`;
                }
                const res = await fetch(`/api/business-profiles/${encodeURIComponent(handleKey)}`, { headers });
                const json = await res.json();
                if (!res.ok) throw new Error(json.error || 'No se encontró el perfil');
                if (!cancelled) setProfile(json.profile as BusinessPublicProfileRow);
            } catch (e: unknown) {
                if (!cancelled) setError(e instanceof Error ? e.message : 'Error');
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        void fetchProfile();
        return () => {
            cancelled = true;
        };
    }, [handleKey, authToken]);

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-[#F0F2F5]">
                <div className="animate-pulse flex flex-col items-center gap-2">
                    <div className="w-12 h-12 bg-gray-200 rounded-full" />
                    <div className="h-4 w-32 bg-gray-200 rounded" />
                </div>
            </div>
        );
    }

    if (error || !profile) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center bg-[#F0F2F5] px-4 text-center">
                <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-4">
                    <Building2 className="w-8 h-8 text-red-500" />
                </div>
                <h1 className="text-xl font-black text-gray-900">Perfil no encontrado</h1>
                <p className="text-gray-500 mt-2">
                    El perfil de empresa @{handleKey || params?.handle} no existe, fue desactivado o no está visible con tu sesión actual.
                </p>
                <button
                    type="button"
                    onClick={() => router.push('/')}
                    className="mt-6 px-6 py-2 bg-white border border-gray-200 rounded-xl font-bold text-gray-700 shadow-sm"
                >
                    Volver al inicio
                </button>
            </div>
        );
    }

    return <BusinessPublicProfileClient profile={profile} />;
}
