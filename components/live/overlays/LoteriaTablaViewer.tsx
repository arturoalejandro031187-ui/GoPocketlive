'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { PartyPopper, AlertCircle, Shuffle } from 'lucide-react';
import Image from 'next/image';
import { LOTERIA_CARDS } from './LoteriaCardsData';
import { getLoteriaCardImageCandidates } from './LoteriaCardFace';
import { getBoardCardsFromSeed, calculateLoteriaMissingCards } from './loteriaBoardSeed';

export interface LoteriaTablaViewerProps {
  currentCard?: string | null;
  history?: number[];
  /** Semilla sincronizada por el host (cartón único entre jugadores) */
  boardSeed?: number | null;
  /** Solicitar otro cartón al anfitrión (nueva semilla sin colisión) */
  onRequestNewCarton?: () => void | Promise<void>;
  /** Callback para notificar cambios en "frijolitos" al host/estado local */
  onMarksChange?: (marks: number[]) => void;
  /** Frijolitos previos al cambiar de pestaña */
  initialMarks?: number[];
  /** Modo de juego elegido por el anfitrión */
  gameMode?: 'full' | 'lines' | 'single';
  currentUserId?: string;
  allPlayerMarks?: Record<string, number[]>;
  /** Forzar estado de victoria (ej. si el Leaderboard detecta que eres el último sobreviviente) */
  forceWinnerScreen?: boolean;
  currentUserName?: string;
  playerRank?: number;
}

