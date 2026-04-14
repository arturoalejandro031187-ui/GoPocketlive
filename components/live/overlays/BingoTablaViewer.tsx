'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { PartyPopper, AlertCircle, Shuffle, Megaphone } from 'lucide-react';
import { BINGO_BALLS } from './BingoBallsData';
import { getBingoBoardFromSeed, calculateBingoMissingCards, bingoPlaceLabel } from './bingoBoardSeed';

export interface BingoTablaViewerProps {
  currentBall?: number | null;
  history?: number[];
  boardSeed?: number | null;
  onRequestNewCarton?: () => void | Promise<void>;
  onMarksChange?: (marks: number[]) => void;
  initialMarks?: number[];
  gameMode?: 'full' | 'lines' | 'single';
  currentUserId?: string;
  allPlayerMarks?: Record<string, number[]>;
  forceWinnerScreen?: boolean;
  currentUserName?: string;
  playerRank?: number;
}

export function BingoTablaViewer({
  currentBall = null,
  history = [],
  boardSeed = null,
  onRequestNewCarton,
  onMarksChange,
  initialMarks = [],
  gameMode = 'full',
  currentUserId,
  allPlayerMarks = {},
  forceWinnerScreen = false,
  currentUserName = 'Jugador',
  playerRank = 1,
}: BingoTablaViewerProps) {
  const [boardCards, setBoardCards] = useState<typeof BINGO_BALLS>([]);
  const [markedCards, setMarkedCards] = useState<Set<number>>(() => {
    const m = initialMarks ?? [];
    return new Set(m.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)));
  });
  const [isWinner, setIsWinner] = useState(false);
  const [blockedNotice, setBlockedNotice] = useState<string | null>(null);
  const [rerolling, setRerolling] = useState(false);
  const [timeLeft, setTimeLeft] = useState(60);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const revealedIds = useMemo(() => {
    const s = new Set<number>();
    for (const h of history) {
      if (typeof h === 'number' && Number.isFinite(h)) s.add(h);
    }
    if (currentBall) {
      s.add(currentBall);
    }
    return s;
  }, [history, currentBall]);

  const showBlockedNotice = useCallback((cardName: string) => {
    setBlockedNotice(`${cardName} no ha salido de la tómbola.`);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setBlockedNotice(null);
      noticeTimerRef.current = null;
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const prevBoardSeedRef = useRef<number | null>(null);

  const pushMarksToHost = useCallback(
    (next: Set<number>) => {
      onMarksChange?.(Array.from(next));
    },
    [onMarksChange]
  );

  useEffect(() => {
    if (gameMode === 'single') {
      setBoardCards(BINGO_BALLS); // Mostrar las 75
      const valid = (initialMarks ?? []).filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
      const next = new Set(valid.slice(0, 1)); // Solo máximo 1 marca pre-cargada
      setMarkedCards(next);
      setIsWinner(false); // isWinner para 'single' no se decide aquí, sino en el Leaderboard
      return;
    }

    if (boardSeed == null || !Number.isFinite(boardSeed)) {
      setBoardCards([]);
      setMarkedCards(new Set());
      setIsWinner(false);
      prevBoardSeedRef.current = null;
      return;
    }
    setBoardCards(getBingoBoardFromSeed(boardSeed));
    if (prevBoardSeedRef.current !== boardSeed) {
      prevBoardSeedRef.current = boardSeed;
      const valid = (initialMarks ?? []).filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
      const next = new Set(valid);
      setMarkedCards(next);
      const bCards = getBingoBoardFromSeed(boardSeed);
      setIsWinner(calculateBingoMissingCards(next, bCards, gameMode) === 0);
    }
  }, [boardSeed, initialMarks, gameMode]);

  useEffect(() => {
    // Si la partida ya empezó (history/currentBall con datos) o ya eligió (markedCards.size > 0), reseteamos/detenemos el contador.
    if (gameMode !== 'single' || markedCards.size > 0 || (history.length > 0 || currentBall != null)) {
      setTimeLeft(60);
      return;
    }

    if (timeLeft <= 0) {
      // Auto-seleccionar al azar
      const takenBalls = new Set<number>();
      if (allPlayerMarks) {
        for (const [pId, pMarks] of Object.entries(allPlayerMarks)) {
          if (pId !== currentUserId && pMarks && pMarks.length > 0) {
            takenBalls.add(pMarks[0]);
          }
        }
      }
      const unassigned = BINGO_BALLS.filter(b => !takenBalls.has(b.id));
      if (unassigned.length > 0) {
        const randomId = unassigned[Math.floor(Math.random() * unassigned.length)].id;
        const next = new Set([randomId]);
        setMarkedCards(next);
        queueMicrotask(() => pushMarksToHost(next));
      }
      return;
    }

    const timer = setTimeout(() => {
      setTimeLeft(prev => prev - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [timeLeft, gameMode, markedCards.size, history.length, currentBall, allPlayerMarks, pushMarksToHost, currentUserId]);



  const toggleMarkCard = (id: number) => {
    if (isWinner) return;

    if (gameMode === 'single') {
      if ((history.length > 0 || currentBall)) {
        showBlockedNotice("El juego ya comenzó. Ya no puedes cambiar tu bola.");
        return;
      }
      
      if (markedCards.has(id)) {
        setMarkedCards(new Set());
        queueMicrotask(() => pushMarksToHost(new Set()));
        return;
      }

      if (markedCards.size >= 1) {
        showBlockedNotice("Solo puedes elegir 1 bola de supervivencia.");
        return;
      }

      let isTaken = false;
      if (allPlayerMarks) {
        for (const [pId, pMarks] of Object.entries(allPlayerMarks)) {
          if (pId !== currentUserId && pMarks?.includes(id)) {
            isTaken = true;
            break;
          }
        }
      }
      if (isTaken) {
        showBlockedNotice("Esta bola ya fue elegida por otro jugador.");
        return;
      }

      const next = new Set([id]);
      setMarkedCards(next);
      queueMicrotask(() => pushMarksToHost(next));
      return;
    }

    // Para "Free Space"
    if (id === 0) return;

    if (markedCards.has(id)) {
      setMarkedCards((prev) => {
         // Prevent unmarking numbers in Bingo traditionally (or let them correct mistakes)
        const next = new Set(prev);
        next.delete(id);
        queueMicrotask(() => pushMarksToHost(next));
        return next;
      });
      return;
    }

    if (!revealedIds.has(id)) {
      const cardMeta = BINGO_BALLS.find((x) => x.id === id);
      showBlockedNotice(cardMeta ? `${cardMeta.letter}${cardMeta.number}` : `#${id}`);
      return;
    }

    setMarkedCards((prev) => {
      const next = new Set(prev);
      next.add(id);
      if (calculateBingoMissingCards(next, boardCards, gameMode) === 0) setIsWinner(true);
      queueMicrotask(() => pushMarksToHost(next));
      return next;
    });
  };

  const handleRequestNewCarton = async () => {
    if (!onRequestNewCarton || rerolling) return;
    setRerolling(true);
    try {
      await Promise.resolve(onRequestNewCarton());
    } finally {
      setRerolling(false);
    }
  };

  const waitingForSeed = gameMode === 'single' ? false : (boardSeed == null || !Number.isFinite(boardSeed));
  const showBoardGrid = !waitingForSeed && boardCards.length > 0;

  return (
    <div className="flex flex-col gap-3 relative rounded-xl border border-emerald-500/30 bg-[#121215] p-3 shadow-lg shadow-black/25 font-sans h-full">
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <h4 className="text-xs font-black tracking-widest uppercase text-white drop-shadow-sm flex items-center gap-1.5"><Megaphone className="h-4 w-4 text-emerald-400" /> {gameMode === 'single' ? 'Menú Supervivencia' : 'Mi Cartón'}</h4>
        <div className="flex items-center gap-2">
          {onRequestNewCarton && gameMode !== 'single' && (
            <button
              type="button"
              onClick={() => void handleRequestNewCarton()}
              disabled={rerolling}
              className="flex items-center gap-1.5 rounded-lg border border-teal-500/40 bg-teal-500/15 px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wide text-teal-200 hover:bg-teal-500/25 disabled:opacity-50"
            >
              <Shuffle className="w-3.5 h-3.5" />
              {rerolling ? '…' : 'Otro cartón'}
            </button>
          )}
          {showBoardGrid && (
            <div className={`text-[10px] font-bold ${isWinner ? 'text-yellow-400 bg-yellow-500/20 border-yellow-500/30' : 'text-emerald-300 bg-emerald-500/20 border-emerald-500/30'} px-2 py-0.5 rounded-full border`}>
              {gameMode === 'single' ? (markedCards.size > 0 ? 'Bola Elegida' : `Selecciona una bola (${Math.floor(timeLeft / 60)}:${(timeLeft % 60).toString().padStart(2, '0')})`) : (isWinner ? `${bingoPlaceLabel(playerRank)} lugar` : `Faltan ${calculateBingoMissingCards(markedCards, boardCards, gameMode)}`)}
            </div>
          )}
        </div>
      </div>

      {waitingForSeed && (
        <div className="rounded-lg border border-emerald-500/20 bg-emerald-900/20 p-4 text-center mt-8">
          <p className="text-xs font-bold text-emerald-200/90 tracking-widest uppercase">Esperando Mesa…</p>
          <p className="text-[10px] text-emerald-300/50 mt-2">
            El anfitrión te asignará un cartón en cuanto cierre la inscripción.
            {onRequestNewCarton ? ' Si tarda mucho, pulsa «Otro cartón» para pedir un reemplazo preventivo.' : ''}
          </p>
        </div>
      )}

      {!waitingForSeed && boardCards.length === 0 && (
        <div className="h-48 flex flex-col items-center justify-center gap-2 text-white/50">
          <span className="animate-pulse text-sm font-black tracking-widest uppercase text-emerald-400">Generando Cartón…</span>
        </div>
      )}

      <AnimatePresence>
        {showBoardGrid && blockedNotice && (
          <motion.div
            key="bingo-block-notice"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-[11px] font-bold leading-snug text-amber-100 absolute left-3 right-3 z-30 shadow-lg top-12"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
            <span>{blockedNotice}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {showBoardGrid && (
        <div className="flex-1 overflow-y-auto w-full px-1 scrollbar-hide py-1 content-start shadow-inner rounded-xl bg-black/40">
          {gameMode !== 'single' && (
             <div className="grid grid-cols-5 gap-1.5 mb-2 px-1 top-0 sticky z-20 bg-[#121215] pb-1 pt-1 border-b border-white/5 shadow-sm">
                <div className="text-center font-black text-sm uppercase tracking-widest text-[#ef4444]">B</div>
                <div className="text-center font-black text-sm uppercase tracking-widest text-[#f59e0b]">I</div>
                <div className="text-center font-black text-sm uppercase tracking-widest text-[#10b981]">N</div>
                <div className="text-center font-black text-sm uppercase tracking-widest text-[#3b82f6]">G</div>
                <div className="text-center font-black text-sm uppercase tracking-widest text-[#8b5cf6]">O</div>
             </div>
          )}
          <div className={`grid ${gameMode === 'single' ? 'grid-cols-6 sm:grid-cols-8 gap-2 px-1 pb-4' : 'grid-cols-5 gap-1.5 px-1'} relative`}>
            {boardCards.map((c) => {
              const isFreeSpace = c.id === 0;
              const isMarked = markedCards.has(c.id) || isFreeSpace;

              let canMark = revealedIds.has(c.id);
              let isTakenByOther = false;
              let isEliminatedSingle = false;

              if (gameMode === 'single') {
                 canMark = history.length === 0 && !currentBall;
                 isEliminatedSingle = revealedIds.has(c.id);
                 
                 if (allPlayerMarks) {
                   for (const [pId, pMarks] of Object.entries(allPlayerMarks)) {
                     if (pId !== currentUserId && pMarks?.includes(c.id)) {
                       isTakenByOther = true;
                       break;
                     }
                   }
                 }
              } else if (isFreeSpace) {
                 canMark = true;
              }

              const highlight = isMarked || (canMark && !isTakenByOther && !isEliminatedSingle);

              return (
                <div
                  key={c.id}
                  onClick={() => toggleMarkCard(c.id)}
                  className={`relative aspect-[1] rounded-full border-2 flex items-center justify-center p-0 overflow-hidden isolate transition-transform shadow-md ${
                    gameMode === 'single' ? c.color.replace('bg-', 'border-') : 'border-white/10 bg-white/5'
                  }
                    ${highlight || isFreeSpace
                      ? isFreeSpace ? 'border-yellow-500 bg-yellow-400/10 cursor-default' : 'cursor-pointer hover:ring-2 hover:ring-emerald-500/50 active:scale-95'
                      : 'cursor-not-allowed opacity-60 grayscale-[0.6]'
                    }`}
                >
                  <div className={`relative z-0 text-center flex flex-col items-center justify-center w-full h-full ${isFreeSpace ? 'rotate-[-10deg]' : ''}`}>
                    {isFreeSpace ? (
                       <span className="text-[10px] md:text-xs font-black text-yellow-500 uppercase tracking-widest leading-none drop-shadow-sm">FREE</span>
                    ) : (
                       <>
                         <span className="text-lg md:text-xl font-black text-white leading-none drop-shadow-md">{c.number}</span>
                         {gameMode === 'single' && <span className={`text-[8px] font-bold opacity-70 absolute top-[4px] uppercase tracking-widest ${c.color.replace('bg-', 'text-')}`}>{c.letter}</span>}
                       </>
                    )}
                  </div>

                  <AnimatePresence>
                    {isMarked && !isEliminatedSingle && (
                      <motion.div
                        initial={{ scale: 0, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0, opacity: 0 }}
                        transition={{ type: "spring", bounce: 0.6 }}
                        className="absolute inset-x-1 inset-y-1 rounded-full z-20 pointer-events-none drop-shadow-xl border-4 border-emerald-400 mix-blend-screen bg-emerald-500/30"
                      />
                    )}
                    {isMarked && !isEliminatedSingle && isFreeSpace && (
                      <motion.div
                        initial={{ scale: 0, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className="absolute inset-x-1 inset-y-1 rounded-full z-20 pointer-events-none drop-shadow-xl border-4 border-yellow-400 mix-blend-screen bg-yellow-500/30"
                      />
                    )}

                    {isEliminatedSingle && (
                       <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none bg-red-950/60 backdrop-blur-[1px]">
                         <div className="text-2xl animate-pulse drop-shadow-[0_0_8px_rgba(255,0,0,0.8)]">💀</div>
                       </div>
                    )}

                    {!isMarked && isTakenByOther && !isEliminatedSingle && (
                       <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none bg-black/80">
                         <span className="text-lg opacity-80">🔒</span>
                       </div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <AnimatePresence>
        {showBoardGrid && (isWinner || forceWinnerScreen) && (
          <motion.div
            key={`win-modal-${currentUserId}-${gameMode}`}
            initial={{ opacity: 0, y: 30, scale: 0.8 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className={`absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/85 backdrop-blur-md rounded-xl p-4 text-center border-4 shadow-2xl ${
              playerRank === 1 ? 'border-yellow-400 shadow-[0_0_50px_rgba(250,204,21,0.6)]' :
              playerRank === 2 ? 'border-slate-300 shadow-[0_0_50px_rgba(203,213,225,0.5)]' :
              playerRank === 3 ? 'border-amber-700 shadow-[0_0_50px_rgba(180,83,9,0.5)]' :
              'border-emerald-500 shadow-[0_0_50px_rgba(16,185,129,0.5)]'
            }`}
          >
            <motion.div
              animate={ playerRank <= 3 ? { y: [0, -15, 0], scale: [1, 1.1, 1], rotate: [0, -5, 5, -5, 0] } : { rotate: [0, -10, 10, -10, 10, 0] } }
              transition={{ repeat: Infinity, duration: 2, repeatDelay: 0.5, ease: "easeInOut" }}
            >
              {playerRank === 1 ? <div className="text-7xl drop-shadow-[0_0_15px_rgba(250,204,21,0.9)] mb-2">🏆</div> : 
               playerRank === 2 ? <div className="text-7xl drop-shadow-[0_0_15px_rgba(203,213,225,0.8)] mb-2">🥈</div> : 
               playerRank === 3 ? <div className="text-7xl drop-shadow-[0_0_15px_rgba(180,83,9,0.8)] mb-2">🥉</div> : 
               <PartyPopper className="w-16 h-16 text-emerald-400 drop-shadow-[0_0_15px_rgba(16,185,129,0.8)] mb-2" />}
            </motion.div>

            {playerRank === 1 && (
               <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-xl">
                  {[...Array(15)].map((_, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 1, y: '50%', x: '50%', scale: 0 }}
                      animate={{ 
                        opacity: [1, 1, 0], 
                        y: ['50%', `${Math.random() * 100 - 50}%`], 
                        x: ['50%', `${Math.random() * 100 - 50}%`],
                        scale: [0, Math.random() + 0.8, Math.random() + 0.5],
                        rotate: [0, Math.random() * 360]
                      }}
                      transition={{ duration: 1.5 + Math.random(), repeat: Infinity, repeatDelay: Math.random() }}
                      className="absolute w-2 h-2 rounded-full"
                      style={{ 
                        backgroundColor: ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899'][Math.floor(Math.random() * 6)],
                        left: `${Math.random() * 100}%`,
                        top: `${Math.random() * 100}%`
                      }}
                    />
                  ))}
               </div>
            )}

            <h3 className="text-[13px] font-black uppercase tracking-widest text-white/90 drop-shadow-sm mb-0.5">
              {gameMode === 'single' ? '¡GANADOR!' : `¡${bingoPlaceLabel(playerRank).toUpperCase()} LUGAR!`}
            </h3>
            <h2 className={`text-2xl sm:text-3xl font-black uppercase italic tracking-tighter drop-shadow-md pb-1 text-transparent bg-clip-text bg-gradient-to-r ${
              playerRank === 1 ? 'from-yellow-300 to-amber-500' :
              playerRank === 2 ? 'from-slate-200 to-gray-400' :
              playerRank === 3 ? 'from-amber-600 to-orange-800' :
              'from-emerald-300 to-teal-500'
            }`}>
              {currentUserName}
            </h2>

            <div className={`mt-2 mb-1 px-3 py-1 rounded-full border-2 font-black uppercase text-[11px] tracking-widest ${
              playerRank === 1 ? 'bg-yellow-500/20 text-yellow-300 border-yellow-500/50 shadow-[0_0_10px_rgba(250,204,21,0.3)]' :
              playerRank === 2 ? 'bg-slate-400/20 text-slate-200 border-slate-400/50 shadow-[0_0_10px_rgba(203,213,225,0.3)]' :
              playerRank === 3 ? 'bg-amber-700/20 text-amber-500 border-amber-700/50 shadow-[0_0_10px_rgba(180,83,9,0.3)]' :
              'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-[0_0_10px_rgba(16,185,129,0.3)]'
            }`}>
              {playerRank === 1 ? '1ER LUGAR' : playerRank === 2 ? '2DO LUGAR' : playerRank === 3 ? '3ER LUGAR' : `LUGAR ${playerRank}`}
            </div>

            <p className="text-[9px] sm:text-[10px] font-medium text-white/60 mt-2 uppercase tracking-widest max-w-[80%] mx-auto leading-tight">
              {gameMode === 'single' ? 'Sobreviviste a la tómbola' : '¡Lograste el objetivo!'}
            </p>
            {gameMode === 'single' ? (
              <p className="mt-4 text-[10px] font-bold text-yellow-100/70 leading-snug px-1 border border-white/10 bg-black/50 p-2 rounded-lg">
                Mantente aquí. En breve el anfitrión reiniciará el juego.
              </p>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsWinner(false);
                }}
                className="mt-4 px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-600 rounded-lg text-white font-black uppercase text-xs shadow-lg active:scale-95 transition-all w-full border border-emerald-400/50"
              >
                Volver al tablero
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
