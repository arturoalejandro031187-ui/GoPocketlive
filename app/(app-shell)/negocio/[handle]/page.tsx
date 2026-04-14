'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Building2 } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { BusinessPublicProfileClient, type BusinessPublicProfileRow } from '@/components/business/BusinessPublicProfileClient';

export default function BusinessProfilePage() {
    const { handle } = useParams();
    const router = useRouter();

    const [profile, setProfile] = useState<BusinessPublicProfileRow | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const fetchProfile = async () => {
            setLoading(true);
            try {
                const headers: HeadersInit = { cache: 'no-store' };
                const { data: sessionData } = await supabase.auth.getSession();
                if (sessionData.session?.access_token) {
                    (headers as Record<string, string>).Authorization = `Bearer ${sessionData.session.access_token}`;
                }
                const res = await fetch(`/api/business-profiles/${handle}`, { headers });
                const json = await res.json();
                if (!res.ok) throw new Error(json.error || 'No se encontró el perfil');
                setProfile(json.profile as BusinessPublicProfileRow);
            } catch (e: unknown) {
                setError(e instanceof Error ? e.message : 'Error');
            } finally {
                setLoading(false);
            }
        };
        if (handle) void fetchProfile();
    }, [handle]);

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
                <p className="text-gray-500 mt-2">El perfil de empresa @{handle} no existe o fue desactivado.</p>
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
