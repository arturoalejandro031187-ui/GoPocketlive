'use client';

import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Users } from 'lucide-react';
import Image from 'next/image';
import { getBoardCardsFromSeed, loteriaPlaceLabel, buildLoteriaRankedRows, getLoteriaSingleSurvivalWinner } from './loteriaBoardSeed';
import { LOTERIA_CARDS } from './LoteriaCardsData';
import { getLoteriaCardImageCandidates } from './LoteriaCardFace';
import { GamePrizesMarquee } from './GamePrizesMarquee';
import type { GamePrize } from '@/components/meeting/HostStateBroadcaster';

interface LoteriaFullStageProps {
  currentCard: string | null;
  historyProp: number[];
  maxPlayers: number;
  approvedPlayers: { id: string; name: string; status: 'pending'|'approved' }[];
  registrationOpen: boolean;
  gameStarted: boolean;
  currentUserId: string;
  currentUserName: string;
  onRequestJoin: () => void;
  onRerollCarton: () => void; // Not widely used but matching signature
  onMarkCard: (cardId: number) => void;
  allCartonSeeds: Record<string, number>;
  allPlayerMarks: Record<string, number[]>;
  winOrder?: string[];
  hostName: string;
  gameMode: 'full' | 'lines' | 'single';
  prizes?: GamePrize[];
}

/** Jugador en lista pero aún no aprobado */
function PendingPlayerFicha({ playerName, isMe }: { playerName: string; isMe: boolean }) {
  return (
    <div
      className={`relative flex flex-col min-h-[220px] rounded-xl border-2 border-dashed overflow-hidden shadow-md ${isMe ? 'border-amber-500 bg-amber-50/90' : 'border-slate-300 bg-slate-100'}`}
    >
      <div className={`px-2 py-1.5 text-center text-[10px] font-black uppercase tracking-widest text-white shrink-0 ${isMe ? 'bg-amber-600' : 'bg-slate-400'}`}>
        {playerName}
      </div>
      <div className="flex-1 flex flex-col items-center justify-center gap-2 p-4 text-center">
        <span className="text-3xl" aria-hidden>⏳</span>
        <p className="text-[10px] font-black uppercase text-slate-600 tracking-wide leading-snug px-1">
          Pendiente de mesa
        </p>
        <p className="text-[9px] font-medium text-slate-500 leading-snug px-2">
          El anfitrión debe aprobar tu lugar.
        </p>
      </div>
    </div>
  );
}

/** Aprobado pero sin semilla (asignando) */
function AssigningCartonFicha({ playerName, isMe }: { playerName: string; isMe: boolean }) {
  return (
    <div
      className={`relative flex flex-col min-h-[220px] rounded-xl border-2 overflow-hidden shadow-lg ${isMe ? 'border-purple-500 bg-white' : 'border-slate-200 bg-white'}`}
    >
      <div className={`px-2 py-1.5 text-center text-[10px] font-black uppercase tracking-widest text-white shrink-0 ${isMe ? 'bg-purple-600' : 'bg-slate-700'}`}>
        {playerName}
      </div>
      <div className="flex-1 flex flex-col items-center justify-center gap-2 p-4 text-center bg-slate-50">
        <span className="text-2xl animate-pulse" aria-hidden>🎴</span>
        <p className="text-[10px] font-black uppercase text-slate-600 tracking-wide">Asignando tablero…</p>
      </div>
    </div>
  );
}

