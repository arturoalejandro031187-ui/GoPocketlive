/**
 * Detecta enlaces de Facebook que el plugin oficial de video puede intentar incrustar.
 * Incluye /share/v/…, Reels, /videos/, /watch y enlaces cortos fb.watch.
 *
 * Nota: el dueño del video debe permitir incrustación; si no, Facebook muestra vacío o error.
 * @see https://developers.facebook.com/docs/plugins/embedded-video-player
 */
export function isFacebookVideoEmbedUrl(raw: string): boolean {
    const s = String(raw ?? '').trim();
    if (!s.startsWith('http')) return false;
    try {
        const u = new URL(s);
        const host = u.hostname.replace(/^www\./i, '').toLowerCase();
        if (host === 'fb.watch') return true;
        if (
            host !== 'facebook.com' &&
            host !== 'm.facebook.com' &&
            host !== 'web.facebook.com' &&
            host !== 'business.facebook.com'
        ) {
            return false;
        }
        const p = u.pathname;
        if (/\/share\/v\//i.test(p)) return true;
        if (/\/reel\//i.test(p)) return true;
        if (/\/videos\/\d+/i.test(p)) return true;
        if (/\/watch\/?/i.test(p)) return true;
        if (u.searchParams.has('v')) return true;
        return false;
    } catch {
        return false;
    }
}

export type FacebookVideoEmbedOptions = {
    /** `m.facebook.com` a veces responde mejor en móvil para el plugin. */
    useMobilePluginHost?: boolean;
    /** Si no se pasa, se usa `NEXT_PUBLIC_FACEBOOK_APP_ID` cuando exista (mejor integración del plugin). */
    appId?: string;
};

function resolvedFacebookAppId(explicit?: string): string | undefined {
    const a = explicit?.trim();
    if (a) return a;
    if (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_FACEBOOK_APP_ID) {
        const e = process.env.NEXT_PUBLIC_FACEBOOK_APP_ID.trim();
        if (e) return e;
    }
    return undefined;
}

/**
 * URL del iframe del reproductor embebido de Meta.
 * `height` + ratio coherente evitan bandas negras; `autoplay` depende del navegador y de Meta (móvil puede exigir un toque).
 */
export function facebookVideoEmbedSrc(pageUrl: string, opts?: FacebookVideoEmbedOptions): string {
    const origin = opts?.useMobilePluginHost ? 'https://m.facebook.com' : 'https://www.facebook.com';
    const q = new URLSearchParams({
        href: pageUrl.trim(),
        show_text: 'false',
        width: '560',
        height: '315',
        t: '0',
        /** `1` encaja con el plugin de Meta en más navegadores que la cadena `true`. */
        autoplay: '1',
    });
    const appId = resolvedFacebookAppId(opts?.appId);
    if (appId) {
        q.set('app_id', appId);
    }
    return `${origin}/plugins/video.php?${q.toString()}`;
}
