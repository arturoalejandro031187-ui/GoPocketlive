'use client';

import Link from 'next/link';
import { useBusinessProfile } from '@/hooks/useBusinessProfile';
import { Building2, User } from 'lucide-react';

export function BusinessActingModeBanner() {
    const { activeBusinessProfile, switchProfile } = useBusinessProfile();
    if (!activeBusinessProfile) return null;

    const h = String(activeBusinessProfile.handle || '')
        .replace(/^@+/, '')
        .trim();
    const home = h ? `/negocio/${encodeURIComponent(h)}` : '/';

    return (
        <div className="shrink-0 z-[35] border-b border-pink-800/30 bg-gradient-to-r from-pink-700 to-rose-700 text-white px-3 py-2.5 md:py-2">
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm">
                <div className="flex items-center gap-2 min-w-0">
                    <Building2 className="w-4 h-4 shrink-0 opacity-90" aria-hidden />
                    <span className="font-semibold truncate">
                        Actuando como <span className="font-black">{activeBusinessProfile.name}</span>
                    </span>
                    <Link href={home} className="hidden sm:inline text-xs underline opacity-90 hover:opacity-100 shrink-0">
                        Ir al muro del negocio
                    </Link>
                </div>
                <button
                    type="button"
                    onClick={() => switchProfile(null)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 px-3 py-1.5 text-xs font-bold transition-colors w-full sm:w-auto"
                >
                    <User className="w-3.5 h-3.5" />
                    Volver a perfil personal
                </button>
            </div>
        </div>
    );
}
