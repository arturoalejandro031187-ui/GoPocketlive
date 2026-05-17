'use client';

import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Users } from 'lucide-react';
import { getBingoBoardFromSeed, calculateBingoMissingCards, bingoPlaceLabel } from './bingoBoardSeed';
import { BingoBall, BINGO_BALLS } from './BingoBallsData';
import { GamePrizesMarquee } from './GamePrizesMarquee';
import type { GamePrize } from '@/components/meeting/HostStateBroadcaster';

interface BingoFullStageProps {
  currentCard: number | null;
  historyProp: number[];
  maxPlayers: number;
  approvedPlayers: { id: string; name: string; status: 'pending'|'approved' }[];
  registrationOpen: boolean;
  gameStarted: boolean;
  currentUserId: string;
  currentUserName: string;
  onRequestJoin: () => void;
  onRerollCarton: () => void;
  /** IDs de bola BINGO (1–75), igual que `BingoTablaViewer` / estado del host */
  onMarkCard: (ballId: number) => void;
  allCartonSeeds: Record<string, number>;
  allPlayerMarks: Record<string, number[]>;
  hostName: string;
  gameMode: 'full' | 'lines' | 'single';
  /** Orden de llegada al bingo (full/líneas): índice 0 = 1º lugar */
  winOrder?: string[];
  prizes?: GamePrize[];
}

/** Jugador en lista pero aún no aprobado: visible para todos en la sala */
function PendingPlayerFicha({ playerName, isMe }: { playerName: string; isMe: boolean }) {
  return (
    <div
      className={`relative flex flex-col min-h-[200px] sm:min-h-[220px] rounded-xl border-2 border-dashed overflow-hidden shadow-md ${isMe ? 'border-amber-500 bg-amber-50/90' : 'border-slate-300 bg-slate-100'}`}
    >
      <div className="px-2 py-1.5 text-center text-[10px] font-black uppercase tracking-widest text-white bg-amber-600 shrink-0">
        {playerName}
      </div>
      <div className="flex-1 flex flex-col items-center justify-center gap-2 p-4 text-center">
        <span className="text-3xl" aria-hidden>
          ⏳
        </span>
        <p className="text-[10px] font-black uppercase text-slate-600 tracking-wide leading-snug px-1">
          Pendiente de mesa
        </p>
        <p className="text-[9px] font-medium text-slate-500 leading-snug px-2">
          El anfitrión debe aprobar tu lugar para jugar.
        </p>
      </div>
    </div>
  );
}

/** Aprobado en cartón/líneas pero aún sin semilla (breve ventana al aprobar) */
function AssigningCartonFicha({ playerName, isMe }: { playerName: string; isMe: boolean }) {
  return (
    <div
      className={`relative flex flex-col min-h-[200px] sm:min-h-[220px] rounded-xl border-2 overflow-hidden shadow-lg ${isMe ? 'border-blue-500 bg-white' : 'border-slate-200 bg-white'}`}
    >
      <div className={`px-2 py-1.5 text-center text-[10px] font-black uppercase tracking-widest text-white shrink-0 ${isMe ? 'bg-blue-600' : 'bg-slate-700'}`}>
        {playerName}
      </div>
      <div className="flex-1 flex flex-col items-center justify-center gap-2 p-4 text-center bg-slate-50">
        <span className="text-2xl animate-pulse" aria-hidden>
          🎱
        </span>
        <p className="text-[10px] font-black uppercase text-slate-600 tracking-wide">Asignando cartón…</p>
      </div>
    </div>
  );
}