export function LoteriaTablaViewer({
  currentCard = null,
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
}: LoteriaTablaViewerProps) {
  const [boardCards, setBoardCards] = useState<typeof LOTERIA_CARDS>([]);
  const [markedCards, setMarkedCards] = useState<Set<number>>(() => {
    const m = initialMarks ?? [];
    return new Set(m.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)));
  });
  const [failedCardImages, setFailedCardImages] = useState<Set<number>>(new Set());
  const [isWinner, setIsWinner] = useState(false);
  const [blockedNotice, setBlockedNotice] = useState<string | null>(null);
  const [rerolling, setRerolling] = useState(false);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const revealedIds = useMemo(() => {
    const s = new Set<number>();
    for (const h of history) {
      if (typeof h === 'number' && Number.isFinite(h)) s.add(h);
    }
    if (currentCard) {
      const n = parseInt(String(currentCard), 10);
      if (!isNaN(n)) s.add(n);
    }
    return s;
  }, [history, currentCard]);

  const showBlockedNotice = useCallback((cardName: string) => {
    setBlockedNotice(`«${cardName}» aún no ha salido. Espera a que el anfitrión la saque.`);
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

  /** Solo notifica al host en acciones del usuario (evita mandar [] al montar y borrar marcas en el servidor). */
  const pushMarksToHost = useCallback(
    (next: Set<number>) => {
      onMarksChange?.(Array.from(next));
    },
    [onMarksChange]
  );

  useEffect(() => {
    if (gameMode === 'single') {
      setBoardCards(LOTERIA_CARDS); // Mostrar las 54 cartas
      const valid = (initialMarks ?? []).filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
      const next = new Set(valid.slice(0, 1)); // Solo máximo 1 marca pre-cargada
      setMarkedCards(next);
      setFailedCardImages(new Set());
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
    setBoardCards(getBoardCardsFromSeed(boardSeed));
    if (prevBoardSeedRef.current !== boardSeed) {
      prevBoardSeedRef.current = boardSeed;
      const valid = (initialMarks ?? []).filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
      const next = new Set(valid);
      setMarkedCards(next);
      const bCards = getBoardCardsFromSeed(boardSeed);
      setIsWinner(calculateLoteriaMissingCards(next, bCards, gameMode) === 0);
      setFailedCardImages(new Set());
    }
  }, [boardSeed, initialMarks, gameMode]);



  const toggleMarkCard = (id: number) => {
    if (isWinner) return;

    if (gameMode === 'single') {
      if ((history.length > 0 || currentCard)) {
        showBlockedNotice("El juego ya comenzó. Ya no puedes cambiar tu carta.");
        return;
      }
      
      if (markedCards.has(id)) {
        setMarkedCards(new Set());
        queueMicrotask(() => pushMarksToHost(new Set()));
        return;
      }

      if (markedCards.size >= 1) {
        showBlockedNotice("Solo puedes elegir 1 carta.");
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
        showBlockedNotice("Esta carta ya fue elegida por otro jugador.");
        return;
      }

      const next = new Set([id]);
      setMarkedCards(next);
      queueMicrotask(() => pushMarksToHost(next));
      return;
    }

    if (markedCards.has(id)) {
      setMarkedCards((prev) => {
        const next = new Set(prev);
        next.delete(id);
        queueMicrotask(() => pushMarksToHost(next));
        return next;
      });
      return;
    }

    if (!revealedIds.has(id)) {
      const cardMeta = LOTERIA_CARDS.find((x) => x.id === id);
      showBlockedNotice(cardMeta?.name ?? `#${id}`);
      return;
    }

    setMarkedCards((prev) => {
      const next = new Set(prev);
      next.add(id);
      if (calculateLoteriaMissingCards(next, boardCards, gameMode) === 0) setIsWinner(true);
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
    <div className="flex flex-col gap-3 relative rounded-xl border border-rose-500/30 bg-[#1e1e24] p-3 shadow-lg shadow-black/25">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-black tracking-widest uppercase text-white drop-shadow-sm">{gameMode === 'single' ? 'Menú de Supervivencia' : 'Mi Tabla'}</h4>
        <div className="flex items-center gap-2">
          {onRequestNewCarton && gameMode !== 'single' && (
            <button
              type="button"
              onClick={() => void handleRequestNewCarton()}
              disabled={rerolling}
              className="flex items-center gap-1.5 rounded-lg border border-fuchsia-500/40 bg-fuchsia-500/15 px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wide text-fuchsia-200 hover:bg-fuchsia-500/25 disabled:opacity-50"
            >
              <Shuffle className="w-3.5 h-3.5" />
              {rerolling ? '…' : 'Otro cartón'}
            </button>
          )}
          {showBoardGrid && (
            <div className="text-[10px] font-bold text-rose-300 bg-rose-500/20 px-2 py-0.5 rounded-full border border-rose-500/30">
              {gameMode === 'single' ? (markedCards.size > 0 ? 'Carta Elegida' : 'Selecciona una carta') : `Marcadas ${markedCards.size} · Faltan ${calculateLoteriaMissingCards(markedCards, boardCards, gameMode)}`}
            </div>
          )}
        </div>
      </div>

      {waitingForSeed && (
        <div className="rounded-lg border border-rose-500/20 bg-black/20 p-4 text-center">
          <p className="text-xs font-bold text-rose-200/90">Esperando tu cartón…</p>
          <p className="text-[10px] text-gray-500 mt-2">
            El anfitrión asigna un cartón único al aprobarte.
            {onRequestNewCarton ? ' Si tarda, pulsa «Otro cartón» para pedir otra asignación.' : ''}
          </p>
        </div>
      )}

      {!waitingForSeed && boardCards.length === 0 && (
        <div className="h-48 flex flex-col items-center justify-center gap-2 text-white/50">
          <span className="animate-pulse text-sm">Generando tu tabla…</span>
        </div>
      )}

      <AnimatePresence>
        {showBoardGrid && blockedNotice && (
          <motion.div
            key="loteria-block-notice"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-[11px] font-bold leading-snug text-amber-100"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
            <span>{blockedNotice}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {showBoardGrid && (
      <div className={`grid ${gameMode === 'single' ? 'grid-cols-6 sm:grid-cols-8' : 'grid-cols-4'} gap-1.5 relative`}>
        {boardCards.map((c) => {
          const isMarked = markedCards.has(c.id);

          let canMark = revealedIds.has(c.id);
          let isTakenByOther = false;
          let isEliminatedSingle = false;

          if (gameMode === 'single') {
             // En Single mode, todo se puede marcar si el juego no ha empezado.
             canMark = history.length === 0 && !currentCard;
             isEliminatedSingle = revealedIds.has(c.id);
             
             if (allPlayerMarks) {
               for (const [pId, pMarks] of Object.entries(allPlayerMarks)) {
                 if (pId !== currentUserId && pMarks?.includes(c.id)) {
                   isTakenByOther = true;
                   break;
                 }
               }
             }
          }

          const highlight = isMarked || (canMark && !isTakenByOther && !isEliminatedSingle);

          return (
            <div
              key={c.id}
              onClick={() => toggleMarkCard(c.id)}
              className={`relative aspect-[3/4] bg-[#f8f5eb] rounded-md border-2 flex flex-col items-center justify-between p-0.5 overflow-hidden isolate transition-transform shadow-sm
                ${highlight
                  ? 'border-[#2d2d2d] cursor-pointer hover:ring-2 hover:ring-rose-500/50 active:scale-95'
                  : 'border-gray-500/50 cursor-not-allowed opacity-[0.65] grayscale-[0.35]'
                }`}
            >
              <div className="w-full flex justify-start pl-1 z-10 opacity-70">
                <span className="text-[9px] font-black text-[#d32f2f] font-serif leading-none">
                  {c.id}
                </span>
              </div>

              <div className="relative flex-1 min-h-0 w-full flex items-center justify-center p-0.5 z-0">
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-lg opacity-30" aria-hidden>{c.emoji}</span>
                {!failedCardImages.has(c.id) ? (
                  <Image
                    src={getLoteriaCardImageCandidates(c.id)[0]}
                    alt={c.name}
                    fill
                    sizes="(max-width: 768px) 60px, 90px"
                    className="relative z-[1] object-cover rounded-[2px] filter saturate-110"
                    onError={() => {
                      setFailedCardImages((prev) => {
                        const next = new Set(prev);
                        next.add(c.id);
                        return next;
                      });
                    }}
                  />
                ) : (
                  <span className="relative z-[1] text-2xl drop-shadow-md">{c.emoji}</span>
                )}
              </div>

              <AnimatePresence>
                {isMarked && !isEliminatedSingle && (
                  <motion.div
                    initial={{ scale: 0, opacity: 0, rotate: -45, y: -20 }}
                    animate={{ scale: 1, opacity: 1, rotate: Math.random() * 30 - 15, y: 0 }}
                    exit={{ scale: 0, opacity: 0 }}
                    transition={{ type: "spring", bounce: 0.6 }}
                    className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none drop-shadow-xl"
                  >
                    <div className="text-3xl filter drop-shadow-[0_4px_4px_rgba(0,0,0,0.8)] saturate-150 brightness-110">
                      🫘
                    </div>
                  </motion.div>
                )}

                {isEliminatedSingle && (
                   <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none bg-red-950/40 backdrop-blur-[1px]">
                     <div className="text-3xl animate-pulse drop-shadow-[0_0_8px_rgba(255,0,0,0.8)]">🔥</div>
                   </div>
                )}

                {!isMarked && isTakenByOther && !isEliminatedSingle && (
                   <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none bg-black/60">
                     <span className="text-xl">🔒</span>
                   </div>
                )}
              </AnimatePresence>

              <div className="absolute inset-0 bg-gradient-to-tr from-[#f8f5eb]/0 to-[#2d2d2d]/10 -z-10 mix-blend-overlay"></div>
            </div>
          );
        })}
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
              'border-indigo-500 shadow-[0_0_50px_rgba(99,102,241,0.5)]'
            }`}
          >
            {/* Emoticonos animados según lugar */}
            <motion.div
              animate={ playerRank <= 3 ? { y: [0, -15, 0], scale: [1, 1.1, 1], rotate: [0, -5, 5, -5, 0] } : { rotate: [0, -10, 10, -10, 10, 0] } }
              transition={{ repeat: Infinity, duration: 2, repeatDelay: 0.5, ease: "easeInOut" }}
            >
              {playerRank === 1 ? <div className="text-7xl drop-shadow-[0_0_15px_rgba(250,204,21,0.9)] mb-2">🏆</div> : 
               playerRank === 2 ? <div className="text-7xl drop-shadow-[0_0_15px_rgba(203,213,225,0.8)] mb-2">🥈</div> : 
               playerRank === 3 ? <div className="text-7xl drop-shadow-[0_0_15px_rgba(180,83,9,0.8)] mb-2">🥉</div> : 
               <PartyPopper className="w-16 h-16 text-indigo-400 drop-shadow-[0_0_15px_rgba(99,102,241,0.8)] mb-2" />}
            </motion.div>

            {/* Partículas de Confetti simples con Framer Motion */}
            {playerRank === 1 && (
               <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-xl">
                  {[...Array(12)].map((_, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 1, y: '50%', x: '50%', scale: 0 }}
                      animate={{ 
                        opacity: [1, 1, 0], 
                        y: ['50%', `${Math.random() * 100 - 50}%`], 
                        x: ['50%', `${Math.random() * 100 - 50}%`],
                        scale: [0, Math.random() + 0.5, Math.random() + 0.5],
                        rotate: [0, Math.random() * 360]
                      }}
                      transition={{ duration: 1.5 + Math.random(), repeat: Infinity, repeatDelay: Math.random() }}
                      className="absolute w-2 h-2 rounded-sm"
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
              ¡Felicidades!
            </h3>
            <h2 className={`text-2xl sm:text-3xl font-black uppercase italic tracking-tighter drop-shadow-md pb-1 text-transparent bg-clip-text bg-gradient-to-r ${
              playerRank === 1 ? 'from-yellow-300 to-amber-500' :
              playerRank === 2 ? 'from-slate-200 to-gray-400' :
              playerRank === 3 ? 'from-amber-600 to-orange-800' :
              'from-indigo-300 to-purple-500'
            }`}>
              {currentUserName}
            </h2>

            <div className={`mt-2 mb-1 px-3 py-1 rounded-full border-2 font-black uppercase text-[11px] tracking-widest ${
              playerRank === 1 ? 'bg-yellow-500/20 text-yellow-300 border-yellow-500/50 shadow-[0_0_10px_rgba(250,204,21,0.3)]' :
              playerRank === 2 ? 'bg-slate-400/20 text-slate-200 border-slate-400/50 shadow-[0_0_10px_rgba(203,213,225,0.3)]' :
              playerRank === 3 ? 'bg-amber-700/20 text-amber-500 border-amber-700/50 shadow-[0_0_10px_rgba(180,83,9,0.3)]' :
              'bg-indigo-500/20 text-indigo-300 border-indigo-500/50 shadow-[0_0_10px_rgba(99,102,241,0.3)]'
            }`}>
              {playerRank === 1 ? '1ER LUGAR' : playerRank === 2 ? '2DO LUGAR' : playerRank === 3 ? '3ER LUGAR' : `LUGAR ${playerRank}`}
            </div>

            <p className="text-[9px] sm:text-[10px] font-medium text-white/60 mt-2 uppercase tracking-widest max-w-[80%] mx-auto leading-tight">
              {gameMode === 'single' ? 'Último en pie (Supervivencia)' : 'Completaste tu tabla'}
            </p>
            {gameMode === 'single' ? (
              <p className="mt-4 text-[10px] font-medium text-yellow-100/70 leading-snug px-1">
                Nueva ronda cuando el anfitrión reinicie el mazo. Tu carta sigue sincronizada con la mesa.
              </p>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsWinner(false);
                  setMarkedCards(new Set());
                  pushMarksToHost(new Set());
                }}
                className="mt-4 px-4 py-2 bg-gradient-to-r from-yellow-500 to-amber-600 rounded-lg text-black font-black uppercase text-xs shadow-lg active:scale-95 transition-all w-full"
              >
                Jugar de nuevo
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
