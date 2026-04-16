'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import {
    Pencil, Circle, Square, ArrowRight, Eraser, Trash2, X,
    Minus, Undo2, MousePointer2
} from 'lucide-react';
import { useRoomContext } from '@livekit/components-react';
import { RoomEvent } from 'livekit-client';

type Tool = 'pointer' | 'pencil' | 'circle' | 'rectangle' | 'arrow' | 'eraser';
type DrawAction = {
    tool: Tool;
    color: string;
    lineWidth: number;
    points?: { x: number; y: number }[];
    startX?: number;
    startY?: number;
    endX?: number;
    endY?: number;
};

const COLORS = [
    '#FF3B30', '#FF9500', '#FFCC00', '#34C759',
    '#007AFF', '#AF52DE', '#FF2D55', '#FFFFFF',
];

const LINE_WIDTHS = [2, 4, 6, 8];

interface AnnotationOverlayProps {
    isActive: boolean;
    onClose: () => void;
    isHost: boolean;
}

export function AnnotationOverlay({ isActive, onClose, isHost }: AnnotationOverlayProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const [activeTool, setActiveTool] = useState<Tool>('pencil');
    const [activeColor, setActiveColor] = useState('#FF3B30');
    const [lineWidth, setLineWidth] = useState(4);
    const [showColorPicker, setShowColorPicker] = useState(false);
    const [showWidthPicker, setShowWidthPicker] = useState(false);

    const isDrawingRef = useRef(false);
    const actionsRef = useRef<DrawAction[]>([]);
    const currentActionRef = useRef<DrawAction | null>(null);
    const [, forceUpdate] = useState(0);

    // LiveKit room for data channel sync
    let room: any = null;
    try { room = useRoomContext(); } catch { }

    // ═══ SYNC: Broadcast annotations to viewers via LiveKit Data Channel ═══
    const lastBroadcastTime = useRef(0);
    const broadcastTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

    const broadcastActions = useCallback((actions: DrawAction[], currentAction: DrawAction | null, force = false) => {
        if (!room || !isHost) return;

        const now = Date.now();
        const throttleMs = 100; // Broadcast every 100ms during drawing

        const sendData = () => {
            try {
                const data = JSON.stringify({ type: 'annotations', actions, current: currentAction });
                const encoder = new TextEncoder();
                // reliable: true — con false muchos viewers (móvil/Wi‑Fi) perdían trazos; payload sigue acotado por throttle.
                room.localParticipant.publishData(encoder.encode(data), { reliable: true });
                lastBroadcastTime.current = Date.now();
                if (broadcastTimeout.current) {
                    clearTimeout(broadcastTimeout.current);
                    broadcastTimeout.current = null;
                }
            } catch (e) { console.error('[Annotations] Broadcast error:', e); }
        };

        if (force || now - lastBroadcastTime.current > throttleMs) {
            sendData();
        } else if (!broadcastTimeout.current) {
            broadcastTimeout.current = setTimeout(sendData, throttleMs);
        }
    }, [room, isHost]);

    // Canvas ready tracking (used by both canvas init and data handler)
    const canvasReady = useRef(false);

    // ═══ SYNC: Receive annotations from host (viewer side) ═══
    useEffect(() => {
        if (!room) return;

        const handleData = (payload: Uint8Array, _participant?: unknown, _kind?: unknown) => {
            if (!payload?.length) return;
            try {
                const decoder = new TextDecoder();
                const data = JSON.parse(decoder.decode(payload));

                if (data.type === 'annotations') {
                    actionsRef.current = data.actions || [];
                    currentActionRef.current = data.current || null;
                    ensureCanvasReady();
                    redrawCanvas();
                    forceUpdate(n => n + 1);
                } else if (data.type === 'request_annotations' && isHost) {
                    // Host: send current state to the requester
                    broadcastActions(actionsRef.current, currentActionRef.current, true);
                }
            } catch { }
        };

        room.on(RoomEvent.DataReceived, handleData);

        // If viewer: request initial state once joined
        if (!isHost) {
            const data = JSON.stringify({ type: 'request_annotations' });
            const encoder = new TextEncoder();
            setTimeout(() => {
                room.localParticipant.publishData(encoder.encode(data), { reliable: true });
            }, 1000);
        }

        return () => { room.off(RoomEvent.DataReceived, handleData); };
    }, [room, isHost, broadcastActions]);

    // Always init canvas so annotations persist
    useEffect(() => {

        const syncCanvasSize = () => {
            const canvas = canvasRef.current;
            const container = containerRef.current;
            if (!canvas || !container) return;

            const rect = container.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) return;

            const dpr = window.devicePixelRatio || 1;
            canvas.width = rect.width * dpr;
            canvas.height = rect.height * dpr;
            canvas.style.width = rect.width + 'px';
            canvas.style.height = rect.height + 'px';

            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.scale(dpr, dpr);
                redrawCanvas();
            }
            canvasReady.current = true;
        };

        requestAnimationFrame(syncCanvasSize);

        const container = containerRef.current;
        if (container) {
            const observer = new ResizeObserver(syncCanvasSize);
            observer.observe(container);
            return () => observer.disconnect();
        }
    }, [isActive, isHost]);

    // Re-init canvas for viewer when it first receives data and canvas wasn't ready
    const ensureCanvasReady = useCallback(() => {
        if (canvasReady.current) return;
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) return;
        const rect = container.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        const dpr = window.devicePixelRatio || 1;
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        canvas.style.width = rect.width + 'px';
        canvas.style.height = rect.height + 'px';
        const ctx = canvas.getContext('2d');
        if (ctx) ctx.scale(dpr, dpr);
        canvasReady.current = true;
    }, []);

    const redrawCanvas = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const dpr = window.devicePixelRatio || 1;
        const w = canvas.width / dpr;
        const h = canvas.height / dpr;

        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const allActions = [...actionsRef.current];
        if (currentActionRef.current) allActions.push(currentActionRef.current);

        for (const action of allActions) {
            ctx.globalCompositeOperation = action.tool === 'eraser' ? 'destination-out' : 'source-over';
            ctx.strokeStyle = action.color;
            ctx.fillStyle = action.color;
            // Larger eraser for better usability
            ctx.lineWidth = action.tool === 'eraser' ? action.lineWidth * 8 : action.lineWidth;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.globalAlpha = 1;

            switch (action.tool) {
                case 'pencil':
                case 'eraser':
                    if (action.points && action.points.length > 0) {
                        ctx.beginPath();
                        ctx.moveTo(action.points[0].x, action.points[0].y);
                        for (let i = 1; i < action.points.length; i++) {
                            const prev = action.points[i - 1];
                            const curr = action.points[i];
                            const mx = (prev.x + curr.x) / 2;
                            const my = (prev.y + curr.y) / 2;
                            ctx.quadraticCurveTo(prev.x, prev.y, mx, my);
                        }
                        const last = action.points[action.points.length - 1];
                        ctx.lineTo(last.x, last.y);
                        ctx.stroke();
                    }
                    break;

                case 'circle':
                    if (action.startX != null && action.endX != null && action.startY != null && action.endY != null) {
                        const cx = (action.startX + action.endX) / 2;
                        const cy = (action.startY + action.endY) / 2;
                        const rx = Math.abs(action.endX - action.startX) / 2;
                        const ry = Math.abs(action.endY - action.startY) / 2;
                        if (rx > 0 && ry > 0) {
                            ctx.beginPath();
                            ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
                            ctx.stroke();
                        }
                    }
                    break;

                case 'rectangle':
                    if (action.startX != null && action.endX != null && action.startY != null && action.endY != null) {
                        ctx.beginPath();
                        ctx.rect(action.startX, action.startY, action.endX - action.startX, action.endY - action.startY);
                        ctx.stroke();
                    }
                    break;

                case 'arrow':
                    if (action.startX != null && action.endX != null && action.startY != null && action.endY != null) {
                        const sx = action.startX, sy = action.startY;
                        const ex = action.endX, ey = action.endY;
                        const angle = Math.atan2(ey - sy, ex - sx);
                        const headLen = Math.min(20, Math.hypot(ex - sx, ey - sy) * 0.3);

                        ctx.beginPath();
                        ctx.moveTo(sx, sy);
                        ctx.lineTo(ex, ey);
                        ctx.stroke();

                        ctx.beginPath();
                        ctx.moveTo(ex, ey);
                        ctx.lineTo(ex - headLen * Math.cos(angle - Math.PI / 6), ey - headLen * Math.sin(angle - Math.PI / 6));
                        ctx.moveTo(ex, ey);
                        ctx.lineTo(ex - headLen * Math.cos(angle + Math.PI / 6), ey - headLen * Math.sin(angle + Math.PI / 6));
                        ctx.stroke();
                    }
                    break;
            }
        }

        ctx.globalCompositeOperation = 'source-over';
        ctx.restore();
    }, []);

    const getPos = useCallback((e: React.MouseEvent | React.TouchEvent) => {
        const canvas = canvasRef.current;
        if (!canvas) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();
        if ('touches' in e && e.touches.length > 0) {
            return {
                x: e.touches[0].clientX - rect.left,
                y: e.touches[0].clientY - rect.top,
            };
        }
        if ('clientX' in e) {
            return { x: e.clientX - rect.left, y: e.clientY - rect.top };
        }
        return { x: 0, y: 0 };
    }, []);

    const handleStart = useCallback((e: React.MouseEvent | React.TouchEvent) => {
        if (activeTool === 'pointer') return;
        e.preventDefault();
        e.stopPropagation();
        const pos = getPos(e);
        isDrawingRef.current = true;

        if (activeTool === 'pencil' || activeTool === 'eraser') {
            currentActionRef.current = { tool: activeTool, color: activeColor, lineWidth, points: [pos] };
        } else {
            currentActionRef.current = { tool: activeTool, color: activeColor, lineWidth, startX: pos.x, startY: pos.y, endX: pos.x, endY: pos.y };
        }
        redrawCanvas();
    }, [activeTool, activeColor, lineWidth, getPos, redrawCanvas]);

    const handleMove = useCallback((e: React.MouseEvent | React.TouchEvent) => {
        if (!isDrawingRef.current || !currentActionRef.current || activeTool === 'pointer') return;
        e.preventDefault();
        e.stopPropagation();
        const pos = getPos(e);

        if (activeTool === 'pencil' || activeTool === 'eraser') {
            currentActionRef.current = { ...currentActionRef.current, points: [...(currentActionRef.current.points || []), pos] };
        } else {
            currentActionRef.current = { ...currentActionRef.current, endX: pos.x, endY: pos.y };
        }
        redrawCanvas();
        // Broadcast in-progress drawing to viewers (throttled via LOSSY)
        broadcastActions(actionsRef.current, currentActionRef.current);
    }, [activeTool, getPos, redrawCanvas, broadcastActions]);

    const handleEnd = useCallback(() => {
        if (!isDrawingRef.current || !currentActionRef.current) return;
        isDrawingRef.current = false;
        actionsRef.current = [...actionsRef.current, currentActionRef.current];
        currentActionRef.current = null;
        redrawCanvas();
        forceUpdate(n => n + 1);
        // Broadcast final state (forced)
        broadcastActions(actionsRef.current, null, true);
    }, [redrawCanvas, broadcastActions]);

    const undo = useCallback(() => {
        actionsRef.current = actionsRef.current.slice(0, -1);
        currentActionRef.current = null;
        redrawCanvas();
        forceUpdate(n => n + 1);
        broadcastActions(actionsRef.current, null, true);
    }, [redrawCanvas, broadcastActions]);

    const clearAll = useCallback(() => {
        actionsRef.current = [];
        currentActionRef.current = null;
        redrawCanvas();
        forceUpdate(n => n + 1);
        broadcastActions([], null, true);
    }, [redrawCanvas, broadcastActions]);

    // Host: ALWAYS show the canvas so annotations persist even when toolbar is closed
    // Viewer: ALWAYS show canvas to receive annotations from host
    const showCanvas = true;
    const showToolbar = isHost && isActive;

    if (!showCanvas) return null;

    const tools: { id: Tool; icon: React.ReactNode; label: string }[] = [
        { id: 'pointer', icon: <MousePointer2 className="w-4 h-4" />, label: 'Puntero' },
        { id: 'pencil', icon: <Pencil className="w-4 h-4" />, label: 'Lápiz' },
        { id: 'circle', icon: <Circle className="w-4 h-4" />, label: 'Círculo' },
        { id: 'rectangle', icon: <Square className="w-4 h-4" />, label: 'Rectángulo' },
        { id: 'arrow', icon: <ArrowRight className="w-4 h-4" />, label: 'Flecha' },
        { id: 'eraser', icon: <Eraser className="w-4 h-4" />, label: 'Borrador' },
    ];

    return (
        <div
            ref={containerRef}
            className="absolute inset-0 z-[60]"
            style={{ pointerEvents: (isActive && isHost && activeTool !== 'pointer') ? 'auto' : 'none' }}
        >
            {/* Drawing Canvas */}
            <canvas
                ref={canvasRef}
                className="absolute inset-0 touch-none"
                style={{
                    cursor: !isHost ? 'default' : activeTool === 'pointer' ? 'default' : activeTool === 'eraser' ? 'cell' : 'crosshair',
                    pointerEvents: (isActive && isHost && activeTool !== 'pointer') ? 'auto' : 'none',
                }}
                onMouseDown={isHost ? handleStart : undefined}
                onMouseMove={isHost ? handleMove : undefined}
                onMouseUp={isHost ? handleEnd : undefined}
                onMouseLeave={isHost ? handleEnd : undefined}
                onTouchStart={isHost ? handleStart : undefined}
                onTouchMove={isHost ? handleMove : undefined}
                onTouchEnd={isHost ? handleEnd : undefined}
            />

            {/* Floating Annotation Toolbar — host only */}
            {showToolbar && (
                <div
                    className="absolute bottom-20 left-1/2 -translate-x-1/2 z-[70] flex items-center gap-1.5 bg-black/90 backdrop-blur-2xl rounded-2xl px-3 py-2.5 shadow-[0_20px_50px_rgba(0,0,0,0.5)] border border-white/15"
                    style={{ pointerEvents: 'auto' }}
                >
                    {tools.map(t => (
                        <button
                            key={t.id}
                            onClick={() => setActiveTool(t.id)}
                            className={`p-2 rounded-xl transition-all ${activeTool === t.id
                                ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/30 scale-105'
                                : 'text-white/60 hover:text-white hover:bg-white/10'
                                }`}
                            title={t.label}
                        >
                            {t.icon}
                        </button>
                    ))}

                    <div className="w-px h-6 bg-white/20 mx-1" />

                    <div className="relative">
                        <button
                            onClick={() => { setShowColorPicker(!showColorPicker); setShowWidthPicker(false); }}
                            className="p-1.5 rounded-xl hover:bg-white/10 transition-all"
                            title="Color"
                        >
                            <div className="w-5 h-5 rounded-full border-2 border-white/30" style={{ backgroundColor: activeColor }} />
                        </button>
                        {showColorPicker && (
                            <div className="absolute bottom-full mb-3 left-1/2 -translate-x-1/2 bg-black/90 backdrop-blur-xl rounded-2xl p-2 shadow-2xl border border-white/10 flex gap-1.5">
                                {COLORS.map(c => (
                                    <button
                                        key={c}
                                        onClick={() => { setActiveColor(c); setShowColorPicker(false); }}
                                        className={`w-7 h-7 rounded-full transition-all hover:scale-110 ${activeColor === c ? 'ring-2 ring-white ring-offset-2 ring-offset-black scale-110' : ''}`}
                                        style={{ backgroundColor: c }}
                                    />
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="relative">
                        <button
                            onClick={() => { setShowWidthPicker(!showWidthPicker); setShowColorPicker(false); }}
                            className="p-2 rounded-xl text-white/60 hover:text-white hover:bg-white/10 transition-all"
                            title="Grosor"
                        >
                            <Minus className="w-4 h-4" />
                        </button>
                        {showWidthPicker && (
                            <div className="absolute bottom-full mb-3 left-1/2 -translate-x-1/2 bg-black/90 backdrop-blur-xl rounded-2xl p-2 shadow-2xl border border-white/10 flex gap-2 items-center">
                                {LINE_WIDTHS.map(w => (
                                    <button
                                        key={w}
                                        onClick={() => { setLineWidth(w); setShowWidthPicker(false); }}
                                        className={`flex items-center justify-center w-8 h-8 rounded-xl transition-all ${lineWidth === w ? 'bg-blue-500/30 ring-1 ring-blue-400' : 'hover:bg-white/10'}`}
                                    >
                                        <div className="rounded-full bg-white" style={{ width: w * 2, height: w * 2 }} />
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="w-px h-6 bg-white/20 mx-1" />

                    <button
                        onClick={undo}
                        disabled={actionsRef.current.length === 0}
                        className="p-2 rounded-xl text-white/60 hover:text-white hover:bg-white/10 transition-all disabled:opacity-30"
                        title="Deshacer"
                    >
                        <Undo2 className="w-4 h-4" />
                    </button>

                    <button
                        onClick={clearAll}
                        disabled={actionsRef.current.length === 0}
                        className="p-2 rounded-xl text-white/60 hover:text-red-400 hover:bg-red-500/10 transition-all disabled:opacity-30"
                        title="Borrar todo"
                    >
                        <Trash2 className="w-4 h-4" />
                    </button>

                    <button
                        onClick={onClose}
                        className="p-2 rounded-xl text-white/60 hover:text-white hover:bg-white/10 transition-all"
                        title="Cerrar anotaciones"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}
        </div>
    );
}
