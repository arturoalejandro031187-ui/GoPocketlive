import { recordUserVideoPlay, recordUserVideoView } from '@/lib/storage/videoStatsClient';

/**
 * Registra vista (1 s visible ≥ ~32 %) y reproducción (primer `play` por sesión vía `recordUserVideoPlay`)
 * para un archivo del almacén.
 */
export function attachUserVideoStatsToMediaElement(
    el: HTMLMediaElement,
    opts: { fileId: string },
    onUpdate?: (c: { view_count: number; play_count: number }) => void,
): () => void {
    const { fileId } = opts;

    const onPlay = () => {
        void recordUserVideoPlay({ fileId }).then((p) => {
            if (p) onUpdate?.(p);
        });
    };
    el.addEventListener('play', onPlay);

    let viewTimer: ReturnType<typeof setTimeout> | null = null;
    let viewSent = false;

    const obs = new IntersectionObserver(
        (entries) => {
            const entry = entries[0];
            if (!entry?.isIntersecting || entry.intersectionRatio < 0.32) {
                if (viewTimer) {
                    clearTimeout(viewTimer);
                    viewTimer = null;
                }
                return;
            }
            if (viewTimer) clearTimeout(viewTimer);
            viewTimer = setTimeout(() => {
                if (viewSent) return;
                viewSent = true;
                void recordUserVideoView({ fileId }).then((p) => {
                    if (p) onUpdate?.(p);
                });
            }, 1000);
        },
        { threshold: [0, 0.25, 0.5, 1], rootMargin: '0px 0px -10% 0px' },
    );
    obs.observe(el);

    return () => {
        el.removeEventListener('play', onPlay);
        obs.disconnect();
        if (viewTimer) clearTimeout(viewTimer);
    };
}
