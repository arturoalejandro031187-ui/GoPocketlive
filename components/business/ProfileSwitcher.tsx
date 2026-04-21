'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type BusinessProfile } from './BusinessProfileContext';
import { useActiveProfile } from '@/hooks/useBusinessProfile';
import { ChevronDown, Plus, Store, User, Check, Building2 } from 'lucide-react';

function normBusinessPathHandle(h: string) {
    return String(h || '')
        .replace(/^@+/, '')
        .trim()
        .toLowerCase();
}

export function ProfileSwitcher({ 
    userAvatar, 
    userName,
    userId,
    compact = false
}: { 
    userAvatar?: string | null; 
    userName?: string | null;
    /** UUID del usuario: necesario para ir al muro personal `/perfil/...` al cambiar de modo empresa. */
    userId?: string | null;
    compact?: boolean;
}) {
    const router = useRouter();
    const { activeBusinessProfile, businessProfiles, switchProfile, loading } = useActiveProfile();
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    // Cerrar al click fuera
    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const current = activeBusinessProfile;
    /** En empresa: solo logo del negocio; nunca mezclar con la foto personal. */
    const currentAvatar = current ? current.avatar_url || null : userAvatar ?? null;
    const currentName   = current?.name || userName || 'Mi perfil';

    return (
        <div ref={ref} className="relative">
            <button
                onClick={() => setOpen(o => !o)}
                className={`flex items-center gap-2 px-2 py-1.5 rounded-xl transition-colors ${compact ? 'hover:bg-white/5' : 'hover:bg-gray-100 w-full'}`}
                aria-label="Cambiar perfil"
                aria-expanded={open}
            >
                {/* Avatar */}
                <div className="w-8 h-8 rounded-full overflow-hidden bg-gradient-to-br from-pink-500 to-purple-600 flex items-center justify-center flex-shrink-0 ring-2 ring-white shadow-sm relative">
                    {currentAvatar
                        ? <img src={currentAvatar} alt="" className="w-full h-full object-cover" />
                        : <span className="text-white text-xs font-bold">{(currentName[0] || '?').toUpperCase()}</span>
                    }
                    {/* Badge global (si hay cualquier notificación pendiente en algún negocio) */}
                    {!current && businessProfiles.some(p => (p.unread_notifications_count || 0) > 0) && (
                        <div className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-white ring-1 ring-red-500/20" />
                    )}
                    {current && (current.unread_notifications_count || 0) > 0 && (
                        <div className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-white ring-1 ring-red-500/20" />
                    )}
                </div>
                {/* Nombre - solo en modo normal */}
                {!compact && (
                    <>
                        <div className="flex-1 min-w-0 text-left">
                            <p className="text-xs font-bold text-gray-900 truncate">{currentName}</p>
                            {current && <p className="text-[10px] text-pink-500 font-semibold">Perfil de empresa</p>}
                        </div>
                        <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform flex-shrink-0 ${open ? 'rotate-180' : ''}`} />
                    </>
                )}
            </button>

            {open && (
                <div className="absolute left-0 top-full mt-1 w-64 bg-white rounded-2xl shadow-xl border border-gray-100 z-50 overflow-hidden">
                    {/* Perfil Personal */}
                    <div className="p-2 border-b border-gray-100">
                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-2 mb-1">Perfil personal</p>
                        <button
                            type="button"
                            onClick={() => {
                                switchProfile(null);
                                setOpen(false);
                                const uid = userId?.trim();
                                if (uid) {
                                    router.push(`/perfil/${encodeURIComponent(uid)}`);
                                }
                            }}
                            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl transition-colors ${!current ? 'bg-pink-50 text-pink-700' : 'hover:bg-gray-50 text-gray-700'}`}
                        >
                            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-pink-500 to-purple-600 flex items-center justify-center flex-shrink-0 overflow-hidden">
                                {userAvatar
                                    ? <img src={userAvatar} alt="" className="w-full h-full object-cover" />
                                    : <User className="w-4 h-4 text-white" />
                                }
                            </div>
                            <div className="flex-1 min-w-0 text-left">
                                <p className="text-xs font-semibold truncate">{userName || 'Mi perfil'}</p>
                                <p className="text-[10px] text-gray-400">Perfil personal</p>
                            </div>
                            {!current && <Check className="w-3.5 h-3.5 text-pink-500 flex-shrink-0" />}
                        </button>
                    </div>

                    {/* Perfiles de empresa */}
                    {!loading && businessProfiles.length > 0 && (
                        <div className="p-2 border-b border-gray-100">
                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-2 mb-1">Mis empresas</p>
                            {businessProfiles.map((bp: BusinessProfile) => (
                                <button
                                    type="button"
                                    key={bp.id}
                                    onClick={() => {
                                        switchProfile(bp);
                                        setOpen(false);
                                        const h = normBusinessPathHandle(bp.handle);
                                        if (h) {
                                            router.push(`/negocio/${encodeURIComponent(h)}`);
                                        }
                                    }}
                                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl transition-colors ${current?.id === bp.id ? 'bg-pink-50 text-pink-700' : 'hover:bg-gray-50 text-gray-700'}`}
                                >
                                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center flex-shrink-0 overflow-hidden">
                                        {bp.avatar_url
                                            ? <img src={bp.avatar_url} alt="" className="w-full h-full object-cover" />
                                            : <Store className="w-4 h-4 text-white" />
                                        }
                                    </div>
                                    <div className="flex-1 min-w-0 text-left">
                                        <p className="text-xs font-semibold truncate">{bp.name}</p>
                                        <p className="text-[10px] text-gray-400">@{bp.handle}</p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {(bp.unread_notifications_count || 0) > 0 && (
                                            <span className="bg-red-500 text-white text-[9px] font-black px-2 py-0.5 rounded-full min-w-[18px] text-center">
                                                {bp.unread_notifications_count}
                                            </span>
                                        )}
                                        {current?.id === bp.id && <Check className="w-3.5 h-3.5 text-pink-500 flex-shrink-0" />}
                                    </div>
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Contador + botón crear */}
                    <div className="p-2">
                        <Link
                            href="/negocio/crear"
                            onClick={() => setOpen(false)}
                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-gray-50 text-gray-700 transition-colors w-full"
                        >
                            <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
                                <Plus className="w-4 h-4 text-gray-500" />
                            </div>
                            <div className="flex-1 min-w-0 text-left">
                                <p className="text-xs font-semibold">Crear perfil de empresa</p>
                                <p className="text-[10px] text-gray-400">{businessProfiles.length}/12 perfiles</p>
                            </div>
                        </Link>
                        {businessProfiles.length > 0 && (
                            <Link
                                href="/dashboard/negocios"
                                onClick={() => setOpen(false)}
                                className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-gray-50 text-gray-600 transition-colors w-full mt-0.5"
                            >
                                <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
                                    <Building2 className="w-4 h-4 text-gray-500" />
                                </div>
                                <p className="text-xs font-semibold">Gestionar mis empresas</p>
                            </Link>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