/** Renderiza un mini-cartón súper compacto con modo claro/colorido */
function MiniBingoCard({
   playerName,
   seed,
   marks,
   gameMode,
   currentBall,
   history,
   isMyCard,
   onMark,
   finishPlace = 0,
}: {
   playerName: string;
   seed: number;
   marks: number[];
   gameMode: string;
   currentBall: number | null;
   history: number[];
   isMyCard: boolean;
   onMark: (ballId: number) => void;
   /** 1 = 1º lugar; 0 = aún sin posición en el orden (p. ej. un frame antes del sync) */
   finishPlace?: number;
}) {
   const board = useMemo(() => getBingoBoardFromSeed(seed), [seed]);
   const markSet = useMemo(() => new Set(marks.filter((n) => typeof n === 'number' && Number.isFinite(n))), [marks]);

   /** Mismas reglas que `BingoTablaViewer`: marcas = IDs de bola, no índices de celda 0–24 */
   const hasWon = useMemo(() => {
      const mode = gameMode === 'lines' || gameMode === 'single' ? gameMode : 'full';
      if (mode === 'single') {
         if (marks.length === 0) return false;
         const chosenId = marks[0];
         const allDrawn = new Set([...history, ...(currentBall != null ? [currentBall] : [])]);
         return !allDrawn.has(chosenId);
      }
      return calculateBingoMissingCards(markSet, board as BingoBall[], mode) === 0;
   }, [markSet, board, gameMode, marks, history, currentBall]);

   const bColors = ['text-blue-600', 'text-red-600', 'text-black', 'text-green-600', 'text-yellow-600'];

   const winOverlayText =
      finishPlace >= 1
         ? `¡${bingoPlaceLabel(finishPlace)} lugar!`
         : '¡Bingo!';

   if (gameMode === 'single') {
       const chosenId = marks.length > 0 ? marks[0] : null;
       const ballData = chosenId ? BINGO_BALLS.find(b => b.id === chosenId) : null;
       const isEliminated = chosenId != null && !hasWon;
       const isSurvivalWinner = finishPlace >= 1 && !isEliminated;

       /** Misma línea visual que `BingoTablaViewer` (modal ¡GANADOR!): trofeo, confeti, nombre en oro, 1er lugar. */
       if (isSurvivalWinner) {
           return (
             <motion.div
               initial={{ opacity: 0, y: 18, scale: 0.92 }}
               animate={{ opacity: 1, y: 0, scale: 1 }}
               className={`relative flex flex-col items-center justify-center min-h-[248px] sm:min-h-[268px] w-full rounded-xl overflow-hidden border-4 shadow-2xl bg-black/92 backdrop-blur-md px-2.5 py-4 text-center ${
                 isMyCard
                   ? 'border-yellow-400 shadow-[0_0_44px_rgba(250,204,21,0.5)] ring-2 ring-yellow-300/35 sm:scale-[1.03]'
                   : 'border-yellow-500/85 shadow-[0_0_28px_rgba(234,179,8,0.38)]'
               }`}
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
               <h2 className="relative z-10 text-base sm:text-lg font-black uppercase italic tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-yellow-200 via-amber-300 to-amber-500 drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)] px-1 leading-snug break-words max-w-full">
                 {playerName}
               </h2>

               <div className="relative z-10 mt-2 mb-0.5 px-3 py-1 rounded-full border-2 font-black uppercase text-[9px] sm:text-[10px] tracking-widest bg-yellow-500/20 text-yellow-200 border-yellow-400/55 shadow-[0_0_14px_rgba(250,204,21,0.38)]">
                 1ER LUGAR
               </div>

               <p className="relative z-10 text-[8px] sm:text-[9px] font-medium text-white/55 mt-1.5 uppercase tracking-[0.18em] leading-tight">
                 Sobreviviste a la tómbola
               </p>
               <p className="relative z-10 mt-2.5 text-[8px] sm:text-[9px] font-bold text-yellow-100/65 leading-snug px-2 py-1.5 border border-white/10 bg-black/45 rounded-lg max-w-[95%]">
                 Mantente aquí. En breve el anfitrión reiniciará el juego.
               </p>
             </motion.div>
           );
       }

       return (
         <div className={`relative flex flex-col items-center min-h-[200px] sm:min-h-[220px] p-4 pt-10 pb-14 bg-white rounded-xl shadow-lg border-2 overflow-hidden transition-all ${isMyCard ? 'border-blue-500 scale-105 shadow-blue-200' : 'border-slate-200'} ${isEliminated ? 'ring-2 ring-red-500/40 bg-slate-50' : ''}`}>
             <div className={`absolute top-0 left-0 right-0 px-2 py-1.5 text-center text-[10px] font-black uppercase tracking-widest text-white shadow-sm shrink-0 z-20 ${isMyCard ? 'bg-blue-600' : isEliminated ? 'bg-red-700' : 'bg-slate-800'}`}>
                {playerName}
             </div>
             
             <div className="flex-1 flex flex-col items-center justify-center w-full">
                {ballData ? (
                   <div className={`relative w-20 h-20 sm:w-24 sm:h-24 rounded-full flex flex-col items-center justify-center shadow-md border-4 ${ballData.color.replace('bg-', 'border-').split(' ')[0]} ${isEliminated ? 'opacity-95' : ''}`}>
                      <div className={`absolute inset-0 ${ballData.color} opacity-90 rounded-full`} />
                      <span className={`relative z-10 text-3xl sm:text-4xl font-black ${ballData.color.includes('text-slate') ? 'text-slate-900' : 'text-white'}`}>
                        {ballData.letter}{ballData.number}
                      </span>
                   </div>
                ) : (
                   <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full border-4 border-dashed border-slate-300 flex items-center justify-center bg-slate-50 text-slate-400">
                      <span className="text-[10px] sm:text-xs font-black uppercase text-center px-1">Sin elegir</span>
                   </div>
                )}
             </div>

             <AnimatePresence>
                 {isEliminated && (
                     <motion.div
                       initial={{ opacity: 0, y: 8 }}
                       animate={{ opacity: 1, y: 0 }}
                       className="absolute bottom-0 left-0 right-0 z-10 pointer-events-none flex flex-col items-center justify-center gap-0.5 bg-gradient-to-t from-red-950 via-red-900/95 to-red-800/90 py-2 px-2 border-t-2 border-red-500/60"
                     >
                         <span className="text-lg leading-none" aria-hidden>💀</span>
                         <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-widest text-red-100">Eliminado</span>
                         <span className="text-[9px] font-bold text-red-200/90 text-center leading-tight">Tu número salió en la tómbola</span>
                     </motion.div>
                 )}
             </AnimatePresence>
         </div>
       );
   }

   return (
      <div className={`relative flex flex-col bg-white rounded-xl shadow-lg border-2 overflow-hidden transition-all ${isMyCard ? 'border-blue-500 scale-105 shadow-blue-200' : 'border-slate-200'} ${hasWon && gameMode !== 'single' ? 'ring-4 ring-yellow-400 bg-yellow-50' : ''}`}>
         {/* Name Banner */}
         <div className={`px-2 py-1.5 text-center text-[10px] font-black uppercase tracking-widest text-white truncate shadow-sm shrink-0 ${isMyCard ? 'bg-blue-600' : hasWon && gameMode !== 'single' ? 'bg-yellow-500' : 'bg-slate-800'}`}>
            {playerName}
         </div>

         {/* Board Header B-I-N-G-O */}
         <div className="grid grid-cols-5 bg-slate-100 border-b border-slate-200 shrink-0">
            {['B', 'I', 'N', 'G', 'O'].map((l, i) => (
                <div key={i} className={`text-center py-1 text-[11px] font-black ${bColors[i]}`}>{l}</div>
            ))}
         </div>

         {/* Board Grid */}
         <div className="grid grid-cols-5 grid-rows-5 gap-px bg-slate-200 flex-1 p-px">
            {board.map((cell, idx) => {
               const isCenter = idx === 12;
               const isMarked = cell.id === 0 || markSet.has(cell.id);
               return (
                  <button 
                     key={idx}
                     type="button"
                     disabled={!isMyCard}
                     onClick={() => isMyCard && !isCenter && cell.id !== 0 && onMark?.(cell.id)}
                     className={`relative flex items-center justify-center p-0.5 aspect-square bg-white hover:bg-slate-50 transition-colors w-full h-full overflow-hidden`}
                  >
                     {isCenter ? (
                        <span className="text-[10px] sm:text-xs font-black text-rose-500 transform -rotate-12 leading-none">FREE</span>
                     ) : (
                        <span className={`text-xs sm:text-sm font-bold ${isMarked ? 'text-slate-300' : 'text-slate-800'}`}>{cell.number}</span>
                     )}
                     {/* Marker chip */}
                     {isMarked && (
                        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className={`absolute inset-0.5 rounded-full shadow-sm opacity-90 ${isCenter ? 'bg-rose-500' : 'bg-sky-500'}`} />
                     )}
                  </button>
               );
            })}
         </div>

         {/* Winner Overlay */}
         <AnimatePresence>
             {hasWon && gameMode !== 'single' && (
                 <motion.div initial={{ opacity:0, scale:0.8 }} animate={{ opacity:1, scale:1 }} className="absolute inset-0 bg-white/40 backdrop-blur-[2px] flex items-center justify-center z-10 pointer-events-none px-1">
                     <span className="text-xl sm:text-2xl md:text-3xl font-black text-yellow-500 drop-shadow-[0_2px_2px_rgba(0,0,0,0.5)] transform -rotate-12 text-center leading-tight">{winOverlayText}</span>
                 </motion.div>
             )}
         </AnimatePresence>
      </div>
   );
}


