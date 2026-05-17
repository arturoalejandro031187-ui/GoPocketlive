'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Highlighter, Trash2, X, FileText, Loader2, Upload } from 'lucide-react';
import { supabase, supabaseLiveBrowser } from '@/lib/supabase/client';
import { parseNonJsonUploadError } from '@/lib/http/uploadErrors';
import { useRoomContext } from '@livekit/components-react';
import { RoomEvent } from 'livekit-client';
/** Estilos oficiales de la capa de texto (spans posicionados, cursor, selección). Sin esto el resaltado no puede funcionar. */
import 'pdfjs-dist/web/pdf_viewer.css';

// ─── Types ──────────────────────────────────────────────────────────────────
type HLColor = 'yellow' | 'green' | 'blue' | 'pink';
/** Rect in normalized 0-1 coordinates for cross-device scaling */
interface NormRect { x: number; y: number; w: number; h: number }
interface Highlight {
    id: string;
    page: number;
    rects: NormRect[];
    color: HLColor;
    text: string;
}

interface PDFReaderPanelProps {
    sessionId: string;
    isHost: boolean;
    onClose?: () => void;
    /** External sync (HostStateBroadcaster / props) */
    externalPdfUrl?: string | null;
    externalPdfName?: string | null;
    externalPdfPage?: number;
    onPdfLoad?: (url: string, name: string) => void;
    onPageChange?: (page: number) => void;
}

const HL_COLORS: Record<HLColor, string> = {
    yellow: 'rgba(255, 220, 0, 0.40)',
    green:  'rgba(34, 197, 94, 0.40)',
    blue:   'rgba(59, 130, 246, 0.40)',
    pink:   'rgba(236, 72, 153, 0.40)',
};
const HL_BORDER: Record<HLColor, string> = {
    yellow: '#facc15',
    green:  '#22c55e',
    blue:   '#3b82f6',
    pink:   '#ec4899',
};

function normalizePdfUrl(u: string | null | undefined): string {
    if (!u) return '';
    const t = u.trim();
    if (!t) return '';
    if (t.startsWith('http://') || t.startsWith('https://')) return t;
    if (typeof window !== 'undefined' && t.startsWith('/')) return `${window.location.origin}${t}`;
    return t;
}

