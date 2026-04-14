'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useBusinessProfile } from '@/hooks/useBusinessProfile';

function normHandle(h: string) {
    return String(h || '')
        .replace(/^@+/, '')
        .trim()
        .toLowerCase();
}

/**
 * Con perfil de empresa activo: evita mezclar con el muro personal del dashboard u otra empresa.
 * El muro global (`/`) y el feed en `/dashboard` no se redirigen para poder usarlos como página.
 */
export function BusinessActingModeRedirect() {
    const pathname = usePathname() || '';
    const router = useRouter();
    const { activeBusinessProfile } = useBusinessProfile();
    const lastRef = useRef<string>('');

    useEffect(() => {
        if (!activeBusinessProfile) {
            lastRef.current = '';
            return;
        }
        const ah = normHandle(activeBusinessProfile.handle);
        if (!ah) return;
        const home = `/negocio/${encodeURIComponent(ah)}`;

        if (pathname.startsWith('/login') || pathname.startsWith('/register') || pathname.startsWith('/auth/')) {
            return;
        }

        const p = pathname.replace(/\/+$/, '') || '/';

        let target: string | null = null;

        /** `/` y `/dashboard` permiten el muro global y el feed social también en modo empresa. */
        if (
            pathname.startsWith('/dashboard/perfil')
            || pathname.startsWith('/dashboard/publicaciones')
            || pathname.startsWith('/dashboard/reputacion')
        ) {
            target = home;
        } else {
            const m = pathname.match(/^\/negocio\/([^/]+)/i);
            if (m) {
                const seg = normHandle(m[1]);
                if (seg !== 'crear' && seg !== 'notificaciones' && seg !== ah) {
                    target = home;
                }
            }
        }

        if (!target) return;
        if (p === target.replace(/\/+$/, '') || pathname === target) {
            lastRef.current = '';
            return;
        }
        if (lastRef.current === `${target}|${pathname}`) return;
        lastRef.current = `${target}|${pathname}`;
        router.replace(target);
    }, [pathname, router, activeBusinessProfile]);

    return null;
}