export function BingoFullStage({
  currentCard,
  historyProp,
  maxPlayers,
  approvedPlayers,
  registrationOpen,
  gameStarted,
  currentUserId,
  currentUserName,
  onRequestJoin,
  onRerollCarton,
  onMarkCard,
  allCartonSeeds,
  allPlayerMarks,
  hostName,
  gameMode,
  winOrder = [],
  prizes = [],
}: BingoFullStageProps) {
  
  const myPlayerInfo = approvedPlayers.find(p => p.id === currentUserId);
  const amIApproved = myPlayerInfo?.status === 'approved';
  const amIPending = myPlayerInfo?.status === 'pending';
  const approvedCount = approvedPlayers.filter((p) => p.status === 'approved').length;
  const pendingCount = approvedPlayers.filter((p) => p.status === 'pending').length;
  
  // Parse ball info for styling
  const parseBall = (n: number | null) => {
    if (n === null || n < 1 || n > 75) return null;
    let b = 'B', c = 'bg-blue-500';
    if (n <= 15) { b = 'B'; c = 'bg-blue-500'; }
    else if (n <= 30) { b = 'I'; c = 'bg-red-500'; }
    else if (n <= 45) { b = 'N'; c = 'bg-white text-slate-900 border-2 border-slate-300'; }
    else if (n <= 60) { b = 'G'; c = 'bg-green-500'; }
    else { b = 'O'; c = 'bg-yellow-400 text-slate-900'; }
    return { letter: b, number: n, color: c };
  };

  const currentBallData = parseBall(currentCard);
  const historyData = historyProp.slice(0, 15).map(parseBall).filter(Boolean) as any[];

  return (
    <div className="absolute inset-0 z-50 flex flex-col overflow-hidden bg-slate-50 select-none font-sans">
      
      {/* HEADER: Bright, Festive "Bingo Party" Header */}
      <div className="w-full shrink-0 flex items-center justify-between px-6 py-4 bg-white border-b border-slate-200 shadow-sm z-20">
         
         {/* Left: Branding & Current Game Info */}
         <div className="flex flex-col items-start min-w-[150px]">
            <h1 className="text-2xl font-black text-slate-800 tracking-tighter uppercase leading-none mb-1">Bingo<span className="text-rose-500">Party</span></h1>
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest bg-slate-100 px-2 py-1 rounded-md">
               {gameMode === 'full' ? 'Cartón Lleno' : gameMode === 'lines' ? '5 Líneas' : 'Supervivencia'}
               {gameStarted
                  ? gameMode === 'single' && winOrder.length === 1
                     ? ` · Finalizó — ${approvedPlayers.find((p) => p.id === winOrder[0])?.name ?? 'Ganador'}`
                     : ' · En curso'
                  : ''}
            </span>
         </div>

         {/* Center: Current Big Ball (if started) */}
         <div className="flex bg-slate-100 rounded-full pr-6 pl-2 py-2 items-center gap-4 border border-slate-200 shadow-inner">
             {currentBallData ? (
                 <motion.div key={currentCard} initial={{ scale:0, rotate:-180 }} animate={{ scale:1, rotate:0 }} transition={{ type: "spring" }} className={`w-16 h-16 rounded-full flex flex-col items-center justify-center shadow-lg ${currentBallData.color.includes('border') ? currentBallData.color : currentBallData.color + ' text-white'}`}>
                    <span className="text-[10px] font-black uppercase leading-none opacity-80">{currentBallData.letter}</span>
                    <span className="text-3xl font-black leading-none">{currentBallData.number}</span>
                 </motion.div>
             ) : (
                 <div className="w-16 h-16 rounded-full border-2 border-dashed border-slate-300 flex items-center justify-center bg-white text-slate-400">
                    <span className="text-xs font-bold uppercase">Ready</span>
                 </div>
             )}
             
             {/* History strip */}
             <div className="flex gap-2">
                 {historyData.map((ball, i) => (
                    <motion.div 
                      key={historyProp[i] + '-' + i}
                      initial={{ opacity:0, x:20 }} animate={{ opacity:1, x:0 }}
                      className={`w-12 h-12 rounded-full flex flex-col items-center justify-center shadow-md border border-black/10 transition-all ${ball.color.includes('text-') ? ball.color : ball.color + ' text-white'}`}
                    >
                       <span className="text-[8px] font-black uppercase leading-none opacity-80">{ball.letter}</span>
                       <span className="text-lg font-black leading-none">{ball.number}</span>
                    </motion.div>
                 ))}
                 {historyProp.length === 0 && (
                    <span className="text-sm font-bold text-slate-400 tracking-wider">Esperando números...</span>
                 )}
             </div>
         </div>

         {/* Right: Join action or Audience count — mismo criterio que BingoSpectatorPanel: si el host deja inscripciones abiertas, se puede solicitar aunque ya haya bola (vista gigante no debe bloquear la entrada) */}
         <div className="min-w-[150px] flex justify-end">
            {registrationOpen && !amIApproved ? (
               <button 
                  type="button"
                  onClick={onRequestJoin}
                  disabled={amIPending}
                  className={`px-6 py-3 rounded-full font-black text-sm uppercase tracking-widest shadow-md transition-all ${amIPending ? 'bg-amber-100 text-amber-600 border-2 border-amber-300' : 'bg-blue-600 hover:bg-blue-500 text-white'}`}
               >
                  {amIPending ? 'Aprobando...' : 'Solicitar lugar'}
               </button>
            ) : (
               <div className="flex flex-col items-end gap-0.5">
                  <div className="flex items-center gap-2 bg-slate-100 px-4 py-2 rounded-xl text-slate-600 font-bold border border-slate-200">
                     <Users className="w-4 h-4" /> {approvedCount} / {maxPlayers}
                  </div>
                  {pendingCount > 0 && (
                     <span className="text-[9px] font-black uppercase tracking-wide text-amber-600">
                        +{pendingCount} pendiente{pendingCount !== 1 ? 's' : ''}
                     </span>
                  )}
               </div>
            )}
         </div>
      </div>

      {/* MAIN: Grid of players' cards */}
      <div className="flex-1 overflow-y-auto w-full p-6">
          {approvedPlayers.length === 0 ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-4 text-slate-400">
                  <span className="text-6xl mb-2">🎈</span>
                  <h2 className="text-2xl font-black uppercase tracking-widest text-slate-300">Sala Vacía</h2>
                  <p className="font-medium text-slate-500 max-w-sm text-center">Aún no hay jugadores registrados. Si eres el Host, espera a que ingresen.</p>
              </div>
          ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6 max-w-[1600px] mx-auto auto-rows-fr">
                  {approvedPlayers.map((player) => {
                      const seed = allCartonSeeds[player.id];
                      const marks = allPlayerMarks[player.id] || [];
                      const isMe = player.id === currentUserId;

                      if (player.status === 'pending') {
                          return <PendingPlayerFicha key={player.id} playerName={player.name} isMe={isMe} />;
                      }

                      if (gameMode !== 'single' && seed == null) {
                          return <AssigningCartonFicha key={player.id} playerName={player.name} isMe={isMe} />;
                      }

                      const effectiveSeed = seed ?? 0;
                      const wo = winOrder.indexOf(player.id);
                      const finishPlace = wo >= 0 ? wo + 1 : 0;

                      return (
                          <MiniBingoCard 
                             key={player.id}
                             playerName={player.name}
                             seed={effectiveSeed}
                             marks={marks}
                             gameMode={gameMode}
                             currentBall={currentCard}
                             history={historyProp}
                             isMyCard={isMe}
                             onMark={onMarkCard}
                             finishPlace={finishPlace}
                          />
                      );
                  })}
              </div>
          )}
      </div>

      {/* Marquee de premios en la parte inferior */}
      <GamePrizesMarquee prizes={prizes} variant="marquee" />

    </div>
  );
}
