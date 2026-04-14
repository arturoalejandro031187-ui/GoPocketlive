'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Megaphone } from 'lucide-react';

import type { BingoRankedRow } from './bingoBoardSeed';
import { bingoPlaceLabel } from './bingoBoardSeed';
import { BingoPlayer } from './BingoHostPanel';

type QueuedMsg = {
  key: string;
  title: string;
  playerName: string;
  subtitle: string;
  podiumRank?: 1 | 2 | 3;
};

function winDetail(gameMode: 'full' | 'lines'): string {
  return gameMode === 'full' ? 'BINGO: Cartón LLeno' : 'BINGO: Línea Completada';
}

function bingoGameModeObjectiveLabel(mode: 'full' | 'lines' | 'single') {
  if (mode === 'full') return 'Avanzando a Cartón Lleno';
  if (mode === 'lines') return 'Avanzando por Líneas';
  return 'Sobreviviendo a la tómbola';
}

export function BingoPodiumCelebration({
  rankedRows,
  players,
  gameMode = 'full',
}: {
  rankedRows: BingoRankedRow[];
  players?: BingoPlayer[];
  gameMode?: 'full' | 'lines' | 'single';
}) {
  const prevRankRef = useRef<Record<string, number>>({});
  const prevFaltanRef = useRef<Record<string, number>>({});
  const seededRef = useRef(false);
  const prevGameModeRef = useRef(gameMode);
  const prevSurvivorCountRef = useRef<number | null>(null);
  const [queue, setQueue] = useState<QueuedMsg[]>([]);

  // We are just mounting inside the closest relative or document body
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
      prevSurvivorCountRef.current = null;
      setQueue([]);
    }
  }, [gameMode]);

  useEffect(() => {
    if (rankedRows.length === 0) {
      seededRef.current = false;
      prevRankRef.current = {};
      prevFaltanRef.current = {};
      prevSurvivorCountRef.current = null;
      return;
    }

    if (!seededRef.current) {
      seededRef.current = true;
      for (const r of rankedRows) {
        prevRankRef.current[r.playerId] = r.rank;
        prevFaltanRef.current[r.playerId] = r.faltan;
      }
      if (gameMode === 'single') {
        prevSurvivorCountRef.current = rankedRows.filter((r) => !r.eliminated).length;
      } else {
        prevSurvivorCountRef.current = null;
      }
      return;
    }

    const newMsgs: QueuedMsg[] = [];
    const winPlayerIds = new Set<string>();

    for (const r of rankedRows) {
      const pf = prevFaltanRef.current[r.playerId];
      if (gameMode === 'single') {
        continue;
      }
      if (r.faltan === 0 && pf !== undefined && pf > 0) {
        winPlayerIds.add(r.playerId);
        const pr = r.rank <= 3 ? (r.rank as 1 | 2 | 3) : undefined;
        const titleHigh =
          pr === 1 ? '🥇 1º LUGAR' : pr === 2 ? '🥈 2º LUGAR' : pr === 3 ? '🥉 3º LUGAR' : null;
        newMsgs.push({
          key: `win-${r.playerId}-${Date.now()}-${newMsgs.length}`,
          title: titleHigh ?? `✨ ${bingoPlaceLabel(r.rank).toUpperCase()} LUGAR`,
          playerName: r.playerName,
          subtitle: winDetail(gameMode),
          podiumRank: pr,
        });
      }
    }

    let lastSurvivorWinnerId: string | null = null;
    if (gameMode === 'single') {
      const survivors = rankedRows.filter((r) => !r.eliminated);
      const n = survivors.length;
      const prevN = prevSurvivorCountRef.current;
      if (prevN !== null && prevN > 1 && n === 1) {
        const s = survivors[0];
        lastSurvivorWinnerId = s.playerId;
        newMsgs.push({
          key: `last-${s.playerId}-${Date.now()}-${newMsgs.length}`,
          title: '¡Felicidades!',
          playerName: s.playerName,
          subtitle: 'Último en pie — ganador del relámpago',
          podiumRank: 1,
        });
      }
      prevSurvivorCountRef.current = n;
    }

    // Eliminada la alerta de "¡Avanzando!" para que sólo notifique a los verdaderos ganadores de 1º, 2º y 3º lugar.

    const nextRank: Record<string, number> = {};
    const nextFaltan: Record<string, number> = {};
    for (const r of rankedRows) {
      nextRank[r.playerId] = r.rank;
      nextFaltan[r.playerId] = r.faltan;
    }
    prevRankRef.current = nextRank;
    prevFaltanRef.current = nextFaltan;

    if (newMsgs.length === 0) return;

    setQueue((q) => [...q, ...newMsgs]);
  }, [rankedRows, gameMode]);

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
        iconColor: 'text-amber-300'
      };
    }
    if (rank === 2) {
      return {
        border: 'border-slate-300/60',
        glow: 'shadow-[0_0_50px_rgba(148,163,184,0.35)]',
        accent: 'from-slate-200 via-slate-100 to-slate-300',
        badge: 'bg-slate-500/25 text-slate-100 border-slate-400/40',
        iconColor: 'text-slate-300'
      };
    }
    return {
      border: 'border-amber-700/55',
      glow: 'shadow-[0_0_45px_rgba(180,83,9,0.35)]',
      accent: 'from-amber-700 via-amber-600 to-orange-700',
      badge: 'bg-amber-900/40 text-amber-100 border-amber-600/45',
      iconColor: 'text-amber-600'
    };
  };

  const overlay = (
    <AnimatePresence mode="wait">
      {current ? (
        <motion.div
          key={current.key}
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
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.1, y: 100, rotate: -15 }}
            animate={{ opacity: 1, scale: 1, y: 0, rotate: 0 }}
            exit={{ opacity: 0, scale: 1.2, y: -50, filter: "blur(10px)" }}
            transition={{ type: 'spring', damping: 15, stiffness: 350 }}
            className={`relative w-full max-w-[min(92vw,24rem)] overflow-hidden rounded-3xl border-2 bg-gradient-to-br from-[#1a1020]/98 via-[#0f0a14]/98 to-indigo-950/95 px-6 py-8 text-center shadow-2xl ${
              current.podiumRank != null ? podiumStyles(current.podiumRank).border + ' ' + podiumStyles(current.podiumRank).glow : 'border-emerald-400/50 shadow-emerald-900/40'
            }`}
          >
            <div className="relative flex flex-col items-center gap-3 z-10">
              <motion.div
                animate={{ rotate: [0, -20, 20, -10, 10, 0], scale: [1, 1.3, 1.3, 1] }}
                transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
                className={current.podiumRank ? podiumStyles(current.podiumRank).iconColor : 'text-emerald-400'}
              >
                <Megaphone className="h-10 w-10 sm:h-12 sm:w-12 drop-shadow-xl" aria-hidden />
              </motion.div>

              <motion.p
                className="text-2xl font-black uppercase tracking-[0.2em] text-white/95 sm:text-3xl drop-shadow-md"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1, type: "spring" }}
              >
                {current.title}
              </motion.p>

              {current.podiumRank != null && (
                <span
                  className={`rounded-full border px-4 py-1.5 text-xs font-black uppercase tracking-[0.25em] shadow-lg ${podiumStyles(current.podiumRank).badge}`}
                >
                  ¡BINGO COMPLETADO!
                </span>
              )}

              <motion.p
                className={`max-w-full break-words px-1 text-3xl font-black leading-none tracking-tight sm:text-4xl md:text-5xl my-2 ${
                  current.podiumRank != null
                    ? `bg-gradient-to-r bg-clip-text text-transparent ${podiumStyles(current.podiumRank).accent}`
                    : 'text-white drop-shadow-[0_0_10px_rgba(52,211,153,0.5)]'
                }`}
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: [1.2, 1] }}
                transition={{ type: 'spring', damping: 12, stiffness: 400, delay: 0.2 }}
              >
                {current.playerName}
              </motion.p>

              <p className="text-sm font-semibold leading-snug text-white/88 sm:text-base">{current.subtitle}</p>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );

  if (!portalTarget) return null;
  return createPortal(overlay, portalTarget);
}
