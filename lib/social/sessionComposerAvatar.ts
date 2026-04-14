/**
 * Una sola petición /api/profile por token (compartida entre todos los PostCard abiertos).
 */
const st: {
    token: string | null;
    promise: Promise<string | null> | null;
    result: string | null | undefined;
} = { token: null, promise: null, result: undefined };

export function getSessionComposerAvatarUrl(token: string): Promise<string | null> {
    const t = (token || '').trim();
    if (!t) return Promise.resolve(null);
    if (st.token !== t) {
        st.token = t;
        st.promise = null;
        st.result = undefined;
    }
    if (st.result !== undefined) return Promise.resolve(st.result);
    if (!st.promise) {
        st.promise = (async () => {
            try {
                const res = await fetch('/api/profile', {
                    headers: { authorization: `Bearer ${t}` },
                    cache: 'no-store',
                });
                const j = await res.json().catch(() => ({}));
                if (!res.ok) return null;
                const av = j?.profile?.avatar_url;
                return typeof av === 'string' && av.trim() ? av.trim() : null;
            } catch {
                return null;
            }
        })().then((url) => {
            st.result = url;
            return url;
        });
    }
    return st.promise;
}
