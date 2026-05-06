const DEFAULT_PUBLIC = 'https://live.gopocket.com.mx';

function parseOrigin(raw: string): string | null {
    const t = raw.trim();
    if (!t) return null;
    try {
        const u = new URL(t.startsWith('http') ? t : `https://${t}`);
        return u.origin;
    } catch {
        return null;
    }
}

/** Orígenes del sitio live (ventana actual + env + fallback) para enlazar en SPA. */
export function liveSiteOriginCandidates(): string[] {
    const out: string[] = [];
    if (typeof window !== 'undefined') {
        out.push(window.location.origin);
    }
    const fromEnv = parseOrigin(process.env.NEXT_PUBLIC_SITE_URL || '');
    if (fromEnv) out.push(fromEnv);
    const fallback = parseOrigin(DEFAULT_PUBLIC);
    if (fallback) out.push(fallback);
    return [...new Set(out)];
}

/**
 * Si `absoluteUrl` apunta al mismo sitio que la web móvil, devuelve ruta interna (`/perfil/...`).
 * Así `next/link` mantiene la sesión SPA sin `target=_blank` ni salto al esquema nativo.
 */
export function toInternalNavigationPath(absoluteUrl: string): string | null {
    try {
        const u = new URL(absoluteUrl);
        for (const o of liveSiteOriginCandidates()) {
            if (u.origin === o) {
                const p = `${u.pathname}${u.search}${u.hash}`;
                return p || '/';
            }
        }
    } catch {
        /* ignore */
    }
    return null;
}
