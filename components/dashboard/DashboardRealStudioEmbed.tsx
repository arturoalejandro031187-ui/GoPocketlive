'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Copy, Check, Link2 } from 'lucide-react';

/** Debe coincidir con `app/live/preview/page.tsx` (iframe → padre). */
const STUDIO_SESSION_MSG = 'gopocket-studio-session';

function readLiveSessionFromLocation(): string | null {
    if (typeof window === 'undefined') return null;
    const v = new URLSearchParams(window.location.search).get('live_session')?.trim();
    return v && v.length > 0 ? v : null;
}

function normalizePreviewEventType(raw: string): string {
    return raw.trim().replace(/-/g, '_').toLowerCase();
}

type Props = {
    /** Mismo valor que en DB / `event_type` de la sesión (acepta guiones, ej. venta-live). */
    eventType: string;
    title: string;
    className?: string;
};

/**
 * Incrusta el estudio web real (`/live/preview`) dentro del panel del dashboard.
 * El iframe avisa el UUID vía postMessage; aquí se refleja en la URL (?live_session=…),
 * enlace «Pantalla completa» y acciones de copiar (UUID y URL pública /live/[id]).
 */
export function DashboardRealStudioEmbed({ eventType, title, className = '' }: Props) {
    const et = normalizePreviewEventType(eventType);
    const [urlBootstrapSid, setUrlBootstrapSid] = useState<string | null>(null);
    const [childSessionId, setChildSessionId] = useState<string | null>(null);

    const effectiveSessionId = childSessionId || urlBootstrapSid;

    useEffect(() => {
        const fromUrl = readLiveSessionFromLocation();
        if (fromUrl) setUrlBootstrapSid(fromUrl);
    }, []);

    useEffect(() => {
        const onMessage = (ev: MessageEvent) => {
            if (ev.origin !== window.location.origin) return;
            const d = ev.data;
            if (d?.type === STUDIO_SESSION_MSG && typeof d.sessionId === 'string' && d.sessionId.length > 0) {
                setChildSessionId(d.sessionId);
            }
        };
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, []);

    /** Que la barra del navegador en /dashboard/… muestre también el UUID (marcador / compartir). */
    useEffect(() => {
        if (!childSessionId || typeof window === 'undefined') return;
        try {
            const u = new URL(window.location.href);
            if (u.searchParams.get('live_session') === childSessionId) return;
            u.searchParams.set('live_session', childSessionId);
            window.history.replaceState(null, '', `${u.pathname}${u.search}${u.hash}`);
        } catch {
            /* noop */
        }
    }, [childSessionId]);

    const iframeSrc = useMemo(() => {
        const u = new URLSearchParams({ event_type: et, embedded: 'true' });
        if (urlBootstrapSid) u.set('session_id', urlBootstrapSid);
        return `/live/preview?${u.toString()}`;
    }, [et, urlBootstrapSid]);

    const fullStudioHref = useMemo(() => {
        const u = new URLSearchParams({ event_type: et, embedded: 'false' });
        const sid = effectiveSessionId;
        if (sid) u.set('session_id', sid);
        return `/live/preview?${u.toString()}`;
    }, [et, effectiveSessionId]);

    const publicLiveUrl = useMemo(() => {
        if (!effectiveSessionId || typeof window === 'undefined') return '';
        return `${window.location.origin}/live/${effectiveSessionId}`;
    }, [effectiveSessionId]);

    const [copied, setCopied] = useState<'id' | 'url' | null>(null);
    const flashCopied = useCallback((which: 'id' | 'url') => {
        setCopied(which);
        window.setTimeout(() => setCopied(null), 2000);
    }, []);

    const copyText = async (text: string, which: 'id' | 'url') => {
        try {
            await navigator.clipboard.writeText(text);
            flashCopied(which);
        } catch {
            /* noop */
        }
    };

    return (
        <div className={`flex flex-1 flex-col min-h-0 min-w-0 bg-white ${className}`}>
            <div className="flex flex-shrink-0 flex-col gap-1 border-b border-gray-200 bg-gray-50/90 px-2 py-1.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    {effectiveSessionId ? (
                        <>
                            <span className="shrink-0 text-[9px] font-bold uppercase tracking-wide text-gray-400">
                                Sesión
                            </span>
                            <code
                                className="min-w-0 max-w-full truncate rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-gray-800 ring-1 ring-gray-200 sm:max-w-[min(360px,42vw)]"
                                title={effectiveSessionId}
                            >
                                {effectiveSessionId}
                            </code>
                            <button
                                type="button"
                                onClick={() => void copyText(effectiveSessionId, 'id')}
                                className="inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-gray-600 hover:bg-gray-200/80"
                                title="Copiar UUID"
                            >
                                {copied === 'id' ? (
                                    <Check className="h-3.5 w-3.5 text-green-600" aria-hidden />
                                ) : (
                                    <Copy className="h-3.5 w-3.5 opacity-70" aria-hidden />
                                )}
                                ID
                            </button>
                            {publicLiveUrl ? (
                                <button
                                    type="button"
                                    onClick={() => void copyText(publicLiveUrl, 'url')}
                                    className="inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-pink-700 hover:bg-pink-50"
                                    title="Copiar enlace público del live"
                                >
                                    {copied === 'url' ? (
                                        <Check className="h-3.5 w-3.5 text-green-600" aria-hidden />
                                    ) : (
                                        <Link2 className="h-3.5 w-3.5 opacity-80" aria-hidden />
                                    )}
                                    Enlace /live
                                </button>
                            ) : null}
                        </>
                    ) : (
                        <span className="text-[10px] text-gray-400">
                            Al iniciar u OBS, aquí aparece el UUID y el enlace público.
                        </span>
                    )}
                </div>
                <div className="flex shrink-0 justify-end">
                    <a
                        href={fullStudioHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-200/80"
                        title={
                            effectiveSessionId
                                ? 'Estudio en pestaña nueva (URL incluye session_id)'
                                : 'Estudio en pestaña nueva'
                        }
                    >
                        Pantalla completa
                        <ExternalLink className="h-3 w-3 opacity-70" aria-hidden />
                    </a>
                </div>
            </div>
            <iframe title={title || 'Estudio GoPocket'} src={iframeSrc} className="min-h-0 flex-1 w-full border-0 bg-[#f0f2f5]" />
        </div>
    );
}
