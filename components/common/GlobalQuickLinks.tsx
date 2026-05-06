'use client';

import Link from 'next/link';

export function GlobalQuickLinks({ className = '' }: { className?: string }) {
    return (
        <div className={`bg-white rounded-2xl shadow-sm border border-gray-100 p-3 ${className}`}>
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400 px-2 pb-2">
                Accesos Rápidos
            </p>
            {[
                { label: 'Perfil', href: '/dashboard/perfil' },
                { label: 'Crear Comunidad', href: '/dashboard/comunidades/crear' },
                { label: 'Mensajes', href: '/mensajes' },
                { label: 'Muro Global', href: '/' },
                { label: 'Feed Social', href: '/dashboard' },
                { label: 'Publicidad', href: '/dashboard/publicidad' },
            ].map((lnk) => (
                <Link
                    key={lnk.href + lnk.label}
                    href={lnk.href}
                    className="flex items-center gap-2 px-2 py-2 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors"
                >
                    <span className="w-1.5 h-1.5 rounded-full flex-shrink-0 bg-[var(--admin-p)]" />
                    {lnk.label}
                </Link>
            ))}
        </div>
    );
}
