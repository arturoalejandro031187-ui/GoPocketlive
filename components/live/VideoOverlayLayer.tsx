'use client';

import { useEffect, useRef, useState } from 'react';
import type { VideoOverlayItem } from '@/lib/video-overlay-types';

type DragMode = 'move' | 'resize' | null;

type Props = {
    overlays: VideoOverlayItem[];
    editable: boolean;
    onChange?: (next: VideoOverlayItem[]) => void;
    className?: string;
};

function clamp(n: number, min: number, max: number) {
    return Math.min(max, Math.max(min, n));
}

/**
 * Capa absoluta sobre el video: PNG en %, arrastrables y redimensionables (host).
 * Usa refs para onChange/overlays y deps mínimas en el effect, para que el arrastre no se corte al re-renderizar el padre.
 */
export function VideoOverlayLayer({ overlays, editable, onChange, className }: Props) {
    const containerRef = useRef<HTMLDivElement>(null);
    const overlaysRef = useRef(overlays);
    overlaysRef.current = overlays;
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;

    const [mode, setMode] = useState<DragMode>(null);

    const activeIdRef = useRef<string | null>(null);
    const startRef = useRef<{
        clientX: number;
        clientY: number;
        item: VideoOverlayItem;
    } | null>(null);

    const applyPatch = (id: string, patch: Partial<VideoOverlayItem>) => {
        const fn = onChangeRef.current;
        if (!fn) return;
        fn(overlaysRef.current.map((o) => (o.id === id ? { ...o, ...patch } : o)));
    };

    useEffect(() => {
        if (!editable || !mode || !onChangeRef.current || !startRef.current || !activeIdRef.current) return;

        const id = activeIdRef.current;
        const start = startRef.current;
        const dragMode = mode;

        const onMove = (clientX: number, clientY: number) => {
            const el = containerRef.current;
            if (!el) return;
            const rect = el.getBoundingClientRect();
            const rw = rect.width || 1;
            const rh = rect.height || 1;
            const dx = ((clientX - start.clientX) / rw) * 100;
            const dy = ((clientY - start.clientY) / rh) * 100;

            if (dragMode === 'move') {
                const nx = clamp(start.item.x + dx, 0, 100 - start.item.w);
                const ny = clamp(start.item.y + dy, 0, 100 - start.item.h);
                applyPatch(id, { x: nx, y: ny });
            } else if (dragMode === 'resize') {
                const nw = clamp(start.item.w + dx, 8, 100 - start.item.x);
                const nh = clamp(start.item.h + dy, 8, 100 - start.item.y);
                applyPatch(id, { w: nw, h: nh });
            }
        };

        const mm = (e: MouseEvent) => {
            e.preventDefault();
            onMove(e.clientX, e.clientY);
        };
        const mu = () => {
            setMode(null);
            activeIdRef.current = null;
            startRef.current = null;
        };
        const tm = (e: TouchEvent) => {
            if (e.touches.length !== 1) return;
            e.preventDefault();
            onMove(e.touches[0].clientX, e.touches[0].clientY);
        };
        const touchend = () => mu();

        window.addEventListener('mousemove', mm, { capture: true });
        window.addEventListener('mouseup', mu, { capture: true });
        window.addEventListener('touchmove', tm, { passive: false, capture: true });
        window.addEventListener('touchend', touchend, { capture: true });
        window.addEventListener('touchcancel', touchend, { capture: true });

        return () => {
            window.removeEventListener('mousemove', mm, { capture: true });
            window.removeEventListener('mouseup', mu, { capture: true });
            window.removeEventListener('touchmove', tm, { capture: true });
            window.removeEventListener('touchend', touchend, { capture: true });
            window.removeEventListener('touchcancel', touchend, { capture: true });
        };
    }, [editable, mode]);

    const beginMove = (e: React.MouseEvent | React.TouchEvent, item: VideoOverlayItem) => {
        if (!editable || !onChangeRef.current) return;
        e.stopPropagation();
        e.preventDefault();
        const clientX = 'touches' in e && e.touches[0] ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
        const clientY = 'touches' in e && e.touches[0] ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
        activeIdRef.current = item.id;
        startRef.current = { clientX, clientY, item: { ...item } };
        setMode('move');
    };

    const beginResize = (e: React.MouseEvent | React.TouchEvent, item: VideoOverlayItem) => {
        if (!editable || !onChangeRef.current) return;
        e.stopPropagation();
        e.preventDefault();
        const clientX = 'touches' in e && e.touches[0] ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
        const clientY = 'touches' in e && e.touches[0] ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
        activeIdRef.current = item.id;
        startRef.current = { clientX, clientY, item: { ...item } };
        setMode('resize');
    };

    if (!overlays.length) return null;

    return (
        <div
            ref={containerRef}
            className={`pointer-events-none absolute inset-0 z-[25] ${className ?? ''}`}
            aria-hidden={!editable}
        >
            {overlays.map((item, idx) => (
                <div
                    key={item.id}
                    className={`absolute ${editable ? 'pointer-events-auto' : 'pointer-events-none'}`}
                    style={{
                        left: `${item.x}%`,
                        top: `${item.y}%`,
                        width: `${item.w}%`,
                        height: `${item.h}%`,
                        zIndex: 20 + idx,
                        touchAction: editable ? 'none' : undefined,
                    }}
                >
                    <div
                        className={`relative h-full w-full cursor-move overflow-hidden ${editable ? 'ring-2 ring-orange-500/50 ring-offset-0 ring-offset-black/20' : ''}`}
                        onMouseDown={(e) => beginMove(e, item)}
                        onTouchStart={(e) => beginMove(e, item)}
                        role="presentation"
                    >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={item.url} alt="" className="h-full w-full object-contain select-none" draggable={false} />
                    </div>
                    {editable && (
                        <button
                            type="button"
                            className="absolute bottom-0 right-0 z-10 min-h-[44px] min-w-[44px] -translate-x-1 -translate-y-1 cursor-nwse-resize touch-manipulation rounded-sm border border-white/40 bg-orange-600/95 p-0 shadow-md sm:min-h-[28px] sm:min-w-[28px] sm:translate-x-0 sm:translate-y-0"
                            aria-label="Redimensionar overlay"
                            onMouseDown={(e) => beginResize(e, item)}
                            onTouchStart={(e) => beginResize(e, item)}
                        />
                    )}
                </div>
            ))}
        </div>
    );
}
