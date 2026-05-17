'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Canvas as FabCanvas, Rect as FabRect, Circle as FabCircle, IText as FabIText, PencilBrush as FabPencilBrush } from 'fabric';
import {
    X, Square, Circle, Type,
    Eraser, Pencil, MousePointer2, Trash2,
    Plus, ChevronLeft, ChevronRight, FileText
} from 'lucide-react';
import { supabaseLiveBrowser } from '@/lib/supabase/client';

interface WhiteboardPanelProps {
    sessionId: string;
    onClose: () => void;
    isHost: boolean;
    cameraContent?: React.ReactNode; // kept for backwards compat but ignored in new layout
}

// ─── Types ────────────────────────────────────────────────────────────────────
type PageData = object; // Fabric JSON

/** Espacio lógico compartido (host ↔ espectadores). El lienzo se escala con CSS al hueco visible. */
const WORKSPACE_WIDTH = 900;
const WORKSPACE_HEIGHT = 550;

/** Espectador siempre; anfitrión en ≤1023px: escala por ancho + scroll. Anfitrión en escritorio: encaja en el hueco. */
function shouldFitWhiteboardWidthOnly(isHost: boolean) {
    if (!isHost) return true;
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(max-width: 1023px)').matches;
}

function applyWhiteboardDisplayScale(
    areaEl: HTMLDivElement | null,
    canvas: InstanceType<typeof FabCanvas> | null,
    fitWidthOnly: boolean,
) {
    if (!areaEl || !canvas) return;
    const pw = Math.max(120, areaEl.clientWidth);
    const ph = Math.max(120, areaEl.clientHeight);
    const scale = fitWidthOnly
        ? pw / WORKSPACE_WIDTH
        : Math.min(pw / WORKSPACE_WIDTH, ph / WORKSPACE_HEIGHT);
    const cssW = Math.round(WORKSPACE_WIDTH * scale);
    const cssH = Math.round(WORKSPACE_HEIGHT * scale);
    try {
        canvas.setDimensions({ width: cssW, height: cssH }, { cssOnly: true });
        (canvas as any).calcOffset?.();
        canvas.renderAll();
    } catch (e) {
        console.warn('[WB] applyWhiteboardDisplayScale', e);
    }
}

