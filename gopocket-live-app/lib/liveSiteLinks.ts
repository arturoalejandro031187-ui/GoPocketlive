import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';
import { router } from 'expo-router';

const DEFAULT_SITE = 'https://live.gopocket.com.mx';

export function getLiveSiteOrigin(): string {
    const raw = (process.env.EXPO_PUBLIC_API_URL || DEFAULT_SITE).trim();
    try {
        const u = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
        return u.origin;
    } catch {
        return new URL(DEFAULT_SITE).origin;
    }
}

function normalizeHost(host: string): string {
    return host.replace(/^www\./i, '').toLowerCase();
}

export function isLiveSiteHost(host: string): boolean {
    try {
        const liveHost = normalizeHost(new URL(getLiveSiteOrigin()).hostname);
        return normalizeHost(host) === liveHost;
    } catch {
        return false;
    }
}

/** Convierte `gopocket-live://…` o rutas del scheme en URL absoluta del sitio live. */
export function normalizeIncomingLink(url: string): string {
    const t = url.trim();
    if (!t) return t;
    if (t.startsWith('gopocket-live:')) {
        const rest = t.replace(/^gopocket-live:\/\/?/i, '');
        const path = rest.startsWith('/') ? rest : `/${rest}`;
        return `${getLiveSiteOrigin()}${path}`;
    }
    return t;
}

export type LiveLinkAction =
    | { kind: 'push'; path: string }
    | { kind: 'inAppBrowser'; url: string }
    | { kind: 'external'; url: string };

export function classifyLiveOrExternalUrl(input: string): LiveLinkAction {
    let url: URL;
    try {
        url = new URL(input);
    } catch {
        return { kind: 'external', url: input };
    }

    if (!isLiveSiteHost(url.hostname)) {
        return { kind: 'external', url: input };
    }

    const fullUrl = input;
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    const segs = pathname.split('/').filter(Boolean);

    if (pathname === '/' || segs.length === 0) {
        return { kind: 'push', path: '/(tabs)' };
    }

    if (segs[0] === 'perfil' && segs.length >= 4 && segs[2] === 'p') {
        const postId = decodeURIComponent(segs[3]);
        return { kind: 'push', path: `/post/${postId}${url.search}` };
    }
    if (segs[0] === 'perfil' && segs.length === 2) {
        return { kind: 'push', path: `/perfil/${decodeURIComponent(segs[1])}${url.search}` };
    }
    if (segs[0] === 'evento' && segs.length === 2) {
        return { kind: 'push', path: `/evento/${decodeURIComponent(segs[1])}${url.search}` };
    }
    if (segs[0] === 'comunidad' && segs.length === 2) {
        return { kind: 'push', path: `/comunidad/${decodeURIComponent(segs[1])}${url.search}` };
    }
    if (segs[0] === 'post' && segs.length === 2) {
        return { kind: 'push', path: `/post/${decodeURIComponent(segs[1])}${url.search}` };
    }

    const miCuenta = new Set(['monedero', 'notificaciones', 'carrito', 'ventas', 'pagos', 'recompensas']);
    if (segs[0] === 'mi-cuenta' && segs.length === 2 && miCuenta.has(segs[1])) {
        return { kind: 'push', path: `/mi-cuenta/${segs[1]}${url.search}` };
    }

    if (segs[0] === 'dashboard' && segs[1] === 'recompensas') {
        return { kind: 'push', path: `/mi-cuenta/recompensas${url.search}` };
    }

    if (segs[0] === 'login') return { kind: 'push', path: '/(auth)/login' };
    if (segs[0] === 'register') return { kind: 'push', path: '/(auth)/register' };
    if (segs[0] === 'complete-profile') {
        return { kind: 'push', path: '/(auth)/complete-profile' };
    }

    return { kind: 'inAppBrowser', url: fullUrl };
}

export function navigateFromResolvedLink(input: string): void {
    const action = classifyLiveOrExternalUrl(normalizeIncomingLink(input));
    if (action.kind === 'push') {
        router.push(action.path as any);
    } else if (action.kind === 'inAppBrowser') {
        void WebBrowser.openBrowserAsync(action.url);
    } else {
        void Linking.openURL(action.url);
    }
}

/** Para botones / enlaces dentro de la app (misma lógica que deep links). */
export async function openUserPressedUrl(input: string): Promise<void> {
    const action = classifyLiveOrExternalUrl(normalizeIncomingLink(input));
    if (action.kind === 'push') {
        router.push(action.path as any);
    } else if (action.kind === 'inAppBrowser') {
        await WebBrowser.openBrowserAsync(action.url);
    } else {
        await Linking.openURL(action.url);
    }
}
