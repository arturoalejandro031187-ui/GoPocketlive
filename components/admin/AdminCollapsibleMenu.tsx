'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, Shield } from 'lucide-react';
import { ADMIN_PLATFORM_NAV, isAdminSectionPath } from '@/components/admin/adminNavConfig';

type AdminCollapsibleMenuProps = {
    /** Cierra drawer móvil del AppShell al navegar */
    onNavigate?: () => void;
    /** Abierto al montar (p. ej. página /dashboard/admin) */
    defaultOpen?: boolean;
    className?: string;
    buttonClassName?: string;
};

/**
 * Botón que despliega todas las rutas de administración de plataforma en un solo bloque.
 */
export function AdminCollapsibleMenu({
    onNavigate,
    defaultOpen = false,
    className = '',
    buttonClassName = '',
}: AdminCollapsibleMenuProps) {
    const pathname = usePathname();
    const [open, setOpen] = useState(defaultOpen);
    const sectionActive = isAdminSectionPath(pathname);

    useEffect(() => {
        setOpen(defaultOpen);
    }, [defaultOpen]);

    return (
        <div className={`rounded-xl border border-purple-200 bg-purple-50/60 overflow-visible ${className}`}>
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className={[
                    'w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors',
                    open ? 'rounded-t-xl' : 'rounded-xl',
                    sectionActive ? 'bg-purple-100/80' : 'hover:bg-purple-100/50',
                    buttonClassName,
                ].join(' ')}
                aria-expanded={open}
            >
                <span className="flex items-center gap-2 min-w-0">
                    <Shield className="w-4 h-4 shrink-0 text-purple-700" />
                    <span className="text-sm font-bold text-purple-900 break-words hyphens-auto">
                        Menú de administrador
                    </span>
                </span>
                <ChevronDown
                    className={`w-4 h-4 shrink-0 text-purple-700 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                />
            </button>
            {open && (
                <ul className="border-t border-purple-100 bg-white rounded-b-xl overflow-visible">
                    {ADMIN_PLATFORM_NAV.map(({ href, label, description, Icon }) => {
                        const isActive = (() => {
                            if (!pathname) return false;
                            if (href === '/dashboard/admin') return pathname === '/dashboard/admin';
                            return pathname === href || pathname.startsWith(`${href}/`);
                        })();
                        return (
                            <li key={href}>
                                <Link
                                    href={href}
                                    onClick={() => {
                                        onNavigate?.();
                                    }}
                                    className={[
                                        'flex items-start gap-3 px-3 py-2.5 border-b border-gray-50 last:border-b-0 transition-colors',
                                        isActive ? 'bg-purple-50 text-purple-900' : 'text-gray-700 hover:bg-gray-50',
                                    ].join(' ')}
                                >
                                    <Icon
                                        className={`w-4 h-4 shrink-0 mt-0.5 ${isActive ? 'text-purple-600' : 'text-gray-400'}`}
                                    />
                                    <span className="min-w-0 flex-1 overflow-visible">
                                        <span className="block text-sm font-semibold leading-snug whitespace-normal break-words">
                                            {label}
                                        </span>
                                        <span className="block text-[11px] text-gray-500 mt-0.5 leading-snug whitespace-normal break-words">
                                            {description}
                                        </span>
                                    </span>
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}
