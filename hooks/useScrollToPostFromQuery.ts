'use client';

import { useEffect, useRef } from 'react';
import { useParams, useSearchParams } from 'next/navigation';

const POST_UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Si la URL lleva `?post=<uuid>`, hace scroll a la tarjeta `#gp-post-<uuid>` cuando exista en el DOM.
 */
export function useScrollToPostFromQuery(enabled = true) {
    const searchParams = useSearchParams();
    const params = useParams() as { postId?: string };
    const lastScrolledRef = useRef<string | null>(null);

    useEffect(() => {
        if (!enabled) return;
        const fromQuery = searchParams.get('post')?.trim() || '';
        const fromPath = typeof params?.postId === 'string' ? params.postId.trim() : '';
        const raw =
            POST_UUID_RE.test(fromQuery) ? fromQuery : POST_UUID_RE.test(fromPath) ? fromPath : '';
        if (!raw) return;

        const commentQ = searchParams.get('comment')?.trim() || '';
        const hasCommentHighlight = Boolean(commentQ && POST_UUID_RE.test(commentQ));

        const key = commentQ ? `${raw}|${commentQ}` : raw;
        let cancelled = false;
        let attempts = 0;
        const maxAttempts = 90;

        const interval = window.setInterval(() => {
            if (cancelled) return;
            attempts++;
            const el = document.getElementById(`gp-post-${raw}`);
            if (el) {
                window.clearInterval(interval);
                if (lastScrolledRef.current === key) return;
                lastScrolledRef.current = key;
                el.scrollIntoView({
                    behavior: 'smooth',
                    block: hasCommentHighlight ? 'start' : 'center',
                });
                if (!hasCommentHighlight) {
                    el.classList.add('ring-2', 'ring-pink-400', 'ring-offset-2', 'rounded-2xl');
                    window.setTimeout(() => {
                        el.classList.remove('ring-2', 'ring-pink-400', 'ring-offset-2', 'rounded-2xl');
                    }, 2600);
                }
                return;
            }
            if (attempts >= maxAttempts) {
                window.clearInterval(interval);
            }
        }, 100);

        return () => {
            cancelled = true;
            window.clearInterval(interval);
        };
    }, [searchParams, params?.postId, enabled]);
}
