'use client';

import { useEffect } from 'react';
import {
    ADMIN_THEME_STORAGE_KEY,
    applyAdminThemeToDocument,
    normalizeHexOrDefault,
    readStoredAdminPrimary,
    writeStoredAdminPrimary,
} from '@/lib/admin/adminThemePalette';

const EVENT = 'gopocket-admin-theme-change';

/**
 * Sincroniza variables CSS de acento del admin desde `localStorage` y escucha cambios desde la página Apariencia.
 * Montado una vez en AppShell; no altera anillos de avatar (solo variables `--admin-*`).
 */
export function AdminThemeBridge() {
    useEffect(() => {
        const localHex = readStoredAdminPrimary();
        applyAdminThemeToDocument(localHex);

        const syncFromGlobal = async () => {
            try {
                const res = await fetch('/api/theme/admin', { cache: 'no-store' });
                const data = await res.json().catch(() => ({}));
                const serverHex = normalizeHexOrDefault(data?.hex);
                applyAdminThemeToDocument(serverHex);
                writeStoredAdminPrimary(serverHex);
            } catch {
                // Mantener fallback local si falla la red.
            }
        };
        void syncFromGlobal();

        const onStorage = (e: StorageEvent) => {
            if (e.key === ADMIN_THEME_STORAGE_KEY) applyAdminThemeToDocument(readStoredAdminPrimary());
        };
        const onCustom = () => void syncFromGlobal();

        window.addEventListener('storage', onStorage);
        window.addEventListener(EVENT, onCustom as EventListener);
        return () => {
            window.removeEventListener('storage', onStorage);
            window.removeEventListener(EVENT, onCustom as EventListener);
        };
    }, []);

    return null;
}

export function notifyAdminThemeChanged(): void {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new Event('gopocket-admin-theme-change'));
}
