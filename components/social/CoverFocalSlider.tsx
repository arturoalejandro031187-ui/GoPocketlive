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
    /** Cuando persistToServer es false, recibe los valores al mover / soltar. */
    onFocalChange?: (x: number, y: number) => void;
};

function clamp01(v: unknown) {
    const n = typeof v === 'number' ? v : Number(v);
    if (!Number.isFinite(n)) return 0.5;
    return Math.min(1, Math.max(0, n));
}

const DEBOUNCE_MS = 400;

/**
 * Control de encuadre horizontal y vertical de la portada (object-fit: cover + object-position).
 * — Debounce mientras arrastras; guarda al soltar el dedo/ratón.
 * — Al desmontar, envía el último valor si aún no se había guardado.
 */
export function CoverFocalSlider({
    valueX,
    valueY,
    token,
    onSaved,
    onClose,
    className = '',
    persistToServer = true,
    onFocalChange,
}: Props) {
    const [localX, setLocalX] = useState(() => clamp01(valueX));
    const [localY, setLocalY] = useState(() => clamp01(valueY));
    const [saving, setSaving] = useState(false);

    const xRef = useRef(clamp01(valueX));
    const yRef = useRef(clamp01(valueY));
    const tRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        const x = clamp01(valueX);
        const y = clamp01(valueY);
        setLocalX(x);
        setLocalY(y);
        xRef.current = x;
        yRef.current = y;
    }, [valueX, valueY]);

    const persist = useCallback(
        async (x: number, y: number) => {
            if (persistToServer === false) {
                onFocalChange?.(x, y);
                return;
            }
            setSaving(true);
            try {
                const { data: sessionData } = await supabase.auth.getSession();
                const currentToken = sessionData?.session?.access_token || token;

                const res = await fetch('/api/social/profile-cover', {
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
                if (res.ok) onSaved?.(x, y);
            } finally {
                setSaving(false);
            }
        },
        [token, onSaved, persistToServer, onFocalChange]
    );

    const clearDebounce = useCallback(() => {
        if (tRef.current) {
            clearTimeout(tRef.current);
            tRef.current = null;
        }
    }, []);

    /** Mientras arrastras: actualiza UI y programa guardado. */
    const scheduleSave = useCallback(
        (nextX: number, nextY: number) => {
            xRef.current = nextX;
            yRef.current = nextY;
            setLocalX(nextX);
            setLocalY(nextY);
            clearDebounce();
            tRef.current = setTimeout(() => {
                tRef.current = null;
                void persist(nextX, nextY);
            }, DEBOUNCE_MS);
        },
        [clearDebounce, persist]
    );

    /** Guardado inmediato (presets o al soltar slider). */
    const saveNow = useCallback(
        (nextX: number, nextY: number) => {
            clearDebounce();
            xRef.current = nextX;
            yRef.current = nextY;
            setLocalX(nextX);
            setLocalY(nextY);
            void persist(nextX, nextY);
        },
        [clearDebounce, persist]
    );

    useEffect(() => {
        return () => {
            if (tRef.current) {
                clearTimeout(tRef.current);
                tRef.current = null;
                void persist(xRef.current, yRef.current);
            }
        };
    }, [persist]);

    return (
        <div className={`rounded-xl bg-black/45 backdrop-blur-md border border-white/15 px-3 py-2 shadow-lg ${className}`}>
            <div className="flex items-center justify-between gap-2 mb-1">
                <p className="text-[10px] font-bold text-white/95 uppercase tracking-wide">Encuadre de la portada</p>
                {saving ? (
                    <span className="text-[9px] text-white/60 font-medium" aria-live="polite">
                        Guardando…
                    </span>
                ) : null}
            </div>
            <p className="text-[9px] text-white/70 mb-2.5 leading-snug">
                Puedes <strong className="text-white/90">arrastrar directamente sobre la foto</strong> de portada, o usar
                las barras. <span className="block mt-0.5 opacity-80 italic">* Solo se moverá el eje donde la imagen exceda el marco.</span>
            </p>

            <p className="text-[9px] font-semibold text-white/50 uppercase tracking-wider mb-1">Horizontal</p>
            <div className="flex items-center gap-2 mb-3">
                <span className="text-[9px] text-white/80 w-11 shrink-0">Izq.</span>
                <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={localX}
                    aria-label="Encuadre horizontal de la portada"
                    onChange={(e) => scheduleSave(Number(e.target.value), yRef.current)}
                    onPointerUp={() => saveNow(xRef.current, yRef.current)}
                    onPointerCancel={() => saveNow(xRef.current, yRef.current)}
                    className="flex-1 h-2 accent-pink-400 cursor-pointer touch-pan-y"
                />
                <span className="text-[9px] text-white/80 w-11 shrink-0 text-right">Der.</span>
            </div>

            <p className="text-[9px] font-semibold text-white/50 uppercase tracking-wider mb-1">Vertical</p>
            <div className="flex items-center gap-2 mb-3">
                <span className="text-[9px] text-white/80 w-11 shrink-0">Arriba</span>
                <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={localY}
                    aria-label="Encuadre vertical de la portada"
                    onChange={(e) => scheduleSave(xRef.current, Number(e.target.value))}
                    onPointerUp={() => saveNow(xRef.current, yRef.current)}
                    onPointerCancel={() => saveNow(xRef.current, yRef.current)}
                    className="flex-1 h-2 accent-pink-400 cursor-pointer touch-pan-y"
                />
                <span className="text-[9px] text-white/80 w-11 shrink-0 text-right">Abajo</span>
            </div>

            <p className="text-[9px] font-semibold text-white/50 uppercase tracking-wider mb-1">Atajos</p>
            <div className="grid grid-cols-3 gap-1.5 mb-1.5">
                {[
                    { x: 0.12, y: 0.5, label: 'Izq', id: 'h-izq' },
                    { x: 0.5, y: 0.5, label: 'Centro', id: 'h-cen' },
                    { x: 0.88, y: 0.5, label: 'Der', id: 'h-der' },
                ].map(({ x, y, label, id }) => (
                    <button
                        key={id}
                        type="button"
                        onClick={() => saveNow(x, y)}
                        className="text-[10px] font-semibold px-2 py-1.5 rounded-lg bg-white/15 text-white hover:bg-white/25 active:scale-[0.98] transition-colors"
                    >
                        {label}
                    </button>
                ))}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
                {[
                    { x: 0.5, y: 0.12, label: 'Arriba', id: 'v-arr' },
                    { x: 0.5, y: 0.5, label: 'Centro', id: 'v-cen' },
                    { x: 0.5, y: 0.88, label: 'Abajo', id: 'v-aba' },
                ].map(({ x, y, label, id }) => (
                    <button
                        key={id}
                        type="button"
                        onClick={() => saveNow(x, y)}
                        className="text-[10px] font-semibold px-2 py-1.5 rounded-lg bg-white/15 text-white hover:bg-white/25 active:scale-[0.98] transition-colors"
                    >
                        {label}
                    </button>
                ))}
            </div>

            <div className="mt-4">
                <button
                    type="button"
                    onClick={() => {
                        saveNow(xRef.current, yRef.current);
                        onClose?.();
                    }}
                    className="w-full bg-[#E91E63] hover:bg-pink-700 active:scale-[0.98] text-white text-xs font-bold py-2 rounded-xl transition-all shadow-md"
                >
                    Aceptar Encuadre
                </button>
            </div>
        </div>
    );
}
