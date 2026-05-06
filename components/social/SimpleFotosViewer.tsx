'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Loader2, Share2, Trash2, X } from 'lucide-react';
import { FeedAutoplayVideo } from '@/components/social/FeedAutoplayVideo';
import { isPostVideoUrl } from '@/lib/social/postAttachmentMedia';
import { downloadMediaUrl, filenameFromUrl } from '@/lib/social/downloadUserMedia';

type Props = {
    /** URLs tal como vienen del post (pueden haber entradas vacías). */
    images: string[];
    /** Índice en el array `images` de la foto que se abrió. */
    initialIndex: number;
    postId: string;
    onClose: () => void;
    /** Enlace absoluto al post en GoPocket Live (p. ej. `https://live.gopocket.com.mx/perfil/…/p/…`). */
    sharePostUrl?: string | null;
    /** Si se muestra eliminar (solo autor). */
    showDelete?: boolean;
    /** Índice original en `images` de la foto mostrada. */
    onDeleteCurrent?: (sourceIndex: number) => void | Promise<void>;
    deleteBusy?: boolean;
};

/** Lista ordenada solo de entradas con URL válida, con su índice original en `images`. */
function buildImageEntries(images: string[]): { url: string; sourceIndex: number }[] {
    const out: { url: string; sourceIndex: number }[] = [];
    (images || []).forEach((raw, sourceIndex) => {
        const u = typeof raw === 'string' ? raw.trim() : '';
        if (u) out.push({ url: u, sourceIndex });
    });
    return out;
}

export function SimpleFotosViewer({
    images,
    initialIndex,
    postId,
    onClose,
    sharePostUrl = null,
    showDelete = false,
    onDeleteCurrent,
    deleteBusy = false,
}: Props) {
    const entries = useMemo(() => buildImageEntries(images), [images]);

    const initialPos = useMemo(() => {
        const j = entries.findIndex((e) => e.sourceIndex === initialIndex);
        return j >= 0 ? j : 0;
    }, [entries, initialIndex]);

    const [pos, setPos] = useState(initialPos);
    useEffect(() => {
        setPos(initialPos);
    }, [initialPos]);

    const current = entries[pos];
    const url = current?.url;
    const canPrev = pos > 0;
    const canNext = pos < entries.length - 1;

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'ArrowLeft' && canPrev) {
                e.preventDefault();
                setPos((p) => p - 1);
            }
            if (e.key === 'ArrowRight' && canNext) {
                e.preventDefault();
                setPos((p) => p + 1);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose, canPrev, canNext]);

    const handleDownload = async () => {
        if (!url) return;
        const base = `foto-${postId}-${current.sourceIndex + 1}`;
        await downloadMediaUrl(url, filenameFromUrl(url, base));
    };

    const handleSharePost = async () => {
        const u = sharePostUrl?.trim();
        if (!u) return;
        if (typeof navigator !== 'undefined' && navigator.share) {
            try {
                await navigator.share({
                    title: 'GoPocket Live',
                    text: 'Mira esta publicación en GoPocket Live',
                    url: u,
                });
            } catch {
                /* cancelado */
            }
        } else {
            try {
                await navigator.clipboard.writeText(u);
                alert('Enlace copiado al portapapeles');
            } catch {
                alert(u);
            }
        }
    };

    return (
        <div className="flex h-[100dvh] w-full flex-col bg-black" onClick={(e) => e.stopPropagation()}>
            <header className="grid shrink-0 grid-cols-[auto_1fr_auto] items-center gap-2 px-2 py-2 text-white sm:px-3">
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded-full p-2 hover:bg-white/10"
                    aria-label="Cerrar"
                >
                    <X className="h-7 w-7" />
                </button>
                {entries.length > 1 ? (
                    <span className="text-center text-sm tabular-nums text-white/85">
                        {pos + 1} / {entries.length}
                    </span>
                ) : (
                    <span aria-hidden className="min-w-0" />
                )}
                <div className="flex items-center justify-end gap-0.5 sm:gap-1">
                    {sharePostUrl?.trim() ? (
                        <button
                            type="button"
                            onClick={() => void handleSharePost()}
                            className="rounded-full p-2 text-white hover:bg-white/10"
                            aria-label="Compartir enlace al post"
                            title="Compartir en GoPocket Live"
                        >
                            <Share2 className="h-7 w-7" />
                        </button>
                    ) : null}
                    {showDelete && onDeleteCurrent && current ? (
                        <button
                            type="button"
                            disabled={deleteBusy}
                            onClick={() => void onDeleteCurrent(current.sourceIndex)}
                            className="rounded-full p-2 text-rose-300 hover:bg-white/10 disabled:opacity-50"
                            aria-label="Eliminar foto"
                            title="Eliminar"
                        >
                            {deleteBusy ? (
                                <Loader2 className="h-6 w-6 animate-spin sm:h-7 sm:w-7" />
                            ) : (
                                <Trash2 className="h-6 w-6 sm:h-7 sm:w-7" />
                            )}
                        </button>
                    ) : null}
                    <button
                        type="button"
                        onClick={() => void handleDownload()}
                        className="rounded-full p-2 hover:bg-white/10"
                        aria-label="Descargar"
                        title="Descargar"
                    >
                        <Download className="h-7 w-7" />
                    </button>
                </div>
            </header>

            <div className="relative flex min-h-0 flex-1 items-center justify-center px-1 pb-4">
                {url ? (
                    isPostVideoUrl(url) ? (
                        <FeedAutoplayVideo
                            url={url}
                            alt=""
                            frameClassName="relative flex max-h-[85vh] max-w-full w-full min-h-[100px] items-center justify-center"
                            className="max-h-[85vh] max-w-full object-contain"
                        />
                    ) : (
                        <img
                            src={url}
                            alt=""
                            className="max-h-full max-w-full object-contain"
                            draggable={false}
                        />
                    )
                ) : (
                    <p className="text-white/60">No hay imagen.</p>
                )}

                {entries.length > 1 && canPrev ? (
                    <button
                        type="button"
                        className="absolute left-1 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/55 p-1.5 text-white hover:bg-black/70 sm:left-3 sm:p-2"
                        onClick={() => setPos((p) => p - 1)}
                        aria-label="Anterior"
                    >
                        <ChevronLeft className="h-8 w-8 sm:h-10 sm:w-10" />
                    </button>
                ) : null}
                {entries.length > 1 && canNext ? (
                    <button
                        type="button"
                        className="absolute right-1 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/55 p-1.5 text-white hover:bg-black/70 sm:right-3 sm:p-2"
                        onClick={() => setPos((p) => p + 1)}
                        aria-label="Siguiente"
                    >
                        <ChevronRight className="h-8 w-8 sm:h-10 sm:w-10" />
                    </button>
                ) : null}
            </div>
        </div>
    );
}
