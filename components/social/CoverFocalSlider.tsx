'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase/client';

type Props = {
    valueX: number;
    valueY: number;
    token: string;
    /** Tras guardar en servidor (solo si persistToServer !== false) */
    onSaved?: (x: number, y: number) => void;
    onClose?: () => void;
    className?: string;
    /** Por defecto guarda en /api/social/profile-cover. false = solo vista previa (p. ej. portada de comunidad). */
    persistToServer?: boolean;
    /** Vista previa inmediata: actualiza object-position en el padre mientras mueves barras o atajos. */
    onPreview?: (x: number, y: number) => void;
    /** Cuando persistToServer es false, recibe los valores al mover / soltar. */
    onFocalChange?: (x: number, y: number) => void;
    /** Si se define, el encuadre se persiste con PATCH /api/business-profiles/{id} (portada de empresa). */
    businessProfileId?: string | null;
};

function clamp01(v: unknown) {
    const n = typeof v === 'number' ? v : Number(v);
    if (!Number.isFinite(n)) return 0.5;
    return Math.min(1, Math.max(0, n));
}

const DEBOUNCE_MS = 400;

/**
 * Control de encuadre horizontal y vertical de la portada (object-fit: cover + object-position).
 * — Vista previa inmediata vía onPreview (sin depender de que el padre estabilice callbacks).
 * — Si las props repiten el último (x,y) enviado por preview, no reescribir el estado local (eco del padre).
 * — persistRef: el flush al desmontar no depende de la identidad de `persist` (onSaved cambiaba cada render).
 */
