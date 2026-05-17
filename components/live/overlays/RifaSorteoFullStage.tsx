'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CircleDot, Trophy, Upload } from 'lucide-react';

export type RifaSorteoWinRule = 'first' | 'third' | 'last';

export interface RifaSorteoTicket {
  ticket_number: number;
  buyer_name: string;
}

export interface RifaSorteoOverlay {
  id: string;
  url: string;
  /** Posición en % del ancho del contenedor (0–100 menos ancho del logo) */
  xPct: number;
  yPct: number;
  /** Ancho en % del contenedor */
  wPct: number;
}

/** Hasta 1000 (y más): 4 cifras para alinear columnas; sin ceros extra innecesarios en bola. */
function fmtTicket(n: number | string) {
  return String(Number(n) || 0).padStart(4, '0');
}

function fmtBallNumber(n: number) {
  return String(Math.max(0, Math.floor(Number(n) || 0)));
}

/** Colores rotativos + variante blanca; solo número, sin letras tipo bingo. */
const SORTEO_BALL_PALETTE = [
  'bg-red-600 text-white shadow-md',
  'bg-blue-600 text-white shadow-md',
  'bg-emerald-600 text-white shadow-md',
  'bg-amber-500 text-slate-900 shadow-md',
  'bg-violet-600 text-white shadow-md',
  'bg-cyan-600 text-white shadow-md',
  'bg-white text-slate-900 border-2 border-slate-300 shadow-md',
] as const;

function sorteoBallClass(n: number): string {
  const v = Math.max(0, Math.floor(Number(n) || 0));
  return SORTEO_BALL_PALETTE[v % SORTEO_BALL_PALETTE.length] ?? SORTEO_BALL_PALETTE[0];
}

function winRuleLabel(rule: RifaSorteoWinRule): string {
  if (rule === 'first') return 'Primero en salir';
  if (rule === 'third') return 'Tercero en salir';
  return 'Último en salir';
}

/** Texto del distintivo dorado (misma línea visual que bingo supervivencia). */
function sorteoWinnerBadge(rule: RifaSorteoWinRule): string {
  if (rule === 'first') return '1ER LUGAR';
  if (rule === 'third') return '3ER LUGAR';
  return 'ÚLTIMO BOLETO';
}

function sorteoWinnerTagline(rule: RifaSorteoWinRule): string {
  if (rule === 'first') return 'Ganaste con la primera bola en salir';
  if (rule === 'third') return 'Ganaste con la tercera bola en salir';
  return 'Tu boleto fue el último en el tambor';
}

function computeWinner(
  rule: RifaSorteoWinRule,
  history: number[],
  tickets: RifaSorteoTicket[],
): RifaSorteoTicket | null {
  const drawn = new Set(history);
  if (rule === 'first' && history.length >= 1) {
    return tickets.find((t) => t.ticket_number === history[0]) ?? null;
  }
  if (rule === 'third' && history.length >= 3) {
    return tickets.find((t) => t.ticket_number === history[2]) ?? null;
  }
  if (rule === 'last') {
    const remaining = tickets.filter((t) => !drawn.has(t.ticket_number));
    if (remaining.length === 1) return remaining[0];
  }
  return null;
}

interface RifaSorteoFullStageProps {
  sessionId: string;
  isHost: boolean;
  /** Host: desde estado local. Espectador: mismo endpoint que el host (público). */
  ticketsProp?: RifaSorteoTicket[];
  winRule: RifaSorteoWinRule;
  onWinRuleChange?: (rule: RifaSorteoWinRule) => void;
  history: number[];
  currentBall: number | null;
  onDrawBall?: () => void;
  onResetSorteo?: () => void;
  overlays: RifaSorteoOverlay[];
  onOverlaysChange?: (next: RifaSorteoOverlay[]) => void;
  onAddOverlayFromFile?: (file: File) => Promise<void>;
}