export function WhiteboardPanel({
    sessionId,
    onClose,
    isHost,
}: WhiteboardPanelProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    /** Hueco real entre barra de herramientas y pie (viewport del dibujo) */
    const canvasAreaRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const fabricCanvasRef = useRef<FabCanvas | null>(null);
    const [activeTool, setActiveTool] = useState<'pencil' | 'eraser' | 'rect' | 'circle' | 'text' | 'select'>('pencil');
    const [color, setColor] = useState('#000000');
    const [strokeWidth, setStrokeWidth] = useState(3);

    // ── Multi-page state ──────────────────────────────────────────────────
    const [pages, setPages] = useState<PageData[]>([]);
    const [currentPage, setCurrentPage] = useState(0);
    const pagesRef = useRef<PageData[]>([]);
    const currentPageRef = useRef(0);
    const channelRef = useRef<any>(null);
    /** Cancelar debounce de canvas→broadcast al limpiar (evita reenviar estado viejo). */
    const wbDebounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    /** Evita broadcast mientras loadFromJSON dispara object:added por cada objeto. */
    const isHydratingRef = useRef(false);
    const broadcastSeqRef = useRef(0);
    const isHostRef = useRef(isHost);
    const storageKey = `whiteboard_pages_${sessionId}`;
    useEffect(() => {
        isHostRef.current = isHost;
    }, [isHost]);

    // Keep refs in sync
    useEffect(() => { pagesRef.current = pages; }, [pages]);
    useEffect(() => { currentPageRef.current = currentPage; }, [currentPage]);

    // ── Save current canvas into the pages array ──────────────────────────
    const saveCurrentPage = useCallback(() => {
        const canvas = fabricCanvasRef.current;
        if (!canvas) return;
        const json = canvas.toJSON();
        const updated = [...pagesRef.current];
        updated[currentPageRef.current] = json;
        pagesRef.current = updated;
        setPages(updated);
        return updated;
    }, []);

    // ── Load a specific page onto the canvas ──────────────────────────────
    const loadPage = useCallback(async (pageIndex: number, pagesArr?: PageData[]) => {
        const canvas = fabricCanvasRef.current;
        if (!canvas) return;
        const src = pagesArr || pagesRef.current;
        const pageData = src[pageIndex];
        isHydratingRef.current = true;
        try {
            if (pageData && Object.keys(pageData).length > 0) {
                try {
                    await canvas.loadFromJSON(pageData);
                    if (!isHost) {
                        canvas.forEachObject((obj: any) => {
                            obj.selectable = false;
                            obj.evented = false;
                            obj.hasControls = false;
                            obj.hasBorders = false;
                        });
                        canvas.selection = false;
                    }
                    canvas.renderAll();
                    requestAnimationFrame(() =>
                        applyWhiteboardDisplayScale(
                            canvasAreaRef.current,
                            canvas,
                            shouldFitWhiteboardWidthOnly(isHostRef.current),
                        ),
                    );
                } catch (e) { console.error('[WB] loadPage error', e); }
            } else {
                canvas.clear();
                canvas.backgroundColor = '#ffffff';
                canvas.renderAll();
                requestAnimationFrame(() =>
                    applyWhiteboardDisplayScale(
                        canvasAreaRef.current,
                        canvas,
                        shouldFitWhiteboardWidthOnly(isHostRef.current),
                    ),
                );
            }
        } finally {
            isHydratingRef.current = false;
        }
    }, [isHost]);

    // ── Persist all pages to localStorage ─────────────────────────────────
    const persistPages = useCallback((pgs: PageData[]) => {
        try { localStorage.setItem(storageKey, JSON.stringify(pgs)); } catch { }
    }, [storageKey]);

    // ── Broadcast to viewers (chunk si supera límite Realtime; Free ≈ 256 KB por mensaje) ───────
    const WB_MAX_ONE_SHOT_BYTES = 200_000;
    const WB_CHAR_CHUNK = 10_000;
    const broadcastState = useCallback((pgs: PageData[], pageIdx: number) => {
        if (!isHost || !channelRef.current || isHydratingRef.current) return;
        const ch = channelRef.current;
        const seq = ++broadcastSeqRef.current;
        try {
            const inner = JSON.stringify({ pages: pgs, currentPage: pageIdx });
            const byteLen = new TextEncoder().encode(inner).byteLength;
            if (byteLen <= WB_MAX_ONE_SHOT_BYTES) {
                ch.send({
                    type: 'broadcast',
                    event: 'wb:full_state',
                    payload: { pages: pgs, currentPage: pageIdx },
                });
                return;
            }
            const total = Math.ceil(inner.length / WB_CHAR_CHUNK) || 1;
            for (let i = 0; i < total; i++) {
                const slice = inner.slice(i * WB_CHAR_CHUNK, (i + 1) * WB_CHAR_CHUNK);
                const delay = i * 100;
                setTimeout(() => {
                    const cur = channelRef.current;
                    if (!cur) return;
                    try {
                        cur.send({
                            type: 'broadcast',
                            event: 'wb:chunk',
                            payload: { slice, index: i, total, seq },
                        });
                    } catch (e) {
                        console.error('[WB] chunk send error', e);
                    }
                }, delay);
            }
        } catch (e) { console.error('[WB] broadcast error', e); }
    }, [isHost]);

    const [confirmClearOpen, setConfirmClearOpen] = useState(false);

    const executeClearAllPages = useCallback(() => {
        if (wbDebounceTimerRef.current) {
            clearTimeout(wbDebounceTimerRef.current);
            wbDebounceTimerRef.current = null;
        }
        const canvas = fabricCanvasRef.current;
        if (canvas) {
            canvas.clear();
            canvas.backgroundColor = '#ffffff';
            canvas.renderAll();
            requestAnimationFrame(() =>
                applyWhiteboardDisplayScale(
                    canvasAreaRef.current,
                    fabricCanvasRef.current,
                    shouldFitWhiteboardWidthOnly(isHost),
                ),
            );
        }
        pagesRef.current = [{}];
        setPages([{}]);
        currentPageRef.current = 0;
        setCurrentPage(0);
        try {
            localStorage.removeItem(storageKey);
        } catch {
            /* ignore */
        }
        try {
            persistPages([{}]);
        } catch {
            /* ignore */
        }
        try {
            if (channelRef.current) {
                channelRef.current.send({
                    type: 'broadcast',
                    event: 'wb:clear_all',
                    payload: {},
                });
            }
        } catch (e) {
            console.warn('[WB] clear_all broadcast', e);
        }
        if (isHost) {
            broadcastState([{}], 0);
        }
    }, [storageKey, isHost, broadcastState, persistPages]);

    // ── Initialize Canvas + Channel ───────────────────────────────────────
    useEffect(() => {
        if (!canvasRef.current || !canvasAreaRef.current) return;

        const canvas = new FabCanvas(canvasRef.current, {
            width: WORKSPACE_WIDTH,
            height: WORKSPACE_HEIGHT,
            backgroundColor: '#ffffff',
            isDrawingMode: isHost
        });
        fabricCanvasRef.current = canvas;

        const updateDisplayScale = () => {
            applyWhiteboardDisplayScale(
                canvasAreaRef.current,
                fabricCanvasRef.current,
                shouldFitWhiteboardWidthOnly(isHostRef.current),
            );
        };

        if (isHost) {
            canvas.freeDrawingBrush = new FabPencilBrush(canvas);
            canvas.freeDrawingBrush.color = color;
            canvas.freeDrawingBrush.width = strokeWidth;
        }

        // ── Restore from localStorage ─────────────────────────────────────
        let initialPages: PageData[] = [{}];
        try {
            const saved = localStorage.getItem(storageKey);
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    initialPages = parsed;
                }
            }
        } catch { }

        pagesRef.current = initialPages;
        setPages(initialPages);
        setCurrentPage(0);
        currentPageRef.current = 0;

        // Load first page
        if (initialPages[0] && Object.keys(initialPages[0]).length > 0) {
            isHydratingRef.current = true;
            void Promise.resolve(canvas.loadFromJSON(initialPages[0]))
                .then(() => {
                    if (!isHost) {
                        canvas.forEachObject((obj: any) => {
                            obj.selectable = false;
                            obj.evented = false;
                            obj.hasControls = false;
                            obj.hasBorders = false;
                        });
                        canvas.selection = false;
                    }
                    canvas.renderAll();
                    requestAnimationFrame(updateDisplayScale);
                })
                .catch(() => { /* ignore */ })
                .finally(() => {
                    isHydratingRef.current = false;
                });
        } else {
            requestAnimationFrame(updateDisplayScale);
        }

        // ── Supabase Realtime (mismo cliente que PDF/chat en proyecto Live) ──
        const channel = supabaseLiveBrowser.channel(`wb_sync:${sessionId}`);
        channelRef.current = channel;

        const debouncedBroadcast = () => {
            if (!isHost) return;
            if (isHydratingRef.current) return;
            if (wbDebounceTimerRef.current) clearTimeout(wbDebounceTimerRef.current);
            wbDebounceTimerRef.current = setTimeout(() => {
                wbDebounceTimerRef.current = null;
                if (!isHost || isHydratingRef.current || !channelRef.current) return;
                const updated = [...pagesRef.current];
                const json = canvas.toJSON();
                updated[currentPageRef.current] = json;
                pagesRef.current = updated;
                setPages([...updated]);
                persistPages(updated);
                broadcastState(updated, currentPageRef.current);
            }, 320);
        };

        channel
            .on('broadcast', { event: 'wb:full_state' }, async (msg) => {
                if (isHost) return;
                try {
                    const { pages: remotePgs, currentPage: remoteIdx } = msg.payload;
                    if (!Array.isArray(remotePgs)) return;
                    (channelRef.current as any)._wbChunkBuf = null;
                    pagesRef.current = remotePgs;
                    setPages([...remotePgs]);
                    currentPageRef.current = remoteIdx;
                    setCurrentPage(remoteIdx);
                    persistPages(remotePgs);

                    const pageData = remotePgs[remoteIdx];
                    isHydratingRef.current = true;
                    try {
                        if (pageData && Object.keys(pageData).length > 0) {
                            await canvas.loadFromJSON(pageData);
                            canvas.forEachObject((obj: any) => {
                                obj.selectable = false;
                                obj.evented = false;
                                obj.hasControls = false;
                                obj.hasBorders = false;
                            });
                            canvas.selection = false;
                            canvas.renderAll();
                        } else {
                            canvas.clear();
                            canvas.backgroundColor = '#ffffff';
                            canvas.renderAll();
                        }
                    } finally {
                        isHydratingRef.current = false;
                    }
                    requestAnimationFrame(updateDisplayScale);
                } catch (e) { console.error('[WB] sync error', e); }
            })
            .on('broadcast', { event: 'wb:chunk' }, async (msg) => {
                // Viewer: reensambla estado troceado (seq evita mezclar envíos viejos/nuevos)
                if (isHost) return;
                const { slice, index, total, seq } = msg.payload as {
                    slice: string;
                    index: number;
                    total: number;
                    seq?: number;
                };
                if (typeof slice !== 'string' || typeof index !== 'number' || typeof total !== 'number') return;
                const ch = channelRef.current as any;
                const sid = typeof seq === 'number' ? seq : 0;
                type Buf = { seq: number; total: number; slices: string[]; received: number };
                let buf: Buf | undefined = ch._wbChunkBuf;
                if (!buf || buf.seq !== sid || buf.total !== total) {
                    buf = { seq: sid, total, slices: new Array(total), received: 0 };
                    ch._wbChunkBuf = buf;
                }
                const hadPiece = buf.slices[index] !== undefined;
                buf.slices[index] = slice;
                if (!hadPiece) buf.received += 1;
                if (buf.received < total) return;
                const full = buf.slices.join('');
                ch._wbChunkBuf = null;
                try {
                    const { pages: remotePgs, currentPage: remoteIdx } = JSON.parse(full);
                    if (!Array.isArray(remotePgs)) return;
                    pagesRef.current = remotePgs;
                    setPages([...remotePgs]);
                    currentPageRef.current = remoteIdx;
                    setCurrentPage(remoteIdx);
                    persistPages(remotePgs);
                    const pageData = remotePgs[remoteIdx];
                    isHydratingRef.current = true;
                    try {
                        if (pageData && Object.keys(pageData).length > 0) {
                            await canvas.loadFromJSON(pageData);
                            canvas.forEachObject((obj: any) => {
                                obj.selectable = false; obj.evented = false;
                                obj.hasControls = false; obj.hasBorders = false;
                            });
                            canvas.selection = false;
                            canvas.renderAll();
                        } else {
                            canvas.clear();
                            canvas.backgroundColor = '#ffffff';
                            canvas.renderAll();
                        }
                    } finally {
                        isHydratingRef.current = false;
                    }
                    requestAnimationFrame(updateDisplayScale);
                } catch (e) { console.error('[WB] chunk reassembly error', e); }
            })
            .on('broadcast', { event: 'wb:clear_all' }, () => {
                canvas.clear();
                canvas.backgroundColor = '#ffffff';
                canvas.renderAll();
                requestAnimationFrame(updateDisplayScale);
                pagesRef.current = [{}];
                setPages([{}]);
                currentPageRef.current = 0;
                setCurrentPage(0);
                localStorage.removeItem(storageKey);
            })
            .on('broadcast', { event: 'wb:request_state' }, () => {
                if (isHost) {
                    const updated = [...pagesRef.current];
                    updated[currentPageRef.current] = canvas.toJSON();
                    broadcastState(updated, currentPageRef.current);
                }
            })
            .subscribe((status) => {
                if (status === 'SUBSCRIBED' && !isHost) {
                    channel.send({ type: 'broadcast', event: 'wb:request_state', payload: {} });
                    // Retry after 2s in case host wasn't ready
                    setTimeout(() => channel.send({ type: 'broadcast', event: 'wb:request_state', payload: {} }), 2000);
                }
            });


        // Host: broadcast on changes
        if (isHost) {
            canvas.on('object:added', debouncedBroadcast);
            canvas.on('object:modified', debouncedBroadcast);
            canvas.on('object:removed', debouncedBroadcast);
            canvas.on('text:changed', debouncedBroadcast);
        } else {
            canvas.selection = false;
            canvas.isDrawingMode = false;
        }

        window.addEventListener('resize', updateDisplayScale);
        const ro = typeof ResizeObserver !== 'undefined' && canvasAreaRef.current
            ? new ResizeObserver(() => updateDisplayScale())
            : null;
        ro?.observe(canvasAreaRef.current);
        requestAnimationFrame(updateDisplayScale);
        setTimeout(updateDisplayScale, 50);
        setTimeout(updateDisplayScale, 300);

        return () => {
            if (wbDebounceTimerRef.current) {
                clearTimeout(wbDebounceTimerRef.current);
                wbDebounceTimerRef.current = null;
            }
            ro?.disconnect();
            window.removeEventListener('resize', updateDisplayScale);
            canvas.dispose();
            supabaseLiveBrowser.removeChannel(channel);
            channelRef.current = null;
        };
    }, [sessionId, isHost]); // eslint-disable-line react-hooks/exhaustive-deps

    // ── Tool changes ──────────────────────────────────────────────────────
    useEffect(() => {
        const canvas = fabricCanvasRef.current;
        if (!canvas || !isHost) return;

        canvas.isDrawingMode = false;

        if (activeTool === 'pencil') {
            canvas.isDrawingMode = true;
            canvas.freeDrawingBrush = new FabPencilBrush(canvas);
            canvas.freeDrawingBrush.color = color;
            canvas.freeDrawingBrush.width = strokeWidth;
        } else if (activeTool === 'eraser') {
            canvas.isDrawingMode = true;
            canvas.freeDrawingBrush = new FabPencilBrush(canvas);
            canvas.freeDrawingBrush.color = '#ffffff';
            canvas.freeDrawingBrush.width = strokeWidth * 3;
        }
    }, [activeTool, color, strokeWidth, isHost]);

    // ── Shape / text helpers ──────────────────────────────────────────────
    const addRect = () => {
        const canvas = fabricCanvasRef.current;
        if (!canvas) return;
        canvas.add(new FabRect({
            left: 100, top: 100, fill: 'transparent',
            stroke: color, strokeWidth, width: 100, height: 100
        }));
        setActiveTool('select');
    };

    const addCircle = () => {
        const canvas = fabricCanvasRef.current;
        if (!canvas) return;
        canvas.add(new FabCircle({
            left: 100, top: 100, fill: 'transparent',
            stroke: color, strokeWidth, radius: 50
        }));
        setActiveTool('select');
    };

    const addText = () => {
        const canvas = fabricCanvasRef.current;
        if (!canvas) return;
        canvas.add(new FabIText('Escribe aquí', {
            left: 100, top: 100, fontFamily: 'Inter', fontSize: 24, fill: color
        }));
        setActiveTool('select');
    };

    // ── Page navigation ───────────────────────────────────────────────────
    const goToPage = useCallback(async (idx: number) => {
        if (idx === currentPageRef.current) return;
        // Save current page first
        const updated = saveCurrentPage();
        if (updated) {
            persistPages(updated);
            broadcastState(updated, idx);
        }
        currentPageRef.current = idx;
        setCurrentPage(idx);
        await loadPage(idx, updated || undefined);
    }, [saveCurrentPage, loadPage, persistPages, broadcastState]);

    const addNewPage = useCallback(async () => {
        // Save current page
        const updated = saveCurrentPage() || [...pagesRef.current];
        updated.push({});
        pagesRef.current = updated;
        setPages([...updated]);
        const newIdx = updated.length - 1;
        currentPageRef.current = newIdx;
        setCurrentPage(newIdx);
        persistPages(updated);
        broadcastState(updated, newIdx);

        // Clear canvas for new page
        const canvas = fabricCanvasRef.current;
        if (canvas) {
            canvas.clear();
            canvas.backgroundColor = '#ffffff';
            canvas.renderAll();
        }
    }, [saveCurrentPage, persistPages, broadcastState]);

    const totalPages = pages.length;

    // ── Render ─────────────────────────────────────────────────────────────
    return (
        <div
            className="relative flex h-full max-h-full min-h-0 flex-col overflow-hidden rounded-xl bg-white shadow-2xl transition-all"
            ref={containerRef}
        >
            {/* ── Compact Toolbar ─────────────────────────────────────── */}
            <div className="flex-shrink-0 relative z-20 bg-[#292a2d] border-b border-white/10">
                {/* Row 1: Title + close */}
                <div className="flex items-center justify-between px-3 py-1.5">
                    <h3 className="text-white text-xs font-bold flex items-center gap-1.5">
                        <Pencil className="w-3 h-3 text-blue-400" />
                        Pizarra
                    </h3>
                    <div className="flex items-center gap-1.5">
                        {isHost && (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setConfirmClearOpen(true);
                                }}
                                className="flex min-h-[36px] min-w-0 touch-manipulation items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold text-red-400/70 transition-colors hover:bg-white/5 hover:text-red-400 active:scale-[0.98]"
                                title="Borrar todo"
                            >
                                <Trash2 className="w-3 h-3 shrink-0" /> Limpiar
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setConfirmClearOpen(false);
                                onClose();
                            }}
                            className="flex min-h-[36px] min-w-[36px] touch-manipulation items-center justify-center rounded-full p-1 text-gray-400 transition-colors hover:bg-white/5"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {isHost && confirmClearOpen && (
                    <div
                        className="flex flex-wrap items-center justify-end gap-2 border-b border-red-500/25 bg-red-950/35 px-3 py-2"
                        role="dialog"
                        aria-label="Confirmar borrar pizarra"
                    >
                        <span className="mr-auto text-[10px] font-medium text-red-100/90">¿Borrar todas las hojas?</span>
                        <button
                            type="button"
                            className="touch-manipulation rounded-md bg-white/10 px-2.5 py-1.5 text-[10px] font-bold text-white/90 active:scale-[0.98]"
                            onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setConfirmClearOpen(false);
                            }}
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            className="touch-manipulation rounded-md bg-red-600 px-2.5 py-1.5 text-[10px] font-bold text-white shadow-sm active:scale-[0.98]"
                            onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setConfirmClearOpen(false);
                                executeClearAllPages();
                            }}
                        >
                            Borrar todo
                        </button>
                    </div>
                )}

                {/* Row 2: Tools (scrollable on mobile) */}
                {isHost && (
                    <div className="flex items-center gap-2 px-3 pb-1.5 overflow-x-auto">
                        {/* Drawing tools */}
                        <div className="flex items-center gap-0.5 bg-[#3c4043] rounded-md p-0.5 flex-shrink-0">
                            <ToolBtn active={activeTool === 'select'} onClick={() => setActiveTool('select')} icon={<MousePointer2 className="w-3 h-3" />} tip="Seleccionar" />
                            <ToolBtn active={activeTool === 'pencil'} onClick={() => setActiveTool('pencil')} icon={<Pencil className="w-3 h-3" />} tip="Lápiz" />
                            <ToolBtn active={activeTool === 'eraser'} onClick={() => setActiveTool('eraser')} icon={<Eraser className="w-3 h-3" />} tip="Borrador" />
                            <div className="w-px h-3 bg-white/10 mx-0.5" />
                            <ToolBtn onClick={addRect} icon={<Square className="w-3 h-3" />} tip="Rectángulo" />
                            <ToolBtn onClick={addCircle} icon={<Circle className="w-3 h-3" />} tip="Círculo" />
                            <ToolBtn onClick={addText} icon={<Type className="w-3 h-3" />} tip="Texto" />
                        </div>

                        {/* Colors */}
                        <div className="flex items-center gap-1 flex-shrink-0">
                            {['#000000', '#ff4b2b', '#ff9f43', '#00d2d3', '#54a0ff', '#5f27cd'].map(c => (
                                <button
                                    key={c}
                                    onClick={() => setColor(c)}
                                    className={`w-4 h-4 rounded-full border-2 transition-transform hover:scale-125 ${color === c ? 'border-white scale-110' : 'border-transparent'}`}
                                    style={{ backgroundColor: c }}
                                />
                            ))}
                        </div>

                        {/* Stroke width */}
                        <input
                            type="range" min="1" max="20" step="1"
                            value={strokeWidth}
                            onChange={(e) => setStrokeWidth(parseInt(e.target.value))}
                            className="w-16 h-1 bg-white/10 rounded-lg appearance-none cursor-pointer accent-blue-500 flex-shrink-0"
                        />
                    </div>
                )}
            </div>

            {/* ── Canvas: host encaja en el hueco; espectador escala por ancho + scroll vertical con barra visible ── */}
            <div
                ref={canvasAreaRef}
                className="relative z-0 flex min-h-0 min-w-0 flex-1 flex-col bg-gray-100"
            >
                {isHost ? (
                    <div className="flex min-h-[11rem] flex-1 flex-col sm:min-h-[13rem]">
                        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:items-center lg:justify-center max-lg:overflow-y-auto max-lg:overscroll-y-contain max-lg:[-webkit-overflow-scrolling:touch]">
                            <div className="flex w-full flex-col items-center px-1 py-2 pb-4 lg:px-0 lg:py-0 lg:pb-0">
                                <div className="rounded-lg bg-white leading-none shadow-xl lg:max-h-full lg:max-w-full">
                                    <canvas ref={canvasRef} className="block max-w-full" />
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div
                        className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-scroll overscroll-y-contain pr-1 [scrollbar-gutter:stable] [scrollbar-width:thin] [scrollbar-color:rgba(100,116,139,0.85)_rgb(229,231,235)] touch-pan-y [&::-webkit-scrollbar]:w-2.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-500/85 [&::-webkit-scrollbar-thumb]:hover:bg-slate-600 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-gray-200/90"
                        title="Desplázate para ver toda la pizarra"
                    >
                        <div className="flex w-full flex-col items-center justify-start px-1 py-3 pb-8">
                            <div className="rounded-lg bg-white leading-none shadow-xl">
                                <canvas ref={canvasRef} className="block" />
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* ── Page Navigation Strip ───────────────────────────────── */}
            <div className="flex-shrink-0 relative z-20 flex items-center justify-between px-3 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom,0px))] bg-[#292a2d] border-t border-white/10">
                <div className="flex items-center gap-1 overflow-x-auto max-w-[55%]">
                    {pages.map((_, idx) => (
                        <button
                            key={idx}
                            onClick={() => goToPage(idx)}
                            className={`flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-bold transition-all flex-shrink-0 ${
                                idx === currentPage
                                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30'
                                    : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white'
                            }`}
                        >
                            <FileText className="w-2.5 h-2.5" />
                            {idx + 1}
                        </button>
                    ))}
                    {isHost && (
                        <button
                            onClick={addNewPage}
                            className="flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-white/5 text-green-400 hover:bg-green-600/20 hover:text-green-300 transition-all border border-dashed border-green-500/30 flex-shrink-0"
                            title="Nueva hoja"
                        >
                            <Plus className="w-2.5 h-2.5" /> Hoja
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-1.5">
                    <button
                        onClick={() => goToPage(Math.max(0, currentPage - 1))}
                        disabled={currentPage === 0}
                        className="p-1 rounded text-gray-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                        <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-[10px] text-gray-500 font-mono font-bold">
                        {currentPage + 1} / {totalPages}
                    </span>
                    <button
                        onClick={() => goToPage(Math.min(totalPages - 1, currentPage + 1))}
                        disabled={currentPage >= totalPages - 1}
                        className="p-1 rounded text-gray-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                        <ChevronRight className="w-4 h-4" />
                    </button>
                </div>
            </div>
        </div>
    );
}

// ── Small tool button ─────────────────────────────────────────────────────────
function ToolBtn({ active, onClick, icon, tip }: { active?: boolean; onClick: () => void; icon: React.ReactNode; tip: string }) {
    return (
        <button
            onClick={onClick}
            title={tip}
            className={`p-1.5 rounded transition-all ${active ? 'bg-blue-600 text-white shadow' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}
        >
            {icon}
        </button>
    );
}