export function CoverFocalSlider({
    valueX,
    valueY,
    token,
    onSaved,
    onClose,
    className = '',
    persistToServer = true,
    onPreview,
    onFocalChange,
    businessProfileId = null,
}: Props) {
    const [localX, setLocalX] = useState(() => clamp01(valueX));
    const [localY, setLocalY] = useState(() => clamp01(valueY));
    const [saving, setSaving] = useState(false);

    const xRef = useRef(clamp01(valueX));
    const yRef = useRef(clamp01(valueY));
    const tRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    /** Si las props reflejan exactamente el último preview emitido, no pisar estado local (evita carrera con props viejas). */
    const lastPreviewEmittedRef = useRef<{ x: number; y: number } | null>(null);

    const onSavedRef = useRef(onSaved);
    onSavedRef.current = onSaved;
    const onFocalChangeRef = useRef(onFocalChange);
    onFocalChangeRef.current = onFocalChange;
    const onPreviewRef = useRef(onPreview);
    onPreviewRef.current = onPreview;

    const persistRef = useRef(async (_x: number, _y: number) => {});

    persistRef.current = async (x: number, y: number) => {
        if (persistToServer === false) {
            onFocalChangeRef.current?.(x, y);
            return;
        }
        setSaving(true);
        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const currentToken = sessionData?.session?.access_token || token;

            const bpId = typeof businessProfileId === 'string' ? businessProfileId.trim() : '';
            const res = bpId
                ? await fetch(`/api/business-profiles/${encodeURIComponent(bpId)}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json', authorization: `Bearer ${currentToken}` },
                      body: JSON.stringify({ cover_focal_x: x, cover_focal_y: y }),
                  })
                : await fetch('/api/social/profile-cover', {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json', authorization: `Bearer ${currentToken}` },
                      body: JSON.stringify({ cover_focal_x: x, cover_focal_y: y }),
                  });
            if (res.status === 401) {
                alert(
                    'Tu sesión expiró (JWT). Cierra sesión y vuelve a entrar para guardar el encuadre de la portada.'
                );
                return;
            }
            if (res.ok) onSavedRef.current?.(x, y);
        } finally {
            setSaving(false);
        }
    };

    useEffect(() => {
        const x = clamp01(valueX);
        const y = clamp01(valueY);
        const le = lastPreviewEmittedRef.current;
        if (le != null) {
            const echoed =
                Math.abs(le.x - x) < 1e-5 &&
                Math.abs(le.y - y) < 1e-5;
            if (echoed) {
                lastPreviewEmittedRef.current = null;
                return;
            }
        }
        lastPreviewEmittedRef.current = null;
        setLocalX(x);
        setLocalY(y);
        xRef.current = x;
        yRef.current = y;
    }, [valueX, valueY]);

    const emitPreview = useCallback((nextX: number, nextY: number) => {
        lastPreviewEmittedRef.current = { x: nextX, y: nextY };
        onPreviewRef.current?.(nextX, nextY);
    }, []);

    const clearDebounce = useCallback(() => {
        if (tRef.current) {
            clearTimeout(tRef.current);
            tRef.current = null;
        }
    }, []);

    const scheduleSave = useCallback(
        (nextX: number, nextY: number) => {
            xRef.current = nextX;
            yRef.current = nextY;
            setLocalX(nextX);
            setLocalY(nextY);
            emitPreview(nextX, nextY);
            clearDebounce();
            tRef.current = setTimeout(() => {
                tRef.current = null;
                void persistRef.current(nextX, nextY);
            }, DEBOUNCE_MS);
        },
        [clearDebounce, emitPreview]
    );

    const saveNow = useCallback(
        (nextX: number, nextY: number) => {
            clearDebounce();
            xRef.current = nextX;
            yRef.current = nextY;
            setLocalX(nextX);
            setLocalY(nextY);
            emitPreview(nextX, nextY);
            void persistRef.current(nextX, nextY);
        },
        [clearDebounce, emitPreview]
    );

    useEffect(() => {
        return () => {
            if (tRef.current) {
                clearTimeout(tRef.current);
                tRef.current = null;
                void persistRef.current(xRef.current, yRef.current);
            }
        };
    }, []);

    return (
        <div
            data-gp-cover-slider="v4-echo-sync"
            className={`rounded-lg bg-black/45 backdrop-blur-md border border-white/15 px-2 py-1.5 shadow-lg ${className}`}
        >
            <div className="flex items-center justify-between gap-1.5 mb-0.5">
                <p className="text-[8px] font-bold text-white/95 uppercase tracking-wide leading-tight">
                    Encuadre portada
                </p>
                {saving ? (
                    <span className="text-[8px] text-white/60 font-medium" aria-live="polite">
                        Guardando…
                    </span>
                ) : null}
            </div>
            <p className="text-[8px] text-white/70 mb-1.5 leading-snug">
                <strong className="text-white/90">Clic y arrastra</strong> sobre la foto o usa barras.{' '}
                <span className="block mt-0.5 opacity-90">
                    Si la imagen tiene casi la misma forma que la banda (muy panorámica 3:1), puede casi no moverse en
                    horizontal o en vertical: no hay “margen” para recortar en ese eje. Fotos más altas o cuadradas suelen
                    encuadrarse mejor.
                </span>
            </p>

            <p className="text-[8px] font-semibold text-white/50 uppercase tracking-wider mb-0.5">Horizontal</p>
            <div className="flex items-center gap-1.5 mb-2 min-h-[28px] py-0.5">
                <span className="text-[8px] text-white/80 w-8 shrink-0">Izq.</span>
                <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={localX}
                    aria-label="Encuadre horizontal de la portada"
                    onInput={(e) => scheduleSave(Number((e.target as HTMLInputElement).value), yRef.current)}
                    onChange={(e) => scheduleSave(Number(e.target.value), yRef.current)}
                    onPointerUp={() => saveNow(xRef.current, yRef.current)}
                    onPointerCancel={() => saveNow(xRef.current, yRef.current)}
                    onTouchEnd={() => saveNow(xRef.current, yRef.current)}
                    className="gp-cover-focal-range min-w-0 flex-1 h-2 min-h-[28px] max-h-[28px] accent-pink-400 cursor-pointer touch-manipulation [-webkit-tap-highlight-color:transparent]"
                />
                <span className="text-[8px] text-white/80 w-8 shrink-0 text-right">Der.</span>
            </div>

            <p className="text-[8px] font-semibold text-white/50 uppercase tracking-wider mb-0.5">Vertical</p>
            <div className="flex items-center gap-1.5 mb-2 min-h-[28px] py-0.5">
                <span className="text-[8px] text-white/80 w-8 shrink-0">Arr.</span>
                <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={localY}
                    aria-label="Encuadre vertical de la portada"
                    onInput={(e) => scheduleSave(xRef.current, Number((e.target as HTMLInputElement).value))}
                    onChange={(e) => scheduleSave(xRef.current, Number(e.target.value))}
                    onPointerUp={() => saveNow(xRef.current, yRef.current)}
                    onPointerCancel={() => saveNow(xRef.current, yRef.current)}
                    onTouchEnd={() => saveNow(xRef.current, yRef.current)}
                    className="gp-cover-focal-range min-w-0 flex-1 h-2 min-h-[28px] max-h-[28px] accent-pink-400 cursor-pointer touch-manipulation [-webkit-tap-highlight-color:transparent]"
                />
                <span className="text-[8px] text-white/80 w-8 shrink-0 text-right">Aba.</span>
            </div>

            <p className="text-[8px] font-semibold text-white/50 uppercase tracking-wider mb-0.5">Atajos</p>
            <div className="grid grid-cols-3 gap-1 mb-1">
                {[
                    { x: 0.12, y: 0.5, label: 'Izq', id: 'h-izq' },
                    { x: 0.5, y: 0.5, label: 'Centro', id: 'h-cen' },
                    { x: 0.88, y: 0.5, label: 'Der', id: 'h-der' },
                ].map(({ x, y, label, id }) => (
                    <button
                        key={id}
                        type="button"
                        onClick={() => saveNow(x, y)}
                        className="text-[8px] font-semibold min-h-[28px] px-1.5 py-1 rounded-md bg-white/15 text-white hover:bg-white/25 active:scale-[0.98] transition-colors touch-manipulation [-webkit-tap-highlight-color:transparent]"
                    >
                        {label}
                    </button>
                ))}
            </div>
            <div className="grid grid-cols-3 gap-1">
                {[
                    { x: 0.5, y: 0.12, label: 'Arriba', id: 'v-arr' },
                    { x: 0.5, y: 0.5, label: 'Centro', id: 'v-cen' },
                    { x: 0.5, y: 0.88, label: 'Abajo', id: 'v-aba' },
                ].map(({ x, y, label, id }) => (
                    <button
                        key={id}
                        type="button"
                        onClick={() => saveNow(x, y)}
                        className="text-[8px] font-semibold min-h-[28px] px-1.5 py-1 rounded-md bg-white/15 text-white hover:bg-white/25 active:scale-[0.98] transition-colors touch-manipulation [-webkit-tap-highlight-color:transparent]"
                    >
                        {label}
                    </button>
                ))}
            </div>

            <div className="mt-2">
                <button
                    type="button"
                    onClick={() => {
                        saveNow(xRef.current, yRef.current);
                        onClose?.();
                    }}
                    className="w-full min-h-[34px] bg-[#E91E63] hover:bg-pink-700 active:scale-[0.98] text-white text-[10px] font-bold py-1.5 rounded-lg transition-all shadow-md touch-manipulation [-webkit-tap-highlight-color:transparent]"
                >
                    Aceptar encuadre
                </button>
            </div>
        </div>
    );
}