/** Renderiza un mini-tablero 4x4 hiperdenso de Loteria */
function MiniLoteriaCard({
   playerName,
   seed,
   marks,
   gameMode,
   currentCard,
   history,
   isMyCard,
   onMark,
   finishPlace = 0,
   missingCount = 16,
   isEliminated = false,
   isFinalSurvivalWinner = false,
}: {
   playerName: string;
   seed: number;
   marks: number[];
   gameMode: string;
   currentCard: string | null;
   history: number[];
   isMyCard: boolean;
   onMark: (cardId: number) => void;
   finishPlace?: number;
   missingCount?: number;
   isEliminated?: boolean;
   /** Modo 1 carta: único ganador cuando todos los demás quedaron fuera. */
   isFinalSurvivalWinner?: boolean;
}) {
   const [failedImages, setFailedImages] = useState<Set<number>>(new Set());
   const boardCards = useMemo(() => getBoardCardsFromSeed(seed), [seed]);
   const markSet = useMemo(() => new Set(marks), [marks]);
   
   const hasWon = finishPlace >= 1 && !isEliminated && missingCount === 0;
  const podiumTextTone =
    finishPlace === 1 ? 'text-yellow-500' : finishPlace === 2 ? 'text-slate-300' : finishPlace === 3 ? 'text-amber-700' : 'text-yellow-500';
  const podiumRingTone =
    finishPlace === 1 ? 'ring-yellow-400' : finishPlace === 2 ? 'ring-slate-300' : finishPlace === 3 ? 'ring-amber-700' : 'ring-yellow-400';

   const winOverlayText =
      finishPlace >= 1
         ? `¡${loteriaPlaceLabel(finishPlace)}!`
         : '¡GANA!';

   if (gameMode === 'single') {
       const chosenId = marks.length > 0 ? marks[0] : null;
       const cardData = chosenId ? LOTERIA_CARDS.find(c => c.id === chosenId) : null;
       
       return (
         <div className={`relative flex flex-col items-center min-h-[220px] p-4 pt-10 pb-14 bg-white rounded-xl shadow-lg border-2 overflow-hidden transition-all ${isMyCard ? 'border-purple-500 scale-105 shadow-purple-200' : 'border-slate-200'} ${isEliminated ? 'ring-2 ring-red-500/40 bg-slate-50' : ''}`}>
             <div className={`absolute top-0 left-0 right-0 px-2 py-1.5 text-center text-[10px] font-black uppercase tracking-widest text-white shadow-sm shrink-0 z-20 ${isMyCard ? 'bg-purple-600' : isEliminated ? 'bg-red-700' : 'bg-slate-800'}`}>
                {playerName}
             </div>
             
             <div className="flex-1 flex flex-col items-center justify-center w-full">
                {cardData ? (
                   <div className={`relative w-24 h-32 rounded-lg border flex flex-col items-center justify-center shadow-md bg-[#f8f5eb] overflow-hidden ${isEliminated ? 'border-red-500 opacity-90 grayscale-[50%]' : 'border-slate-300'}`}>
                      {!failedImages.has(cardData.id) ? (
                         <Image
                            src={getLoteriaCardImageCandidates(cardData.id)[0]}
                            alt={cardData.name}
                            fill
                            sizes="96px"
                            quality={60}
                            className="object-cover"
                            onError={() => setFailedImages(prev => new Set(prev).add(cardData.id))}
                         />
                      ) : (
                         <div className="flex flex-col items-center justify-center p-2 text-center">
                            <span className="text-3xl drop-shadow-sm">{cardData.emoji}</span>
                            <span className="text-[10px] font-black text-slate-800 leading-tight mt-1 uppercase mt-2">{cardData.name}</span>
                         </div>
                      )}
                      {hasWon && (
                         <div className="absolute inset-0 bg-emerald-500/20 ring-4 ring-emerald-500 z-10 indicator" />
                      )}
                   </div>
                ) : (
                   <div className="w-24 h-32 rounded-lg border-2 border-dashed border-slate-300 flex flex-col items-center justify-center bg-slate-50 text-slate-400">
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
                         <span className="text-[9px] font-bold text-red-200/90 text-center leading-tight">Tu carta salió del mazo</span>
                     </motion.div>
                 )}
                 {isFinalSurvivalWinner && (
                     <motion.div
                       initial={{ opacity: 0, y: 8 }}
                       animate={{ opacity: 1, y: 0 }}
                       className="absolute bottom-0 left-0 right-0 z-10 pointer-events-none flex flex-col items-center justify-center gap-0.5 bg-gradient-to-t from-amber-950 via-amber-900/95 to-amber-800/90 py-2 px-2 border-t-2 border-amber-400/70"
                     >
                         <span className="text-lg leading-none" aria-hidden>🏆</span>
                         <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-widest text-amber-100 mt-0.5">¡Ganador!</span>
                     </motion.div>
                 )}
                 {!isFinalSurvivalWinner && hasWon && gameMode === 'single' && (
                     <motion.div
                       initial={{ opacity: 0, y: 8 }}
                       animate={{ opacity: 1, y: 0 }}
                       className="absolute bottom-0 left-0 right-0 z-10 pointer-events-none flex flex-col items-center justify-center gap-0.5 bg-gradient-to-t from-emerald-950 via-emerald-900/95 to-emerald-800/90 py-2 px-2 border-t-2 border-emerald-500/60"
                     >
                         <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-widest text-emerald-100 mt-1">¡Sobreviviente!</span>
                     </motion.div>
                 )}
             </AnimatePresence>
         </div>
       );
   }

   return (
      <div className={`relative flex flex-col bg-[#1e1e24] rounded-xl shadow-lg border border-white/5 overflow-hidden transition-all ${isMyCard ? 'border-purple-500 scale-105 shadow-purple-200' : 'border-slate-700/50'} ${hasWon && gameMode !== 'single' ? `ring-4 ${podiumRingTone} bg-yellow-50` : ''}`}>
         {/* Top Banner similar to LoteriaTablaViewer */}
         <div className="flex w-full items-center justify-between px-3 py-2 bg-gradient-to-r from-[#2a2a35] to-[#1e1e24] shadow-sm shrink-0 border-b border-white/5">
            <span className={`text-[11px] font-black uppercase tracking-widest truncate max-w-[60%] ${isMyCard ? 'text-indigo-400' : 'text-white'}`}>{playerName}</span>
            <span className="text-[9px] text-rose-300 font-bold tracking-wide">Faltan {missingCount}</span>
         </div>

         {/* 4x4 Board Grid (No letters header) */}
         <div className="grid grid-cols-4 gap-1 flex-1 p-2 bg-[#1e1e24]">
            {boardCards.map((c, idx) => {
               const isMarked = markSet.has(c.id);
               return (
                  <div 
                     key={idx}
                     className={`relative aspect-[3/4] bg-[#f8f5eb] rounded-md border-2 flex flex-col items-center justify-between p-0.5 overflow-hidden isolate transition-transform shadow-sm ${isMarked ? 'border-[#d32f2f] ring-1 ring-[#d32f2f]/50' : 'border-[#2d2d2d]'}`}
                  >
                     <div className="w-full flex justify-start pl-0.5 z-10 opacity-70">
                       <span className="text-[8px] font-black text-[#d32f2f] font-serif leading-none">{c.id}</span>
                     </div>
                     <div className="relative flex-1 min-h-0 w-full flex items-center justify-center p-0.5 z-0">
                         {!failedImages.has(c.id) ? (
                             <Image
                                 src={getLoteriaCardImageCandidates(c.id)[0]}
                                 className="relative z-[1] object-cover rounded-[2px]"
                                 alt={c.name}
                                 fill
                                 sizes="(max-width: 768px) 60px, 90px"
                                 quality={50}
                                 onError={() => setFailedImages(prev => new Set(prev).add(c.id))}
                             />
                         ) : (
                             <span className="relative z-[1] text-lg opacity-80">{c.emoji}</span>
                         )}
                     </div>

                     {/* Frijol (Bean) Marker overlay */}
                     {isMarked && (
                        <div className="absolute inset-0 z-[2] bg-[#d32f2f]/75 flex items-center justify-center pointer-events-none">
                           <span className="text-sm drop-shadow-md brightness-110">🫘</span>
                        </div>
                     )}
                     <div className="absolute inset-0 bg-gradient-to-tr from-[#f8f5eb]/0 to-[#2d2d2d]/10 -z-10 mix-blend-overlay"></div>
                  </div>
               );
            })}
         </div>

         {/* Winner Overlay */}
         <AnimatePresence>
             {hasWon && gameMode !== 'single' && (
                 <motion.div initial={{ opacity:0, scale:0.8 }} animate={{ opacity:1, scale:1 }} className="absolute inset-0 bg-white/40 backdrop-blur-[2px] flex items-center justify-center z-10 pointer-events-none px-1">
                    <span className={`text-xl sm:text-2xl md:text-3xl font-black ${podiumTextTone} drop-shadow-[0_2px_2px_rgba(0,0,0,0.5)] transform -rotate-12 text-center leading-tight`}>{winOverlayText}</span>
                 </motion.div>
             )}
         </AnimatePresence>
      </div>
   );
}