export function RifaSorteoFullStage({
  sessionId,
  isHost,
  ticketsProp,
  winRule,
  onWinRuleChange,
  history,
  currentBall,
  onDrawBall,
  onResetSorteo,
  overlays,
  onOverlaysChange,
  onAddOverlayFromFile,
}: RifaSorteoFullStageProps) {
  const [fetchedTickets, setFetchedTickets] = useState<RifaSorteoTicket[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isHost) {
      if (ticketsProp !== undefined) {
        setFetchedTickets(ticketsProp);
      }
      return;
    }
    let cancelled = false;
    const load = async () => {
      try {
        const tRes = await fetch(`/api/live/rifa-tickets?session_id=${encodeURIComponent(sessionId)}`);
        const tPayload = await tRes.json().catch(() => ({}));
        if (!cancelled && tRes.ok && Array.isArray(tPayload?.tickets)) {
          setFetchedTickets(
            tPayload.tickets.map((t: any) => ({
              ticket_number: Number(t.ticket_number || 0),
              buyer_name: String(t.buyer_name || 'Sin nombre'),
            })),
          );
        }
      } catch {
        /* noop */
      }
    };
    void load();
    const id = window.setInterval(load, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [sessionId, isHost, ticketsProp]);

  const tickets = useMemo(() => {
    if (isHost && ticketsProp) return ticketsProp;
    return fetchedTickets;
  }, [isHost, ticketsProp, fetchedTickets]);

  const drawnSet = useMemo(() => new Set(history), [history]);
  const sortedTickets = useMemo(
    () => [...tickets].filter((t) => t.ticket_number > 0).sort((a, b) => a.ticket_number - b.ticket_number),
    [tickets],
  );

  const winner = useMemo(() => computeWinner(winRule, history, sortedTickets), [winRule, history, sortedTickets]);

  const historyStrip = history;

  /** Mayor número mostrado (boletos o bolas) para tipografía hasta 1000+. */
  const maxBallNumber = useMemo(() => {
    let m = 0;
    for (const t of sortedTickets) m = Math.max(m, t.ticket_number);
    for (const h of history) m = Math.max(m, h);
    if (currentBall != null) m = Math.max(m, currentBall);
    return m;
  }, [sortedTickets, history, currentBall]);

  const ballDensity: 'sm' | 'md' | 'lg' =
    maxBallNumber >= 1000 ? 'sm' : maxBallNumber >= 100 ? 'md' : 'lg';

  const dragRef = useRef<{ id: string | null; startX: number; startY: number; origX: number; origY: number }>({
    id: null,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });
  const boardRef = useRef<HTMLDivElement>(null);

  const overlaysRef = useRef(overlays);
  overlaysRef.current = overlays;

  const onOverlayPointerDown = useCallback(
    (e: React.PointerEvent, id: string) => {
      if (!isHost || !onOverlaysChange) return;
      e.preventDefault();
      const o = overlaysRef.current.find((x) => x.id === id);
      if (!o) return;
      dragRef.current = { id, startX: e.clientX, startY: e.clientY, origX: o.xPct, origY: o.yPct };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    [isHost, onOverlaysChange],
  );

  const onOverlayPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const id = dragRef.current.id;
      if (!id || !boardRef.current || !onOverlaysChange) return;
      const rect = boardRef.current.getBoundingClientRect();
      const dx = ((e.clientX - dragRef.current.startX) / rect.width) * 100;
      const dy = ((e.clientY - dragRef.current.startY) / rect.height) * 100;
      const list = overlaysRef.current;
      const o = list.find((x) => x.id === id);
      if (!o) return;
      const nx = Math.max(0, Math.min(100 - o.wPct, dragRef.current.origX + dx));
      const ny = Math.max(0, Math.min(92, dragRef.current.origY + dy));
      onOverlaysChange(list.map((x) => (x.id === id ? { ...x, xPct: nx, yPct: ny } : x)));
    },
    [onOverlaysChange],
  );

  const onOverlayPointerUp = useCallback((e: React.PointerEvent) => {
    dragRef.current.id = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      /* noop */
    }
  }, []);

  return (
    <div ref={boardRef} className="absolute inset-0 z-50 flex flex-col overflow-hidden bg-slate-50 select-none font-sans">
      <div className="w-full shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-4 py-3 sm:py-4 bg-white border-b border-slate-200 shadow-sm z-20">
        <div className="flex flex-col min-w-0">
          <h1 className="text-xl sm:text-2xl font-black text-slate-800 tracking-tighter uppercase leading-none mb-1">
            Sorteo
          </h1>
          <span className="text-[9px] sm:text-[10px] font-bold text-slate-500 uppercase tracking-widest bg-slate-100 px-2 py-1 rounded-md w-fit">
            {winRuleLabel(winRule)}
            {history.length > 0 ? ` · ${history.length} bola${history.length !== 1 ? 's' : ''}` : ''}
          </span>
        </div>

        <div className="flex bg-slate-100 rounded-full pr-3 pl-2 py-2 items-center gap-2 sm:gap-4 border border-slate-200 shadow-inner min-w-0 flex-1 sm:flex-initial sm:max-w-[55%]">
          {currentBall != null ? (
            <motion.div
              key={currentBall}
              initial={{ scale: 0, rotate: -180 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring' }}
              className={`shrink-0 rounded-full flex items-center justify-center shadow-lg border border-black/10 aspect-square ${sorteoBallClass(currentBall)} ${
                ballDensity === 'sm'
                  ? 'min-h-11 min-w-11 px-1 sm:min-h-[3.75rem] sm:min-w-[3.75rem] sm:px-1.5'
                  : ballDensity === 'md'
                    ? 'min-h-12 min-w-12 px-1 sm:min-h-16 sm:min-w-16 sm:px-1.5'
                    : 'min-h-12 min-w-12 sm:min-h-16 sm:min-w-16'
              }`}
            >
              <span
                className={`block font-black leading-none tabular-nums tracking-tight [font-variant-numeric:tabular-nums] ${
                  ballDensity === 'sm'
                    ? 'text-sm sm:text-xl'
                    : ballDensity === 'md'
                      ? 'text-base sm:text-2xl'
                      : 'text-lg sm:text-3xl'
                }`}
              >
                {fmtBallNumber(currentBall)}
              </span>
            </motion.div>
          ) : (
            <div className="min-h-12 min-w-12 sm:min-h-16 sm:min-w-16 shrink-0 rounded-full border-2 border-dashed border-slate-300 flex items-center justify-center bg-white text-slate-400">
              <span className="text-[9px] font-bold uppercase text-center px-1">Listo</span>
            </div>
          )}
          <div className="flex gap-1 sm:gap-2 overflow-x-auto scrollbar-thin min-w-0 flex-1">
            {historyStrip.length === 0 ? (
              <span className="text-[10px] sm:text-sm font-bold text-slate-400 tracking-wider whitespace-nowrap self-center">
                Esperando bolas…
              </span>
            ) : (
              historyStrip
                .slice(0, 18)
                .map((num, i) => (
                  <div
                    key={`${num}-${i}`}
                    className={`shrink-0 rounded-full flex items-center justify-center shadow-md border border-black/10 aspect-square ${sorteoBallClass(num)} ${
                      ballDensity === 'sm'
                        ? 'min-h-8 min-w-8 px-0.5 sm:min-h-9 sm:min-w-9'
                        : ballDensity === 'md'
                          ? 'min-h-9 min-w-9 px-0.5 sm:min-h-10 sm:min-w-10'
                          : 'min-h-9 min-w-9 sm:min-h-11 sm:min-w-11'
                    }`}
                  >
                    <span
                      className={`block font-black leading-none tabular-nums [font-variant-numeric:tabular-nums] ${
                        ballDensity === 'sm'
                          ? 'text-[9px] sm:text-[11px]'
                          : ballDensity === 'md'
                            ? 'text-[10px] sm:text-xs'
                            : 'text-xs sm:text-sm'
                      }`}
                    >
                      {fmtBallNumber(num)}
                    </span>
                  </div>
                ))
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-[10px] sm:text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
          <CircleDot className="w-4 h-4 text-indigo-500 shrink-0" />
          <span className="tabular-nums whitespace-nowrap">
            {sortedTickets.length - drawnSet.size}/{sortedTickets.length} en juego
          </span>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-6">
          <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 sm:mb-3">
            Boletos vendidos
          </h3>
          {sortedTickets.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-slate-400">
              <span className="text-5xl">🎟️</span>
              <p className="text-sm font-bold uppercase tracking-wide text-center">Sin ventas aún</p>
              <p className="text-xs text-center max-w-sm text-slate-500">
                Cuando haya boletos vendidos o importados por CSV, aparecerán aquí para todos.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2 sm:gap-3 max-w-[1600px] mx-auto">
              {sortedTickets.map((t) => {
                const out = drawnSet.has(t.ticket_number);
                const isWinner = winner?.ticket_number === t.ticket_number;
                return (
                  <div
                    key={t.ticket_number}
                    className={`rounded-xl border-2 px-2 py-2 sm:px-3 sm:py-2.5 text-left transition-all ${
                      isWinner
                        ? 'border-amber-400 bg-amber-50 ring-2 ring-amber-300/60 shadow-lg'
                        : out
                          ? 'border-slate-200 bg-slate-100 opacity-60'
                          : 'border-slate-200 bg-white shadow-sm'
                    }`}
                  >
                    <div className="text-[9px] sm:text-[10px] font-black text-indigo-600 tabular-nums">#{fmtTicket(t.ticket_number)}</div>
                    <div className={`text-[11px] sm:text-xs font-bold uppercase truncate leading-tight ${out ? 'text-slate-500 line-through' : 'text-slate-900'}`}>
                      {t.buyer_name}
                    </div>
                    {isWinner && (
                      <div className="mt-1 flex items-center gap-1 text-[9px] font-black uppercase text-amber-700">
                        <Trophy className="w-3 h-3" /> Ganador
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {isHost && (
          <div className="shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 bg-white lg:w-[280px] xl:w-[300px] p-3 sm:p-4 flex flex-col gap-3 overflow-y-auto max-h-[42vh] lg:max-h-none">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Regla de ganador</p>
            <div className="flex flex-col gap-1.5">
              {(['last', 'first', 'third'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={history.length > 0}
                  onClick={() => onWinRuleChange?.(r)}
                  className={`w-full py-2 rounded-lg text-[10px] font-black uppercase tracking-wide border transition-all ${
                    winRule === r ? 'bg-indigo-600 text-white border-indigo-500' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  } ${history.length > 0 ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  {winRuleLabel(r)}
                </button>
              ))}
            </div>
            <p className="text-[9px] text-slate-400 leading-snug">
              Último: gana el boleto que no salga. Primero: gana la primera bola. Tercero: gana la tercera bola. La regla no se puede cambiar después de la primera bola.
            </p>
            <button
              type="button"
              onClick={() => onDrawBall?.()}
              disabled={sortedTickets.length === 0 || sortedTickets.length - drawnSet.size <= 0}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[11px] font-black uppercase tracking-widest shadow-md disabled:opacity-40 disabled:grayscale"
            >
              Sacar bola
            </button>
            <button
              type="button"
              onClick={() => onResetSorteo?.()}
              className="w-full py-2 rounded-xl border border-slate-300 text-slate-600 text-[10px] font-bold uppercase hover:bg-slate-50"
            >
              Reiniciar sorteo
            </button>
            <div className="h-px bg-slate-200" />
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Logo (PNG / JPEG)</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,.png,.jpg,.jpeg"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f || !onAddOverlayFromFile) return;
                await onAddOverlayFromFile(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center gap-2 w-full py-2 rounded-xl border border-dashed border-slate-300 text-slate-600 text-[10px] font-bold uppercase hover:bg-slate-50"
            >
              <Upload className="w-4 h-4" /> Subir imagen
            </button>
            {overlays.length > 0 && (
              <button
                type="button"
                onClick={() => onOverlaysChange?.(overlays.slice(0, -1))}
                className="text-[9px] font-bold text-red-500 uppercase hover:underline"
              >
                Quitar última imagen
              </button>
            )}
          </div>
        )}
      </div>

      <AnimatePresence>
        {winner && (
          <motion.div
            key="sorteo-winner-layer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-none absolute inset-0 z-[60] flex items-center justify-center p-4 sm:p-6 bg-black/45 backdrop-blur-[2px]"
          >
            <motion.div
              key={winner.ticket_number}
              initial={{ opacity: 0, y: 18, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              className="relative w-full max-w-md rounded-xl overflow-hidden border-4 shadow-2xl bg-black/92 backdrop-blur-md px-3 py-5 sm:px-4 sm:py-6 text-center border-yellow-400 shadow-[0_0_44px_rgba(250,204,21,0.45)] ring-2 ring-yellow-300/35"
            >
              <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-lg">
                {[...Array(12)].map((_, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0.85, scale: 0 }}
                    animate={{
                      opacity: [1, 1, 0],
                      y: ['75%', `${15 + (i * 13) % 55}%`],
                      x: [`${(i * 17) % 85}%`, `${(i * 23 + 30) % 90}%`],
                      scale: [0, 0.7 + (i % 4) * 0.12, 0.25],
                      rotate: [0, (i % 5) * 72],
                    }}
                    transition={{
                      duration: 1.35 + (i % 5) * 0.12,
                      repeat: Infinity,
                      repeatDelay: 0.25 + (i % 4) * 0.15,
                      ease: 'easeInOut',
                    }}
                    className="absolute w-1.5 h-1.5 rounded-full"
                    style={{
                      backgroundColor: ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899'][i % 6],
                    }}
                  />
                ))}
              </div>

              <motion.div
                animate={{ y: [0, -8, 0], scale: [1, 1.07, 1], rotate: [0, -5, 5, -4, 0] }}
                transition={{ repeat: Infinity, duration: 2.1, repeatDelay: 0.35, ease: 'easeInOut' }}
                className="relative z-10 text-5xl sm:text-6xl drop-shadow-[0_0_16px_rgba(250,204,21,0.9)] mb-1"
                aria-hidden
              >
                🏆
              </motion.div>

              <h3 className="relative z-10 text-[11px] sm:text-xs font-black uppercase tracking-[0.22em] text-white/90 drop-shadow-sm mb-1">
                ¡GANADOR!
              </h3>
              <h2 className="relative z-10 text-base sm:text-xl font-black uppercase italic tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-yellow-200 via-amber-300 to-amber-500 drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)] px-1 leading-snug break-words max-w-full">
                {winner.buyer_name}
              </h2>

              <div className="relative z-10 mt-2 mb-0.5 px-3 py-1 rounded-full border-2 font-black uppercase text-[9px] sm:text-[10px] tracking-widest bg-yellow-500/20 text-yellow-200 border-yellow-400/55 shadow-[0_0_14px_rgba(250,204,21,0.38)]">
                {sorteoWinnerBadge(winRule)}
              </div>

              <p className="relative z-10 text-[8px] sm:text-[9px] font-medium text-white/55 mt-1.5 uppercase tracking-[0.14em] leading-tight px-1">
                {sorteoWinnerTagline(winRule)}
              </p>
              <p className="relative z-10 text-[9px] sm:text-[10px] font-mono text-yellow-100/80 mt-1">
                Boleto #{fmtTicket(winner.ticket_number)}
              </p>
              <p className="relative z-10 mt-2.5 text-[8px] sm:text-[9px] font-bold text-yellow-100/65 leading-snug px-2 py-1.5 border border-white/10 bg-black/45 rounded-lg max-w-[95%] mx-auto">
                Mantente aquí. En breve el anfitrión reiniciará el sorteo.
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Logos flotantes */}
      <div className="pointer-events-none absolute inset-0 z-[55]">
        {overlays.map((o) => (
          <div
            key={o.id}
            className={`pointer-events-auto absolute ${isHost ? 'cursor-grab active:cursor-grabbing touch-none' : ''}`}
            style={{
              left: `${o.xPct}%`,
              top: `${o.yPct}%`,
              width: `${o.wPct}%`,
            }}
            onPointerDown={(e) => onOverlayPointerDown(e, o.id)}
            onPointerMove={onOverlayPointerMove}
            onPointerUp={onOverlayPointerUp}
            onPointerCancel={onOverlayPointerUp}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={o.url} alt="" className="w-full h-auto drop-shadow-lg select-none" draggable={false} />
          </div>
        ))}
      </div>
    </div>
  );
}
