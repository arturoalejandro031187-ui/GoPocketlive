'use client';

import { useRef } from 'react';

function clamp01(n: number) {
    return Math.min(1, Math.max(0, n));
}

/** Cuánto se mueve el punto focal por cada pixel de arrastre (relativo al ancho/alto del banner). */
const SENSITIVITY = 1.12;
const MIN_DRAG_PX = 4;

type Props = {
    enabled: boolean;
    focalX: number;
    focalY: number;
    /** Vista previa en vivo (actualiza object-position). */
    onLive: (x: number, y: number) => void;
    /** Un solo guardado al soltar (misma API que los sliders). */
    onCommit: (x: number, y: number) => void | Promise<void>;
};

/**
 * Capa invisible sobre la portada: arrastrar con el dedo o ratón desplaza el encuadre (object-position).
 * Izquierda/derecha y arriba/abajo a la vez. Los controles del panel quedan por encima (z-index mayor).
 */
export function CoverPanOverlay({ enabled, focalX, focalY, onLive, onCommit }: Props) {
    const dragRef = useRef<{ px: number; py: number; fx: number; fy: number } | null>(null);

    if (!enabled) return null;

    return (
        <div
            role="presentation"
            aria-label="Arrastra para encuadrar la portada"
            className="absolute inset-0 z-[5] touch-none cursor-grab active:cursor-grabbing select-none"
            onPointerDown={(e) => {
                if (e.button !== 0) return;
                (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                dragRef.current = { px: e.clientX, py: e.clientY, fx: focalX, fy: focalY };
            }}
            onPointerMove={(e) => {
                const d = dragRef.current;
                if (!d) return;
                const el = e.currentTarget as HTMLDivElement;
                const r = el.getBoundingClientRect();
                const dx = e.clientX - d.px;
                const dy = e.clientY - d.py;
                const nx = clamp01(d.fx - (SENSITIVITY * dx) / Math.max(r.width, 1));
                const ny = clamp01(d.fy - (SENSITIVITY * dy) / Math.max(r.height, 1));
                onLive(nx, ny);
            }}
            onPointerUp={(e) => {
                const el = e.currentTarget as HTMLDivElement;
                try {
                    el.releasePointerCapture(e.pointerId);
                } catch {
                    /* noop */
                }
                const d = dragRef.current;
                dragRef.current = null;
                if (!d) return;
                const r = el.getBoundingClientRect();
                const dx = e.clientX - d.px;
                const dy = e.clientY - d.py;
                if (Math.abs(dx) < MIN_DRAG_PX && Math.abs(dy) < MIN_DRAG_PX) return;
                const nx = clamp01(d.fx - (SENSITIVITY * dx) / Math.max(r.width, 1));
                const ny = clamp01(d.fy - (SENSITIVITY * dy) / Math.max(r.height, 1));
                void onCommit(nx, ny);
            }}
            onPointerCancel={(e) => {
                const el = e.currentTarget as HTMLDivElement;
                try {
                    el.releasePointerCapture(e.pointerId);
                } catch {
                    /* noop */
                }
                dragRef.current = null;
            }}
        />
    );
}