// ─── Component ─────────────────────────────────────────────────────────────
export function PDFReaderPanel({
    sessionId, isHost, onClose,
    externalPdfUrl, externalPdfName, externalPdfPage,
    onPdfLoad, onPageChange
}: PDFReaderPanelProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef    = useRef<HTMLCanvasElement>(null);
    const textLayerRef = useRef<HTMLDivElement>(null);
    const hlLayerRef   = useRef<HTMLDivElement>(null);
    const channelRef   = useRef<ReturnType<typeof supabaseLiveBrowser.channel> | null>(null);
    const persistDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    let lkRoom: import('livekit-client').Room | null = null;
    try {
        lkRoom = useRoomContext();
    } catch {
        lkRoom = null;
    }
    const lkRoomRef = useRef<import('livekit-client').Room | null>(null);
    lkRoomRef.current = lkRoom;
    const pdfDocRef    = useRef<any>(null);
    const renderTaskRef = useRef<any>(null);
    const resizeDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const touchSelectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    // Store current PDF URL/name so host can resend to late-joining viewers
    const currentPdfUrlRef  = useRef<string | null>(null);
    const currentPdfNameRef = useRef<string | null>(null);

    const [loading, setLoading] = useState(false);
    const [pdfName, setPdfName] = useState<string | null>(null);
    const [totalPages, setTotalPages] = useState(0);
    const [currentPage, setCurrentPage] = useState(1);
    const currentPageRef = useRef(1);
    const pdfNameRef = useRef<string | null>(null);
    const [pageJump, setPageJump] = useState('');

    const [highlights, setHighlights] = useState<Highlight[]>([]);
    const highlightsRef = useRef<Highlight[]>([]);
    const [activeColor, setActiveColor] = useState<HLColor>('yellow');
    const [hlMode, setHlMode] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [hasTextLayer, setHasTextLayer] = useState(true);

    // Auto-dismiss errors
    useEffect(() => {
        if (!loadError) return;
        const t = setTimeout(() => setLoadError(null), 5000);
        return () => clearTimeout(t);
    }, [loadError]);

    useEffect(() => { currentPageRef.current = currentPage; }, [currentPage]);
    useEffect(() => { pdfNameRef.current = pdfName; }, [pdfName]);
    useEffect(() => { highlightsRef.current = highlights; }, [highlights]);

    const persistHighlightsApi = useCallback(
        async (hl: Highlight[]) => {
            if (!isHost || !sessionId) return;
            try {
                const { data: { session: authS } } = await supabase.auth.getSession();
                const token = authS?.access_token;
                if (!token) return;
                await fetch('/api/live/pdf-highlights', {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({ session_id: sessionId, highlights: hl }),
                });
            } catch {
                /* noop */
            }
        },
        [isHost, sessionId],
    );

    const publishLkHighlights = useCallback(
        (hl: Highlight[]) => {
            if (!isHost || !lkRoom?.localParticipant) return;
            try {
                lkRoom.localParticipant.publishData(
                    new TextEncoder().encode(JSON.stringify({ type: 'pdf_highlights', highlights: hl })),
                    { reliable: true },
                );
            } catch (e) {
                console.warn('[PDFReader] LiveKit publish highlights', e);
            }
        },
        [isHost, lkRoom],
    );

    const schedulePersistHighlights = useCallback(
        (hl: Highlight[]) => {
            if (!isHost) return;
            if (persistDebounceRef.current) clearTimeout(persistDebounceRef.current);
            persistDebounceRef.current = setTimeout(() => {
                persistDebounceRef.current = null;
                void persistHighlightsApi(hl);
            }, 350);
        },
        [isHost, persistHighlightsApi],
    );

    const syncHighlightsOut = useCallback(
        (hl: Highlight[]) => {
            channelRef.current?.send({
                type: 'broadcast',
                event: 'pdf:highlights',
                payload: { highlights: hl },
            });
            publishLkHighlights(hl);
            schedulePersistHighlights(hl);
        },
        [publishLkHighlights, schedulePersistHighlights],
    );

    const syncHighlightsOutFlush = useCallback(
        (hl: Highlight[]) => {
            channelRef.current?.send({
                type: 'broadcast',
                event: 'pdf:highlights',
                payload: { highlights: hl },
            });
            publishLkHighlights(hl);
            void persistHighlightsApi(hl);
        },
        [publishLkHighlights, persistHighlightsApi],
    );

    const renderHighlights = useCallback((pageNum: number, layerW: number, layerH: number) => {
        const hlDiv = hlLayerRef.current;
        if (!hlDiv || layerW <= 0 || layerH <= 0) return;
        hlDiv.innerHTML = '';
        hlDiv.style.width  = `${layerW}px`;
        hlDiv.style.height = `${layerH}px`;
        highlightsRef.current
            .filter(h => h.page === pageNum)
            .forEach(h => {
                h.rects.forEach(r => {
                    const span = document.createElement('span');
                    const px = r.x * layerW;
                    const py = r.y * layerH;
                    const pw = r.w * layerW;
                    const ph = r.h * layerH;

                    span.style.left = `${px}px`;
                    span.style.top = `${py}px`;
                    span.style.width = `${pw}px`;
                    span.style.height = `${ph}px`;
                    span.style.background = HL_COLORS[h.color];
                    span.style.borderBottom = `1px solid ${HL_BORDER[h.color]}`;
                    span.className = 'absolute opacity-30';
                    hlDiv.appendChild(span);
                });
            });
    }, []);

    /** Ancho útil: respeta visualViewport en iOS/Android (barra de direcciones, teclado). */
    const getContainerMaxWidth = useCallback(() => {
        const container = containerRef.current;
        if (!container) return 600;
        const pad = 16;
        const vv = typeof window !== 'undefined' ? window.visualViewport : null;
        const vw = vv?.width ?? window.innerWidth;
        const cw = container.clientWidth;
        return Math.max(200, Math.min(cw - pad, vw - pad));
    }, []);

    const renderPage = useCallback(async (pageNum: number) => {
        const pdf = pdfDocRef.current;
        const canvas = canvasRef.current;
        const textDiv = textLayerRef.current;
        if (!pdf || !canvas || !textDiv || pageNum < 1) return;

        if (renderTaskRef.current) {
            try {
                renderTaskRef.current.cancel();
                renderTaskRef.current = null;
            } catch { /* noop */ }
        }

        try {
            const page = await pdf.getPage(pageNum);
            const maxW = getContainerMaxWidth();
            const baseViewport = page.getViewport({ scale: 1 });
            const cssScale = maxW / baseViewport.width;
            const viewport = page.getViewport({ scale: cssScale });
            const outputScale = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2.5) : 1;

            canvas.width = Math.floor(viewport.width * outputScale);
            canvas.height = Math.floor(viewport.height * outputScale);
            canvas.style.width = `${Math.floor(viewport.width)}px`;
            canvas.style.height = `${Math.floor(viewport.height)}px`;

            const ctx = canvas.getContext('2d', { alpha: false })!;
            const transform = outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] as [number, number, number, number, number, number] : null;
            const renderTask = page.render({
                canvasContext: ctx,
                viewport,
                transform: transform ?? undefined,
            });
            renderTaskRef.current = renderTask;
            await renderTask.promise;

            textDiv.innerHTML = '';
            // pdf.js 4: setLayerDimensions() usa width/height = calc(var(--scale-factor) * pageSize).
            // Sin --scale-factor la capa queda mal dimensionada y no hay texto seleccionable.
            textDiv.style.setProperty('--scale-factor', String(viewport.scale));

            const textContent = await page.getTextContent();
            setHasTextLayer((textContent?.items?.length ?? 0) > 0);
            const pdfjsLib = await import('pdfjs-dist');

            const renderTextTask = pdfjsLib.renderTextLayer({
                textContentSource: textContent,
                container: textDiv,
                viewport,
                textDivs: [],
                isOffscreenCanvasSupported: typeof OffscreenCanvas !== 'undefined',
            });
            await renderTextTask.promise;

            const layerW = viewport.width;
            const layerH = viewport.height;
            renderHighlights(pageNum, layerW, layerH);
        } catch (e: any) {
            if (e?.name === 'RenderingCancelledException') return;
            console.error('[PDFReader] render error', e);
        } finally {
            renderTaskRef.current = null;
        }
    }, [renderHighlights, getContainerMaxWidth]);

    useEffect(() => {
        const canvas = canvasRef.current;
        const textDiv = textLayerRef.current;
        if (canvas && textDiv) {
            const w = parseFloat(textDiv.style.width) || canvas.offsetWidth;
            const h = parseFloat(textDiv.style.height) || canvas.offsetHeight;
            renderHighlights(currentPage, w, h);
        }
    }, [highlights, currentPage, renderHighlights]);

    const applyHighlightFromSelection = useCallback(() => {
        if (!hlMode || !isHost) return;
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed || !sel.rangeCount) return;

        const textDiv = textLayerRef.current;
        const canvas = canvasRef.current;
        if (!textDiv || !canvas || canvas.offsetWidth <= 0 || canvas.offsetHeight <= 0) return;

        const range = sel.getRangeAt(0);
        if (!textDiv.contains(range.commonAncestorContainer)) return;
        const selectedText = sel.toString().trim();
        if (!selectedText) return;

        const layerW = parseFloat(textDiv.style.width) || canvas.offsetWidth;
        const layerH = parseFloat(textDiv.style.height) || canvas.offsetHeight;
        if (layerW <= 0 || layerH <= 0) return;

        const baseRect = textDiv.getBoundingClientRect();
        const clientRects = Array.from(range.getClientRects());
        const rects: NormRect[] = clientRects
            .filter(r => r.width > 0 && r.height > 0)
            .map(r => ({
                x: (r.left - baseRect.left) / layerW,
                y: (r.top  - baseRect.top) / layerH,
                w: r.width / layerW,
                h: r.height / layerH,
            }));

        if (!rects.length) return;

        const newHL: Highlight = {
            id: `hl_${Date.now()}`,
            page: currentPageRef.current,
            rects,
            color: activeColor,
            text: selectedText,
        };

        const updated = [...highlightsRef.current, newHL];
        setHighlights(updated);
        sel.removeAllRanges();

        try {
            const name = pdfNameRef.current || '';
            if (name) sessionStorage.setItem(`live_pdf_hl_${sessionId}`, JSON.stringify({ pdfName: name, highlights: updated }));
        } catch { /* ignore quota */ }

        syncHighlightsOut(updated);
    }, [hlMode, isHost, activeColor, syncHighlightsOut]);

    const handleMouseUp = useCallback(() => {
        applyHighlightFromSelection();
    }, [applyHighlightFromSelection]);

    /** iOS/Android: la selección de texto termina en touchend con un pequeño retraso. */
    const handleTouchEnd = useCallback(() => {
        if (!hlMode || !isHost) return;
        if (touchSelectTimerRef.current) clearTimeout(touchSelectTimerRef.current);
        touchSelectTimerRef.current = setTimeout(() => {
            touchSelectTimerRef.current = null;
            applyHighlightFromSelection();
        }, 120);
    }, [hlMode, isHost, applyHighlightFromSelection]);

    const clearHighlights = () => {
        setHighlights([]);
        try {
            sessionStorage.removeItem(`live_pdf_hl_${sessionId}`);
        } catch { /* ignore */ }
        syncHighlightsOutFlush([]);
    };

    const goToPage = (num: number) => {
        if (!pdfDocRef.current || num < 1) return;
        const total = pdfDocRef.current.numPages;
        const target = Math.max(1, Math.min(num, total));
        setCurrentPage(target);
        renderPage(target);

        if (isHost) {
            onPageChange?.(target);
            channelRef.current?.send({ type: 'broadcast', event: 'pdf:page', payload: { page: target } });
        }
    };

    const fileInputRef = useRef<HTMLInputElement>(null);
    const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !file.name.match(/\.pdf$/i)) {
            setLoadError('Solo se aceptan archivos PDF');
            return;
        }
        if (file.size > 25 * 1024 * 1024) {
            setLoadError('El PDF es muy grande (máx 25 MB). Usa un archivo más pequeño.');
            return;
        }
        setLoading(true);
        setLoadError(null);
        try {
            const pdfjsLib = await import('pdfjs-dist');
            pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
            const buf = await file.arrayBuffer();

            const { data: { session: authSess } } = await supabase.auth.getSession();
            if (!authSess?.access_token) {
                throw new Error('Debes iniciar sesión para subir un PDF');
            }

            // Subida directa a R2 (presign): evita límite de cuerpo de Vercel en POST multipart.
            const presignRes = await fetch('/api/live/pdf-reader-upload-init', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${authSess.access_token}`,
                },
                body: JSON.stringify({
                    sessionId,
                    fileName: file.name,
                    sizeBytes: file.size,
                }),
            });
            const presignText = await presignRes.text();
            let presignData: { uploadUrl?: string; url?: string; error?: string };
            try {
                presignData = JSON.parse(presignText) as typeof presignData;
            } catch {
                throw new Error(parseNonJsonUploadError(presignRes.status, presignText));
            }
            if (!presignRes.ok) {
                throw new Error(presignData?.error || 'No se pudo preparar la subida');
            }
            if (!presignData.uploadUrl || !presignData.url) {
                throw new Error('Respuesta de subida incompleta');
            }

            const putRes = await fetch(presignData.uploadUrl, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/pdf' },
                body: buf,
            });
            if (!putRes.ok) {
                const putT = await putRes.text().catch(() => '');
                throw new Error(parseNonJsonUploadError(putRes.status, putT));
            }

            const url = presignData.url;

            const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
            pdfDocRef.current = pdf;
            setTotalPages(pdf.numPages);
            setPdfName(file.name);
            setCurrentPage(1);
            let initialHighlights: Highlight[] = [];
            try {
                const raw = sessionStorage.getItem(`live_pdf_hl_${sessionId}`);
                if (raw) {
                    const { pdfName: savedName, highlights: saved } = JSON.parse(raw);
                    if (savedName === file.name && Array.isArray(saved) && saved.length > 0) {
                        initialHighlights = saved;
                    } else {
                        sessionStorage.removeItem(`live_pdf_hl_${sessionId}`);
                    }
                }
            } catch { /* ignore */ }
            setHighlights(initialHighlights);
            await renderPage(1);

            currentPdfUrlRef.current  = url;
            currentPdfNameRef.current = file.name;

            if (isHost && onPdfLoad) {
                let storagePath: string | null = null;
                try {
                    const urlObj = new URL(url);
                    const match = urlObj.pathname.match(/\/live-resources\/(live-slides\/.+)/);
                    storagePath = match ? match[1] : null;
                } catch { /* noop */ }
                const proxyUrl = storagePath
                    ? `/api/live/pdf-proxy?path=${encodeURIComponent(storagePath)}`
                    : url;
                onPdfLoad(proxyUrl, file.name);
            }

            let storagePath: string | null = null;
            try {
                const urlObj = new URL(url);
                const match = urlObj.pathname.match(/\/live-resources\/(live-slides\/.+)/);
                storagePath = match ? match[1] : null;
            } catch { /* noop */ }

            const viewerUrl = storagePath
                ? `/api/live/pdf-proxy?path=${encodeURIComponent(storagePath)}`
                : url;

            channelRef.current?.send({
                type: 'broadcast',
                event: 'pdf:load',
                payload: { url: viewerUrl, name: file.name, page: 1 }
            });
            if (initialHighlights.length > 0) {
                setTimeout(() => {
                    syncHighlightsOut(initialHighlights);
                }, 400);
            }
        } catch (err: any) {
            console.error('[PDFReader] load error', err);
            const msg = err?.message || 'No se pudo cargar el PDF.';
            setLoadError(msg.includes('fetch') ? 'Error de red. Revisa tu conexión.' : msg);
        } finally {
            setLoading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const loadPdfFromUrl = useCallback(async (url: string, name: string | null = null, startPage: number = 1) => {
        if (!url) return;
        setLoading(true);
        setLoadError(null);
        const norm = normalizePdfUrl(url);
        currentPdfUrlRef.current = norm;
        if (name) {
            currentPdfNameRef.current = name;
            setPdfName(name);
        }

        try {
            const pdfjsLib = await import('pdfjs-dist');
            pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
            const fullUrl = norm.startsWith('http') ? norm : (typeof window !== 'undefined' ? window.location.origin + url : url);
            const pdf = await pdfjsLib.getDocument(fullUrl).promise;
            pdfDocRef.current = pdf;
            setTotalPages(pdf.numPages);
            const p = Math.max(1, Math.min(startPage, pdf.numPages));
            setCurrentPage(p);
            await renderPage(p);
        } catch (err: any) {
            console.error('[PDFReader] loadPdfFromUrl error', err);
            setLoadError('No se pudo cargar el PDF.');
        } finally {
            setLoading(false);
        }
    }, [renderPage]);

    // Viewer: cargar PDF cuando cambia la URL del host (mismo proyecto Live que el resto del live).
    useEffect(() => {
        if (isHost) return;
        const ext = normalizePdfUrl(externalPdfUrl);
        const cur = normalizePdfUrl(currentPdfUrlRef.current);
        if (ext && ext !== cur) {
            loadPdfFromUrl(ext, externalPdfName || 'Shared PDF', externalPdfPage || 1);
        }
    }, [externalPdfUrl, externalPdfName, isHost, loadPdfFromUrl]);

    // Viewer: página desde HostStateBroadcaster (por si perdió un broadcast puntual de pdf:page).
    useEffect(() => {
        if (isHost) return;
        const p = externalPdfPage;
        if (!p || !pdfDocRef.current) return;
        const total = pdfDocRef.current.numPages;
        if (p < 1 || p > total) return;
        if (p === currentPageRef.current) return;
        setCurrentPage(p);
        renderPage(p);
    }, [externalPdfPage, isHost, renderPage]);

    // ── Realtime: mismo cliente que Masterclass/slides (proyecto Live) ─────────
    useEffect(() => {
        const channel = supabaseLiveBrowser.channel(`pdf_reader:${sessionId}`, {
            config: { broadcast: { self: true } },
        });
        channelRef.current = channel;

        channel
            .on('broadcast', { event: 'pdf:load' }, async (msg) => {
                if (isHost) return;
                const { url, name, page } = msg.payload;
                if (!url) return;
                const nu = normalizePdfUrl(url);
                const cu = normalizePdfUrl(currentPdfUrlRef.current);
                if (nu === cu && pdfDocRef.current) {
                    if (page && page !== currentPageRef.current && pdfDocRef.current) {
                        setCurrentPage(page);
                        renderPage(page);
                    }
                    return;
                }
                setPdfName(name);
                setHighlights([]);
                setLoadError(null);
                try {
                    await loadPdfFromUrl(nu, name || null, page || 1);
                } catch (e) {
                    console.error('[PDFReader] viewer load error', e);
                    setLoadError('No se pudo cargar el PDF del host.');
                }
            })
            .on('broadcast', { event: 'pdf:page' }, async (msg) => {
                if (isHost) return;
                const { page } = msg.payload;
                if (!page || !pdfDocRef.current) return;
                setCurrentPage(page);
                await renderPage(page);
            })
            .on('broadcast', { event: 'pdf:highlights' }, (msg) => {
                if (isHost) return;
                const { highlights: hl } = msg.payload;
                if (!Array.isArray(hl)) return;
                setHighlights(hl);
            })
            .on('broadcast', { event: 'pdf:request_state' }, async () => {
                if (!isHost || !pdfDocRef.current) return;
                const pdfUrl  = currentPdfUrlRef.current;
                const pdfNameSnap = currentPdfNameRef.current;
                if (pdfUrl && pdfNameSnap) {
                    let storagePath: string | null = null;
                    try {
                        const urlObj = new URL(pdfUrl, window.location.origin);
                        const match = urlObj.pathname.match(/\/live-resources\/(live-slides\/.+)/);
                        storagePath = match ? match[1] : null;
                    } catch { /* noop */ }
                    const proxyUrl = storagePath
                        ? `/api/live/pdf-proxy?path=${encodeURIComponent(storagePath)}`
                        : pdfUrl;
                    channelRef.current?.send({
                        type: 'broadcast',
                        event: 'pdf:load',
                        payload: { url: proxyUrl, name: pdfNameSnap, page: currentPageRef.current }
                    });
                }
                channelRef.current?.send({
                    type: 'broadcast',
                    event: 'pdf:highlights',
                    payload: { highlights: highlightsRef.current }
                });
                const r = lkRoomRef.current;
                if (r?.localParticipant) {
                    try {
                        r.localParticipant.publishData(
                            new TextEncoder().encode(
                                JSON.stringify({ type: 'pdf_highlights', highlights: highlightsRef.current }),
                            ),
                            { reliable: true },
                        );
                    } catch { /* noop */ }
                }
            })
            .subscribe((status) => {
                if (status === 'SUBSCRIBED' && !isHost) {
                    channel.send({ type: 'broadcast', event: 'pdf:request_state', payload: {} });
                    setTimeout(() => channel.send({ type: 'broadcast', event: 'pdf:request_state', payload: {} }), 1600);
                    setTimeout(() => channel.send({ type: 'broadcast', event: 'pdf:request_state', payload: {} }), 4500);
                }
            });

        return () => {
            if (touchSelectTimerRef.current) clearTimeout(touchSelectTimerRef.current);
            if (persistDebounceRef.current) clearTimeout(persistDebounceRef.current);
            supabaseLiveBrowser.removeChannel(channel);
            channelRef.current = null;
        };
    }, [sessionId, isHost, loadPdfFromUrl, renderPage]);

    // LiveKit: resaltados en tiempo real (no depende del JWT de Supabase Live en el cliente)
    useEffect(() => {
        if (!lkRoom || isHost) return;
        const onData = (payload: Uint8Array) => {
            try {
                const data = JSON.parse(new TextDecoder().decode(payload));
                if (data.type === 'pdf_highlights' && Array.isArray(data.highlights)) {
                    setHighlights(data.highlights);
                }
            } catch { /* noop */ }
        };
        lkRoom.on(RoomEvent.DataReceived, onData);
        return () => { lkRoom.off(RoomEvent.DataReceived, onData); };
    }, [lkRoom, isHost]);

    useEffect(() => {
        if (!lkRoom || isHost) return;
        const ask = () => {
            try {
                lkRoom.localParticipant.publishData(
                    new TextEncoder().encode(JSON.stringify({ type: 'request_pdf_highlights' })),
                    { reliable: true },
                );
            } catch { /* noop */ }
        };
        ask();
        const t = setTimeout(ask, 1200);
        return () => clearTimeout(t);
    }, [lkRoom, isHost]);

    useEffect(() => {
        if (!lkRoom || !isHost) return;
        const onData = (payload: Uint8Array) => {
            try {
                const data = JSON.parse(new TextDecoder().decode(payload));
                if (data.type === 'request_pdf_highlights' && lkRoom.localParticipant) {
                    lkRoom.localParticipant.publishData(
                        new TextEncoder().encode(
                            JSON.stringify({ type: 'pdf_highlights', highlights: highlightsRef.current }),
                        ),
                        { reliable: true },
                    );
                }
            } catch { /* noop */ }
        };
        lkRoom.on(RoomEvent.DataReceived, onData);
        return () => { lkRoom.off(RoomEvent.DataReceived, onData); };
    }, [lkRoom, isHost]);

    // API + polling: iOS/Android/PC cuando Realtime falla o el espectador entra tarde
    useEffect(() => {
        if (isHost || !sessionId) return;
        let cancelled = false;
        const load = async () => {
            try {
                const res = await fetch(`/api/live/pdf-highlights?session_id=${encodeURIComponent(sessionId)}`);
                const data = await res.json();
                if (cancelled || !Array.isArray(data.highlights)) return;
                setHighlights((prev) =>
                    JSON.stringify(prev) === JSON.stringify(data.highlights) ? prev : data.highlights,
                );
            } catch { /* noop */ }
        };
        void load();
        const iv = setInterval(load, 2200);
        return () => {
            cancelled = true;
            clearInterval(iv);
        };
    }, [sessionId, isHost]);

    // Resize / orientación / barra de Safari iOS
    useEffect(() => {
        const schedule = () => {
            if (resizeDebounceRef.current) clearTimeout(resizeDebounceRef.current);
            resizeDebounceRef.current = setTimeout(() => {
                resizeDebounceRef.current = null;
                if (pdfDocRef.current) renderPage(currentPageRef.current);
            }, 120);
        };
        const obs = new ResizeObserver(schedule);
        if (containerRef.current) obs.observe(containerRef.current);
        const vv = typeof window !== 'undefined' ? window.visualViewport : null;
        vv?.addEventListener('resize', schedule);
        vv?.addEventListener('scroll', schedule);
        window.addEventListener('orientationchange', schedule);
        return () => {
            obs.disconnect();
            vv?.removeEventListener('resize', schedule);
            vv?.removeEventListener('scroll', schedule);
            window.removeEventListener('orientationchange', schedule);
            if (resizeDebounceRef.current) clearTimeout(resizeDebounceRef.current);
        };
    }, [renderPage]);

    return (
        <div className="flex flex-col h-full min-h-0 bg-[#1c1d20] rounded-xl overflow-hidden">
            {isHost && (
                <div className="flex-shrink-0 flex items-center gap-2 px-3 py-2 bg-[#25272b] border-b border-white/10">
                    <FileText className="w-3.5 h-3.5 text-purple-400 flex-shrink-0" aria-hidden />
                    <span className="text-[10px] font-bold text-white truncate flex-1">
                        {pdfName || 'Lector de PDF'}
                    </span>

                    {pdfName && (
                        <button
                            type="button"
                            onClick={() => setHlMode(v => !v)}
                            className={`flex items-center gap-1 min-h-[44px] px-2 py-1 rounded-lg text-[10px] font-bold transition-all ${hlMode ? 'bg-yellow-500 text-gray-900' : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white'}`}
                            title={hlMode ? 'Selecciona texto para resaltar' : 'Activar marcador'}
                            aria-pressed={hlMode}
                        >
                            <Highlighter className="w-3 h-3 shrink-0" />
                            {hlMode ? 'Resaltando' : 'Resaltar'}
                        </button>
                    )}

                    {highlights.length > 0 && (
                        <button type="button" onClick={clearHighlights} className="min-h-[44px] min-w-[44px] flex items-center justify-center text-red-400/60 hover:text-red-400 transition-colors" title="Borrar resaltados" aria-label="Borrar resaltados">
                            <Trash2 className="w-3 h-3" />
                        </button>
                    )}

                    {onClose && (
                        <button type="button" onClick={onClose} className="min-h-[44px] min-w-[44px] flex items-center justify-center text-gray-500 hover:text-white transition-colors" aria-label="Cerrar lector">
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
            )}

            <div
                ref={containerRef}
                onMouseUp={handleMouseUp}
                onTouchEnd={handleTouchEnd}
                className="flex-1 min-h-0 relative overflow-y-auto overflow-x-hidden overscroll-y-contain scrollbar-hide bg-[#1c1d20] selection:bg-purple-500/30 touch-pan-y [-webkit-overflow-scrolling:touch]"
            >
                {loadError && (
                    <div className="absolute top-0 inset-x-0 z-50 bg-red-500/90 text-white text-[10px] py-2 px-4 flex items-center justify-between">
                        <div className="flex items-center gap-2 pr-2">
                             <span>{loadError}</span>
                        </div>
                        <button type="button" onClick={() => setLoadError(null)} aria-label="Cerrar aviso"><X className="w-3 h-3" /></button>
                    </div>
                )}

                {loading && (
                    <div className="absolute inset-0 z-40 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center gap-3">
                        <Loader2 className="w-8 h-8 text-purple-500 animate-spin" aria-hidden />
                        <span className="text-xs text-gray-400 font-medium">Cargando PDF…</span>
                    </div>
                )}

                <div className="relative mx-auto my-4 shadow-2xl" style={{ width: 'fit-content', maxWidth: '100%' }}>
                    <canvas ref={canvasRef} className="block max-w-full h-auto rounded-sm bg-white" />
                    <div
                        ref={textLayerRef}
                        className="textLayer absolute inset-0 z-[2]"
                        style={{
                            pointerEvents: hlMode ? 'auto' : 'none',
                            ...(hlMode ? { opacity: 0.42 } : {}),
                        }}
                    />
                    <div ref={hlLayerRef} className="absolute inset-0 z-[3] pointer-events-none overflow-hidden" />
                </div>

                {!pdfName && !loading && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 p-6 text-center">
                        <div className="w-16 h-16 rounded-3xl bg-white/5 flex items-center justify-center">
                            <FileText className="w-8 h-8 text-gray-600" aria-hidden />
                        </div>
                        <div>
                            <p className="text-sm font-bold text-white mb-2">
                                {isHost ? 'Comparte un PDF' : 'Lector de PDF'}
                            </p>
                            <p className="text-[11px] text-gray-500 max-w-[240px] mx-auto leading-relaxed">
                                {isHost
                                    ? 'Sube un archivo para que todos vean la misma página en PC, Mac, iOS y Android.'
                                    : 'El presentador aún no ha cargado un PDF o está reconectando…'}
                            </p>
                        </div>
                        {isHost && (
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="flex items-center justify-center gap-2 min-h-[48px] px-6 py-2.5 bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold rounded-xl transition-all shadow-lg shadow-purple-900/20 active:scale-[0.98]"
                            >
                                <Upload className="w-3.5 h-3.5" />
                                Seleccionar archivo
                            </button>
                        )}
                    </div>
                )}
            </div>

            {/* Pie: host controla; espectador ve la misma página (solo lectura) */}
            {pdfName && totalPages > 0 && (
                <div className="flex-shrink-0 flex flex-col gap-2 px-3 py-3 sm:px-4 bg-[#25272b] border-t border-white/10 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1 sm:gap-2">
                            {isHost ? (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => goToPage(currentPage - 1)}
                                        disabled={currentPage <= 1}
                                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-white/5 text-gray-400 hover:text-white hover:bg-white/10 disabled:opacity-30"
                                        aria-label="Página anterior"
                                    >
                                        <ChevronLeft className="w-5 h-5" />
                                    </button>
                                    <div className="flex items-center gap-1 px-1">
                                        <span className="text-[11px] font-bold text-white tabular-nums">{currentPage}</span>
                                        <span className="text-[10px] text-gray-500">/</span>
                                        <span className="text-[10px] text-gray-500 tabular-nums">{totalPages}</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => goToPage(currentPage + 1)}
                                        disabled={currentPage >= totalPages}
                                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-white/5 text-gray-400 hover:text-white hover:bg-white/10 disabled:opacity-30"
                                        aria-label="Página siguiente"
                                    >
                                        <ChevronRight className="w-5 h-5" />
                                    </button>
                                </>
                            ) : (
                                <div className="flex flex-col py-1">
                                    <span className="text-[11px] font-bold text-white tabular-nums">Página {currentPage} / {totalPages}</span>
                                    <span className="text-[9px] text-gray-500">Sincronizado con el presentador</span>
                                </div>
                            )}
                        </div>
                        {isHost && (
                            <div className="flex items-center gap-2 flex-1 min-w-0 justify-end">
                                <label className="sr-only" htmlFor="pdf-page-jump">Ir a página</label>
                                <input
                                    id="pdf-page-jump"
                                    type="number"
                                    min={1}
                                    max={totalPages}
                                    inputMode="numeric"
                                    placeholder="Ir a…"
                                    value={pageJump}
                                    onChange={e => setPageJump(e.target.value.replace(/\D/g, ''))}
                                    onKeyDown={e => {
                                        if (e.key !== 'Enter') return;
                                        const n = parseInt(pageJump, 10);
                                        if (!Number.isFinite(n)) return;
                                        goToPage(n);
                                        setPageJump('');
                                    }}
                                    className="w-16 sm:w-20 bg-white/5 text-white text-[11px] rounded-lg px-2 py-2 border border-white/10 text-center tabular-nums"
                                />
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="text-[10px] font-bold text-gray-400 hover:text-purple-400 transition-colors px-2 py-2 min-h-[44px] rounded-lg hover:bg-purple-400/10 whitespace-nowrap"
                                >
                                    Cambiar PDF
                                </button>
                            </div>
                        )}
                    </div>
                    {isHost && hlMode && !hasTextLayer && (
                        <p className="text-[9px] text-amber-400/90 text-center">Este PDF no tiene capa de texto seleccionable; el resaltado puede no estar disponible.</p>
                    )}
                </div>
            )}

            <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={handleFile}
            />
        </div>
    );
}
