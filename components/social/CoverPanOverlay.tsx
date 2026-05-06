'use client';

import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

function clamp01(n: number) {
    return Math.min(1, Math.max(0, n));
}

const SENSITIVITY = 1.12;
const MIN_DRAG_PX = 4;

function hasPointerEventsApi() {
    return typeof window !== 'undefined' && typeof window.PointerEvent !== 'undefined';
}

/** Firefox a veces envía `mousemove` con `buttons===0` durante un arrastre válido. */
function isFirefoxUA() {
    if (typeof navigator === 'undefined') return false;
    return /firefox/i.test(navigator.userAgent);
}

type Props = {
    enabled: boolean;
    focalX: number;
    focalY: number;
    onLive: (x: number, y: number) => void;
    onCommit: (x: number, y: number) => void | Promise<void>;
};

/**
 * Arrastre sobre la portada (object-position).
 * - Ratón (Edge/Chrome/etc.): `pointerdown` **nativo** (`passive: false`) + cadena **`mousemove`/`mouseup`**
 *   en `document` — en Edge es más estable que confiar solo en `pointermove`.
 * - Touch/lápiz: `pointerdown` nativo + `setPointerCapture` + `pointermove`/`pointerup` en `document`.
 * - Sin `PointerEvent` (IE11): solo `mousedown` nativo + ratón legado.
 */
