'use client';

import Link from 'next/link';

export function GlobalQuickLinks({ className = '' }: { className?: string }) {
    return (
        <div className={`bg-white rounded-2xl shadow-sm border border-gray-100 p-3 ${className}`}>
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400 px-2 pb-2">
                Accesos Rápidos
            </p>
            {[
                { label: 'Perfil', href: '/dashboard/perfil', color: '#e91e63' },
                { label: 'Crear Comunidad', href: '/dashboard/comunidades/crear', color: '#f44336' },
                { label: 'Mensajes', href: '/mensajes', color: '#e91e63' },
                { label: 'Muro Global', href: '/', color: '#4caf50' },
                { label: 'Feed Social', href: '/dashboard', color: '#2196f3' },
                { label: 'Publicidad', href: '/dashboard/publicidad', color: '#9c27b0' },
            ].map((lnk) => (
                <Link
                    key={lnk.href + lnk.label}
                    href={lnk.href}
                    className="flex items-center gap-2 px-2 py-2 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors"
                >
                    <span
                        className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                        style={{ background: lnk.color }}
                    />
                    {lnk.label}
                </Link>
            ))}
        </div>
    );
}
