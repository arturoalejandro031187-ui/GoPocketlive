'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles } from 'lucide-react';

import type { LoteriaRankedRow } from './loteriaBoardSeed';
import { getLoteriaSingleSurvivalWinner, loteriaGameModeObjectiveLabel, loteriaPlaceLabel } from './loteriaBoardSeed';

type QueuedMsg = {
  key: string;
  title: string;
  /** Nombre destacado al centro */
  playerName: string;
  subtitle: string;
  /** 1.º / 2.º / 3.er — layout grande centrado */
  podiumRank?: 1 | 2 | 3;
};

function winDetail(gameMode: 'full' | 'lines'): string {
  return gameMode === 'full' ? 'Meta alcanzada: cartón lleno.' : 'Meta alcanzada: línea completa.';
}

/**
 * Aviso animado para todos SOLO cuando alguien gana de forma definitiva.
 * - full / lines: cuando faltan llega a 0
 * - single: cuando queda un solo superviviente
 */
export function LoteriaPodiumCelebration({
  rows,
  gameMode = 'full',
}: {
  rows: LoteriaRankedRow[];
  gameMode?: 'full' | 'lines' | 'single';
}) {
  const prevRankRef = useRef<Record<string, number>>({});
  const prevFaltanRef = useRef<Record<string, number>>({});
  const seededRef = useRef(false);
  const prevGameModeRef = useRef(gameMode);
  /** Id del ganador de supervivencia ya conocido (evita doble toast; seed sin celebración). */
  const prevSingleSurvivalWinnerIdRef = useRef<string | null>(null);
  const [queue, setQueue] = useState<QueuedMsg[]>([]);
  /** Sin esto, un padre con transform hace que fixed se “pegue” a la esquina del panel. */
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setPortalTarget(document.body);
  }, []);

  useEffect(() => {
    if (prevGameModeRef.current !== gameMode) {
      prevGameModeRef.current = gameMode;
      seededRef.current = false;
      prevRankRef.current = {};
      prevFaltanRef.current = {};
      prevSingleSurvivalWinnerIdRef.current = null;
      setQueue([]);
    }
  }, [gameMode]);

  useEffect(() => {
    if (rows.length === 0) {
      seededRef.current = false;
      prevRankRef.current = {};
      prevFaltanRef.current = {};
      prevSingleSurvivalWinnerIdRef.current = null;
      return;
    }

    if (!seededRef.current) {
      seededRef.current = true;
      for (const r of rows) {
        prevRankRef.current[r.playerId] = r.rank;
        prevFaltanRef.current[r.playerId] = r.faltan;
      }
      if (gameMode === 'single') {
        const w = getLoteriaSingleSurvivalWinner(rows);
        prevSingleSurvivalWinnerIdRef.current = w?.playerId ?? null;
      } else {
        prevSingleSurvivalWinnerIdRef.current = null;
      }
      return;
    }

    const newMsgs: QueuedMsg[] = [];
    const winPlayerIds = new Set<string>();

    for (const r of rows) {
      const pf = prevFaltanRef.current[r.playerId];
      if (gameMode === 'single') {
        continue;
      }
      if (r.faltan === 0 && pf !== undefined && pf > 0) {
        winPlayerIds.add(r.playerId);
        const pr = r.rank <= 3 ? (r.rank as 1 | 2 | 3) : undefined;
        newMsgs.push({
          key: `win-${r.playerId}-${Date.now()}-${newMsgs.length}`,
          title: '¡Felicidades!',
          playerName: r.playerName,
          subtitle: winDetail(gameMode),
          podiumRank: pr,
        });
      }
    }

    if (gameMode === 'single') {
      const w = getLoteriaSingleSurvivalWinner(rows);
      const prevW = prevSingleSurvivalWinnerIdRef.current;
      if (
        w &&
        rows.length >= 2 &&
        prevW !== w.playerId
      ) {
        newMsgs.push({
          key: `survival-${w.playerId}-${Date.now()}-${newMsgs.length}`,
          title: '¡Felicidades!',
          playerName: w.playerName,
          subtitle: 'Último en pie — ganador del relámpago',
          podiumRank: 1,
        });
      }
      prevSingleSurvivalWinnerIdRef.current = w?.playerId ?? null;
    }

    // Se eliminó la notificación molestosa al tomar la delantera (r.rank < pr). Solo mostramos notificaciones de Victoria final (Faltan = 0 o survivor final).

    const nextRank: Record<string, number> = {};
    const nextFaltan: Record<string, number> = {};
    for (const r of rows) {
      nextRank[r.playerId] = r.rank;
      nextFaltan[r.playerId] = r.faltan;
    }
    prevRankRef.current = nextRank;
    prevFaltanRef.current = nextFaltan;

    if (newMsgs.length === 0) return;

    setQueue((q) => [...q, ...newMsgs]);
  }, [rows, gameMode]);

  const current = queue[0];
  const headKey = current?.key;
  useEffect(() => {
    if (!headKey) return;
    const ms = current?.podiumRank != null ? 5600 : 4800;
    const t = setTimeout(() => setQueue((q) => q.slice(1)), ms);
    return () => clearTimeout(t);
  }, [headKey, current?.podiumRank]);

  const podiumStyles = (rank: 1 | 2 | 3) => {
    if (rank === 1) {
      return {
        border: 'border-amber-300/70',
        glow: 'shadow-[0_0_60px_rgba(251,191,36,0.35)]',
        accent: 'from-amber-400 via-yellow-300 to-amber-500',
        badge: 'bg-amber-400/20 text-amber-200 border-amber-400/40',
      };
    }
    if (rank === 2) {
      return {
        border: 'border-slate-300/60',
        glow: 'shadow-[0_0_50px_rgba(148,163,184,0.35)]',
        accent: 'from-slate-200 via-slate-100 to-slate-300',
        badge: 'bg-slate-500/25 text-slate-100 border-slate-400/40',
      };
    }
    return {
      border: 'border-amber-700/55',
      glow: 'shadow-[0_0_45px_rgba(180,83,9,0.35)]',
      accent: 'from-amber-700 via-amber-600 to-orange-700',
      badge: 'bg-amber-900/40 text-amber-100 border-amber-600/45',
    };
  };

  const overlay = (
    <AnimatePresence mode="wait">
      {current ? (
        <motion.div
          key={current.key}
          role="status"
          aria-live="polite"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="pointer-events-none fixed inset-0 z-[200000] flex items-center justify-center p-4 sm:p-6"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
            aria-hidden
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.85, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 12 }}
            transition={{ type: 'spring', damping: 22, stiffness: 280 }}
            className={`relative w-full max-w-[min(92vw,24rem)] overflow-hidden rounded-3xl border-2 bg-gradient-to-br from-[#1a1020]/98 via-[#0f0a14]/98 to-indigo-950/95 px-6 py-8 text-center shadow-2xl ${
              current.podiumRank != null ? podiumStyles(current.podiumRank).border + ' ' + podiumStyles(current.podiumRank).glow : 'border-amber-400/50 shadow-amber-900/40'
            }`}
          >
            <motion.div
              className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-amber-400/15 blur-3xl"
              animate={{ scale: [1, 1.15, 1], opacity: [0.4, 0.65, 0.4] }}
              transition={{ repeat: Infinity, duration: 3, ease: 'easeInOut' }}
            />
            <motion.div
              className="pointer-events-none absolute -bottom-10 -left-10 h-36 w-36 rounded-full bg-fuchsia-500/10 blur-3xl"
              animate={{ scale: [1, 1.1, 1], opacity: [0.3, 0.5, 0.3] }}
              transition={{ repeat: Infinity, duration: 3.5, ease: 'easeInOut' }}
            />

            <div className="relative flex flex-col items-center gap-3">
              <motion.div
                animate={{ rotate: [0, 12, -12, 0], scale: [1, 1.08, 1] }}
                transition={{ repeat: Infinity, duration: 2.2, ease: 'easeInOut' }}
                className="text-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,0.6)]"
              >
                <Sparkles className="h-10 w-10 sm:h-12 sm:w-12" aria-hidden />
              </motion.div>

              <motion.p
                className="text-xl font-black uppercase tracking-[0.2em] text-amber-100/95 sm:text-2xl"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 }}
              >
                {current.title}
              </motion.p>

              {current.podiumRank != null && (
                <span
                  className={`rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-[0.25em] ${podiumStyles(current.podiumRank).badge}`}
                >
                  {loteriaPlaceLabel(current.podiumRank)}
                </span>
              )}

              <motion.p
                className={`max-w-full break-words px-1 text-2xl font-black leading-tight tracking-tight sm:text-3xl md:text-4xl ${
                  current.podiumRank != null
                    ? `bg-gradient-to-r bg-clip-text text-transparent ${podiumStyles(current.podiumRank).accent}`
                    : 'text-white'
                }`}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: 'spring', damping: 18, stiffness: 320, delay: 0.08 }}
              >
                {current.playerName}
              </motion.p>

              <p className="text-sm font-semibold leading-snug text-white/88 sm:text-base">{current.subtitle}</p>

              <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-amber-200/65">Aviso a toda la mesa</p>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );

  if (!portalTarget) return null;
  return createPortal(overlay, portalTarget);
}