export function CoverPanOverlay({ enabled, focalX, focalY, onLive, onCommit }: Props) {
    const rootRef = useRef<HTMLDivElement | null>(null);
    const dragRef = useRef<{ px: number; py: number; fx: number; fy: number } | null>(null);
    const focalRef = useRef({ x: focalX, y: focalY });
    const onLiveRef = useRef(onLive);
    const onCommitRef = useRef(onCommit);
    const commitDoneRef = useRef(false);
    const detachDragRef = useRef<(() => void) | null>(null);
    const enabledRef = useRef(enabled);

    focalRef.current = { x: focalX, y: focalY };
    onLiveRef.current = onLive;
    onCommitRef.current = onCommit;
    enabledRef.current = enabled;

    const clearDragListeners = useCallback(() => {
        detachDragRef.current?.();
        detachDragRef.current = null;
    }, []);

    const applyMove = useCallback((clientX: number, clientY: number, el: HTMLDivElement) => {
        const d = dragRef.current;
        if (!d) return;
        const r = el.getBoundingClientRect();
        const w = Math.max(r.width, el.offsetWidth, 1);
        const h = Math.max(r.height, el.offsetHeight, 1);
        const dx = clientX - d.px;
        const dy = clientY - d.py;
        const nx = clamp01(d.fx - (SENSITIVITY * dx) / w);
        const ny = clamp01(d.fy - (SENSITIVITY * dy) / h);
        onLiveRef.current(nx, ny);
    }, []);

    const finishGesture = useCallback((clientX: number, clientY: number, el: HTMLDivElement) => {
        const d = dragRef.current;
        dragRef.current = null;
        if (!d) return;
        const r = el.getBoundingClientRect();
        const w = Math.max(r.width, el.offsetWidth, 1);
        const h = Math.max(r.height, el.offsetHeight, 1);
        const dx = clientX - d.px;
        const dy = clientY - d.py;
        if (Math.abs(dx) < MIN_DRAG_PX && Math.abs(dy) < MIN_DRAG_PX) return;
        if (commitDoneRef.current) return;
        commitDoneRef.current = true;
        const nx = clamp01(d.fx - (SENSITIVITY * dx) / w);
        const ny = clamp01(d.fy - (SENSITIVITY * dy) / h);
        void onCommitRef.current(nx, ny);
    }, []);

    const attachLegacyMouseDrag = useCallback(
        (surface: HTMLDivElement, clientX: number, clientY: number) => {
            if (detachDragRef.current) clearDragListeners();
            commitDoneRef.current = false;
            const { x, y } = focalRef.current;
            dragRef.current = { px: clientX, py: clientY, fx: x, fy: y };

            const legacy = surface as unknown as { setCapture?: () => void; releaseCapture?: () => void };
            let useIeMouseCapture = false;
            if (typeof legacy.setCapture === 'function' && typeof legacy.releaseCapture === 'function') {
                try {
                    legacy.setCapture();
                    useIeMouseCapture = true;
                } catch {
                    useIeMouseCapture = false;
                }
            }

            function onMouseMove(ev: MouseEvent) {
                if (!enabledRef.current || !dragRef.current) return;
                if (!isFirefoxUA() && (ev.buttons & 1) === 0) {
                    onMouseUp(ev);
                    return;
                }
                if (ev.cancelable) ev.preventDefault();
                applyMove(ev.clientX, ev.clientY, surface);
            }

            function detachDoc() {
                if (typeof document === 'undefined') return;
                document.removeEventListener('mousemove', onMouseMove, true);
                document.removeEventListener('mouseup', onMouseUp, true);
                if (typeof window !== 'undefined') {
                    window.removeEventListener('blur', onWinBlur, true);
                }
            }

            function detachIe() {
                surface.removeEventListener('mousemove', onMouseMove, true);
                surface.removeEventListener('mouseup', onMouseUp, true);
                try {
                    legacy.releaseCapture?.();
                } catch {
                    /* noop */
                }
            }

            function onMouseUp(ev: MouseEvent) {
                if (useIeMouseCapture) detachIe();
                else detachDoc();
                detachDragRef.current = null;
                finishGesture(ev.clientX, ev.clientY, surface);
            }

            function onWinBlur() {
                if (useIeMouseCapture) detachIe();
                else detachDoc();
                detachDragRef.current = null;
                dragRef.current = null;
            }

            if (useIeMouseCapture) {
                surface.addEventListener('mousemove', onMouseMove, true);
                surface.addEventListener('mouseup', onMouseUp, true);
                detachDragRef.current = () => {
                    detachIe();
                };
            } else if (typeof document !== 'undefined') {
                document.addEventListener('mousemove', onMouseMove, true);
                document.addEventListener('mouseup', onMouseUp, true);
                if (typeof window !== 'undefined') {
                    window.addEventListener('blur', onWinBlur, true);
                }
                detachDragRef.current = () => {
                    detachDoc();
                };
            }
        },
        [applyMove, clearDragListeners, finishGesture]
    );

    /** Pointer API moderno: unificado para ratón, touch y lápiz. */
    const attachPointerDrag = useCallback(
        (surface: HTMLDivElement, e: PointerEvent) => {
            if (detachDragRef.current) clearDragListeners();
            commitDoneRef.current = false;
            const { x, y } = focalRef.current;
            dragRef.current = { px: e.clientX, py: e.clientY, fx: x, fy: y };

            const pid = e.pointerId;
            const ptrOpts: AddEventListenerOptions = { capture: true, passive: false };

            const onPointerMove = (ev: PointerEvent) => {
                if (ev.pointerId !== pid) return;
                if (!enabledRef.current || !dragRef.current) return;
                if (ev.cancelable) ev.preventDefault();
                applyMove(ev.clientX, ev.clientY, surface);
            };

            const onPointerUp = (ev: PointerEvent) => {
                if (ev.pointerId !== pid) return;
                cleanup();
                detachDragRef.current = null;
                finishGesture(ev.clientX, ev.clientY, surface);
            };

            const onPointerCancel = (ev: PointerEvent) => {
                if (ev.pointerId !== pid) return;
                cleanup();
                detachDragRef.current = null;
                dragRef.current = null;
            };

            function cleanup() {
                window.removeEventListener('pointermove', onPointerMove, ptrOpts);
                window.removeEventListener('pointerup', onPointerUp, ptrOpts);
                window.removeEventListener('pointercancel', onPointerCancel, ptrOpts);
                try {
                    if (surface.hasPointerCapture(pid)) surface.releasePointerCapture(pid);
                } catch {
                    /* noop */
                }
                document.body.style.cursor = '';
                document.body.style.userSelect = '';
            }

            try {
                surface.setPointerCapture(pid);
            } catch {
                /* noop */
            }

            document.body.style.cursor = 'grabbing';
            document.body.style.userSelect = 'none';

            window.addEventListener('pointermove', onPointerMove, ptrOpts);
            window.addEventListener('pointerup', onPointerUp, ptrOpts);
            window.addEventListener('pointercancel', onPointerCancel, ptrOpts);

            detachDragRef.current = cleanup;
        },
        [applyMove, clearDragListeners, finishGesture]
    );

    useEffect(() => {
        return () => {
            clearDragListeners();
            dragRef.current = null;
        };
    }, [clearDragListeners]);

    /** IE11: solo `mousedown`. */
    useLayoutEffect(() => {
        const el = rootRef.current;
        if (!enabled || !el || hasPointerEventsApi()) return;

        const onMouseDownCapture = (e: MouseEvent) => {
            if (e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            attachLegacyMouseDrag(el, e.clientX, e.clientY);
        };

        el.addEventListener('mousedown', onMouseDownCapture, true);
        return () => {
            el.removeEventListener('mousedown', onMouseDownCapture, true);
        };
    }, [enabled, attachLegacyMouseDrag]);

    /** Edge/Chrome/Firefox/Safari: `pointerdown` nativo (no delegado en React). */
    useLayoutEffect(() => {
        const el = rootRef.current;
        if (!enabled || !el || !hasPointerEventsApi()) return;

        const opts: AddEventListenerOptions = { capture: true, passive: false };

        const onPointerDownCapture = (ev: Event) => {
            const pe = ev as PointerEvent;
            if (pe.button !== 0) return;
            if (pe.pointerType !== 'mouse' && !pe.isPrimary) return;
            pe.preventDefault();
            pe.stopPropagation();
            attachPointerDrag(el, pe);
        };

        el.addEventListener('pointerdown', onPointerDownCapture, opts);
        return () => {
            el.removeEventListener('pointerdown', onPointerDownCapture, opts);
        };
    }, [enabled, attachPointerDrag]);

    useEffect(() => {
        const el = rootRef.current;
        if (!enabled || !el) return;

        const onTouchMove = (e: TouchEvent) => {
            if (hasPointerEventsApi()) return;
            if (!dragRef.current) return;
            if (e.touches.length === 1 && e.cancelable) e.preventDefault();
            const t = e.touches[0];
            if (!t) return;
            applyMove(t.clientX, t.clientY, el);
        };

        const onTouchEnd = (e: TouchEvent) => {
            if (hasPointerEventsApi()) return;
            const t = e.changedTouches[0];
            if (!t) return;
            finishGesture(t.clientX, t.clientY, el);
        };

        const onTouchCancel = () => {
            if (hasPointerEventsApi()) return;
            dragRef.current = null;
        };

        el.addEventListener('touchmove', onTouchMove, false);
        el.addEventListener('touchend', onTouchEnd, false);
        el.addEventListener('touchcancel', onTouchCancel, false);
        return () => {
            el.removeEventListener('touchmove', onTouchMove, false);
            el.removeEventListener('touchend', onTouchEnd, false);
            el.removeEventListener('touchcancel', onTouchCancel, false);
        };
    }, [enabled, applyMove, finishGesture]);

    if (!enabled) return null;

    return (
        <div
            ref={rootRef}
            role="presentation"
            tabIndex={-1}
            draggable={false}
            onDragStart={(e) => e.preventDefault()}
            onContextMenu={(e) => e.preventDefault()}
            data-gp-cover-pan={hasPointerEventsApi() ? 'native-pointer-mouse-split' : 'legacy-mouse'}
            aria-label="Arrastra para encuadrar la portada"
            className="absolute inset-0 z-[100] bg-white/[0.001] min-h-[1px] min-w-[1px] touch-none cursor-grab active:cursor-grabbing select-none [-webkit-touch-callout:none]"
            style={{
                pointerEvents: 'auto',
                touchAction: 'none',
                userSelect: 'none',
                WebkitUserSelect: 'none',
                WebkitUserDrag: 'none',
                msUserSelect: 'none',
                KhtmlUserSelect: 'none',
                MozUserSelect: 'none',
            }}
        />
    );
}