export function LoteriaFullStage({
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
  winOrder = [],
  hostName,
  gameMode,
  prizes = [],
}: LoteriaFullStageProps) {
  
  const myPlayerInfo = approvedPlayers.find(p => p.id === currentUserId);
  const amIApproved = myPlayerInfo?.status === 'approved';
  const amIPending = myPlayerInfo?.status === 'pending';
  const approvedCount = approvedPlayers.filter((p) => p.status === 'approved').length;
  const pendingCount = approvedPlayers.filter((p) => p.status === 'pending').length;
  
  const currentCardData = currentCard ? LOTERIA_CARDS.find(c => c.id.toString() === currentCard) : null;
  const historyData = historyProp.slice(0, 15).map(id => LOTERIA_CARDS.find(c => c.id === id)).filter(Boolean) as any[];

  // Use the same row ranking logic as the host panel
  const drawnArray = [...historyProp];
  if (currentCard) {
      const parsed = parseInt(currentCard, 10);
      if (!isNaN(parsed)) drawnArray.push(parsed);
  }
  const rankedRows = useMemo(() => {
     return buildLoteriaRankedRows(
        approvedPlayers,
        allCartonSeeds,
        allPlayerMarks,
        gameMode,
        drawnArray,
        winOrder
     );
  }, [approvedPlayers, allCartonSeeds, allPlayerMarks, gameMode, drawnArray, winOrder]);

  const survivalWinnerRow = useMemo(
    () => (gameMode === 'single' ? getLoteriaSingleSurvivalWinner(rankedRows) : null),
    [gameMode, rankedRows],
  );

  return (
    <div className="absolute inset-0 z-50 flex flex-col overflow-hidden bg-[#1e1e24] select-none font-sans text-white">
      
      {/* HEADER: Bright, Festive "Loteria Party" Header */}
      <div className="w-full shrink-0 flex items-center justify-between px-6 py-4 bg-gradient-to-r from-indigo-900 to-purple-900 border-b border-purple-500/30 shadow-xl z-20">
         
         {/* Left: Branding & Current Game Info */}
         <div className="flex flex-col items-start min-w-[150px]">
            <h1 className="text-2xl font-black text-white tracking-tighter uppercase leading-none mb-1">Lotería<span className="text-fuchsia-400">Party</span></h1>
            <span className="text-[10px] font-bold text-indigo-200 uppercase tracking-widest bg-indigo-950/50 px-2 py-1 rounded-md border border-indigo-500/30">
               {gameMode === 'full' ? 'Cartón Lleno' : gameMode === 'lines' ? 'Primera Línea' : 'Supervivencia'}
               {gameStarted ? ' · En curso' : ''}
            </span>
         </div>

         {/* Center: Current drawn card (if started) */}
         <div className="flex bg-black/40 rounded-full pr-6 pl-2 py-2 items-center gap-4 border border-white/10 shadow-inner overflow-hidden max-w-[50%]">
             {currentCardData ? (
                 <motion.div key={currentCard} initial={{ scale:0, rotate:-180 }} animate={{ scale:1, rotate:0 }} transition={{ type: "spring" }} className="w-14 h-20 rounded-md border-2 border-fuchsia-500 flex flex-col items-center justify-center shadow-lg bg-[#f8f5eb] overflow-hidden relative shrink-0">
                    <Image src={getLoteriaCardImageCandidates(currentCardData.id)[0]} alt={currentCardData.name} fill sizes="60px" quality={50} className="object-cover" />
                 </motion.div>
             ) : (
                 <div className="w-14 h-20 rounded-md border-2 border-dashed border-white/20 flex flex-col items-center justify-center bg-black/20 text-white/40 shrink-0">
                    <span className="text-[10px] font-bold uppercase text-center leading-none">Mazo<br/>Listo</span>
                 </div>
             )}
             
             {/* History strip */}
             <div className="flex gap-2 min-w-0 overflow-x-hidden relative">
                 <div className="absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-black/60 to-transparent z-10" />
                 {historyData.map((card, i) => {
                    const failed = false; // Add state array if needed, but normally history uses getLoteriaCardImageCandidates
                    return (
                    <motion.div 
                      key={`${historyProp[i]}-${i}`}
                      initial={{ opacity:0, x:20 }} animate={{ opacity:1, x:0 }}
                      className="w-10 h-14 rounded overflow-hidden shadow-md border border-white/10 shrink-0 relative bg-[#f8f5eb]"
                    >
                       <Image src={getLoteriaCardImageCandidates(card.id)[0]} alt={card.name} fill sizes="(max-width: 768px) 60px, 90px" quality={50} className="object-cover" />
                    </motion.div>
                    );
                 })}
                 {historyProp.length === 0 && (
                    <span className="text-sm font-bold text-white/30 tracking-wider">Esperando cartas...</span>
                 )}
             </div>
         </div>

         {/* Right: Join action or Audience count */}
         <div className="min-w-[150px] flex justify-end">
            {registrationOpen && !amIApproved ? (
               <button 
                  type="button"
                  onClick={onRequestJoin}
                  disabled={amIPending}
                  className={`px-6 py-3 rounded-full font-black text-sm uppercase tracking-widest shadow-md transition-all ${amIPending ? 'bg-amber-900/40 text-amber-300 border border-amber-500/50' : 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white shadow-fuchsia-500/20'}`}
               >
                  {amIPending ? 'Aprobando...' : 'Pedir lugar'}
               </button>
            ) : (
               <div className="flex flex-col items-end gap-1">
                  <div className="flex items-center gap-2 bg-black/40 px-4 py-2 rounded-xl text-white/90 font-bold border border-white/10 shadow-inner">
                     <Users className="w-4 h-4 text-indigo-400" /> {approvedCount} / {maxPlayers}
                  </div>
                  {pendingCount > 0 && (
                     <span className="text-[9px] font-black uppercase tracking-wide text-fuchsia-400 bg-black/40 px-2 py-0.5 rounded-full mt-0.5 border border-white/5">
                        +{pendingCount} pendiente{pendingCount !== 1 ? 's' : ''}
                     </span>
                  )}
               </div>
            )}
         </div>
      </div>

      {/* MAIN: Grid of players' boards */}
      <div className="flex-1 overflow-y-auto w-full p-6">
          {approvedPlayers.length === 0 ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-4 text-white/20">
                  <span className="text-6xl mb-2 grayscale opacity-50">🃏</span>
                  <h2 className="text-2xl font-black uppercase tracking-widest text-white/30">Mesa Orientativa</h2>
                  <p className="font-medium text-white/30 max-w-sm text-center">Aún no hay jugadores registrados. Si eres el Host, espera a que ingresen.</p>
              </div>
          ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-6 max-w-[2000px] mx-auto auto-rows-fr">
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
                      
                      // Buscamos su rango y estado
                      const rowData = rankedRows.find(r => r.playerId === player.id);
                      const finishPlace = rowData?.rank || 0;
                      const missingCount = rowData?.faltan ?? 16;
                      const isEliminated = rowData?.eliminated ?? false;
                      const isFinalSurvivalWinner =
                        gameMode === 'single' &&
                        approvedCount >= 2 &&
                        survivalWinnerRow?.playerId === player.id;

                      return (
                          <MiniLoteriaCard 
                             key={player.id}
                             playerName={player.name}
                             seed={effectiveSeed}
                             marks={marks}
                             gameMode={gameMode}
                             currentCard={currentCard}
                             history={historyProp}
                             isMyCard={isMe}
                             onMark={onMarkCard}
                             finishPlace={finishPlace}
                             missingCount={missingCount}
                             isEliminated={isEliminated}
                             isFinalSurvivalWinner={isFinalSurvivalWinner}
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
