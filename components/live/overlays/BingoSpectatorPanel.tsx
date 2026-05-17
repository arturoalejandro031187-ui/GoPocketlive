'use client';

import React, { useState, useCallback, useMemo } from 'react';
import { Sparkles, Users, Clock, CheckCircle2, AlertCircle } from 'lucide-react';
import { motion } from 'framer-motion';

import { BINGO_BALLS } from './BingoBallsData';
import { BingoTablaViewer } from './BingoTablaViewer';
import { BingoPodiumCelebration } from './BingoPodiumCelebration';
import { useMaybeRoomContext } from '@livekit/components-react';
import { bingoPlaceLabel, calculateBingoMissingCards, buildBingoRankedRows, BingoRankedRow } from './bingoBoardSeed';
import type { GamePrize } from '@/components/meeting/HostStateBroadcaster';
import { GamePrizesMarquee } from './GamePrizesMarquee';

export interface BingoSpectatorPanelProps {
  currentBall?: number | null;
  history?: number[];
  maxPlayers?: number;
  players: { id: string; name: string; status: 'pending'|'approved'}[];
  currentUserId?: string;
  currentUserName?: string;
  hostLivekitIdentity?: string;
  registrationOpen?: boolean;
  cartonSeeds?: Record<string, number>;
  playerMarks?: Record<string, number[]>;
  gameMode?: 'full' | 'lines' | 'single';
  winOrder?: string[];
  prizes?: GamePrize[];
}

export function BingoSpectatorPanel({ 
  currentBall = null, history = [], maxPlayers = 10, players, currentUserId, currentUserName,
  hostLivekitIdentity, registrationOpen = false, cartonSeeds = {}, playerMarks = {}, gameMode = 'full',
  winOrder = [], prizes = [],
}: BingoSpectatorPanelProps) {
  const capPlayers = useMemo(
    () =>
      Math.max(
        gameMode === 'single' ? 2 : 1,
        Math.min(24, Number(maxPlayers) > 0 ? Number(maxPlayers) : 10),
      ),
    [maxPlayers, gameMode],
  );
  const [requestStatus, setRequestStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [requestError, setRequestError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'carton' | 'rivales'>('carton');
  const room: any = useMaybeRoomContext();

  const myPlayerState = currentUserId ? players.find(p => p.id === currentUserId) : null;
  const approvedCount = players.filter(p => p.status === 'approved').length;

  const handleRequestJoin = useCallback(async () => {
    setRequestError(null);
    if (!currentUserId) {
      setRequestError('Inicia sesión para solicitar un lugar en la mesa.');
      setRequestStatus('error');
      return;
    }
    if (!room?.localParticipant) {
      setRequestError('No hay conexión con la sala en vivo. Espera unos segundos o recarga.');
      setRequestStatus('error');
      return;
    }
    const payload = {
      type: 'BINGO_JOIN_REQUEST',
      userId: currentUserId,
      user: currentUserName || 'Espectador',
    };
    const data = JSON.stringify(payload);
    const encoder = new TextEncoder();
    const opts: { reliable: boolean; destinationIdentities?: string[] } = { reliable: true };
    if (hostLivekitIdentity) {
      opts.destinationIdentities = [hostLivekitIdentity];
    }
    setRequestStatus('sending');
    try {
      await room.localParticipant.publishData(encoder.encode(data), opts);
      setRequestStatus('sent');
      setTimeout(() => setRequestStatus('idle'), 4000);
    } catch (e) {
      console.error('Failed to request join bingo:', e);
      setRequestStatus('error');
      setRequestError('No se pudo enviar la solicitud. Comprueba tu conexión.');
    }
  }, [room, currentUserId, currentUserName, hostLivekitIdentity]);

  const handleRequestNewCarton = useCallback(async () => {
    if (!currentUserId) return;
    if (!room?.localParticipant) return;
    const payload = {
      type: 'BINGO_REROLL_CARTON',
      userId: currentUserId,
    };
    const data = JSON.stringify(payload);
    const encoder = new TextEncoder();
    const opts: { reliable: boolean; destinationIdentities?: string[] } = { reliable: true };
    if (hostLivekitIdentity) {
      opts.destinationIdentities = [hostLivekitIdentity];
    }
    await room.localParticipant.publishData(encoder.encode(data), opts);
  }, [room, currentUserId, hostLivekitIdentity]);

  const handleMarksChange = useCallback(async (marks: number[]) => {
    if (!currentUserId || !room?.localParticipant) return;
    const payload = {
      type: 'BINGO_MARK_CARD',
      userId: currentUserId,
      marks,
    };
    const encoder = new TextEncoder();
    const opts: { reliable: boolean; destinationIdentities?: string[] } = { reliable: true };
    if (hostLivekitIdentity) {
      opts.destinationIdentities = [hostLivekitIdentity];
    }
    room.localParticipant.publishData(encoder.encode(JSON.stringify(payload)), opts).catch(console.error);
  }, [room, currentUserId, hostLivekitIdentity]);

  const boardSeed = currentUserId != null && cartonSeeds[currentUserId] != null
    ? cartonSeeds[currentUserId]
    : null;

  const bingoGameStarted = useMemo(
    () => currentBall != null || (history?.length ?? 0) > 0,
    [currentBall, history]
  );

  const myMarksFromHost = useMemo((): number[] => {
    if (!currentUserId) return [];
    return playerMarks[currentUserId] || [];
  }, [playerMarks, currentUserId]);

  const globalRankedRows = useMemo(() => {
    const approvedPlayers = players.filter(p => p.status === 'approved');
    if (approvedPlayers.length === 0 || !bingoGameStarted) return [];
    return buildBingoRankedRows(
      approvedPlayers,
      cartonSeeds,
      playerMarks,
      gameMode,
      [...(currentBall ? [currentBall] : []), ...(history || [])],
      winOrder
    );
  }, [players, cartonSeeds, playerMarks, gameMode, bingoGameStarted, currentBall, history, winOrder]);

  const isSurvivorWinner = useMemo(() => {
    if (gameMode !== 'single' || !currentUserId || !bingoGameStarted) return false;
    const survivors = globalRankedRows.filter((r) => !r.eliminated);
    if (survivors.length === 1 && survivors[0].playerId === currentUserId) return true;
    return false;
  }, [gameMode, currentUserId, bingoGameStarted, globalRankedRows]);

  const hasBall = currentBall != null;
  const ballData = hasBall ? BINGO_BALLS.find((b) => b.id === currentBall) : null;
  const myRankRow = globalRankedRows.find(r => r.playerId === currentUserId);

  return (
    <div className="flex flex-col gap-3 w-full max-w-sm mx-auto font-sans relative z-10">
       <BingoPodiumCelebration rankedRows={globalRankedRows} players={players} gameMode={gameMode} />
       {prizes.length > 0 && <GamePrizesMarquee prizes={prizes} variant="sidebar" />}

       {/* Bola al aire — visible para todos los espectadores (misma idea que «carta al aire» en lotería) */}
       <div className="rounded-xl border border-emerald-500/30 bg-[#1e1e24] p-3 shadow-lg shadow-black/25">
         <div className="flex items-center gap-2 mb-3">
           <div className="p-2 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-lg shrink-0">
             <Sparkles className="w-4 h-4 text-white" />
           </div>
           <div className="min-w-0">
             <h4 className="text-xs font-black tracking-wide uppercase text-white">Bingo en vivo</h4>
             <p className="text-[10px] text-emerald-300/90 font-medium">
               {hasBall && ballData
                 ? 'Última bola cantada (igual que el host)'
                 : registrationOpen
                   ? 'Inscripciones abiertas — el juego puede comenzar en cualquier momento'
                   : 'Esperando la primera bola del anfitrión'}
             </p>
           </div>
         </div>
         {hasBall && ballData ? (
           <div className="flex justify-center py-1">
             <div className={`relative w-28 h-28 sm:w-32 sm:h-32 flex flex-col items-center justify-center rounded-full shadow-2xl border-4 overflow-hidden ${ballData.color.replace('bg-', 'border-').split(' ')[0]}`}>
               <div className={`absolute inset-0 ${ballData.color} opacity-90`} />
               <span className={`relative z-10 text-4xl sm:text-5xl font-black tracking-tighter drop-shadow-md ${ballData.color.includes('text-slate') ? 'text-slate-900' : 'text-white'}`}>
                 {ballData.letter}{ballData.number}
               </span>
             </div>
           </div>
         ) : (
           <div className="mx-auto flex min-h-[100px] w-full max-w-[200px] flex-col items-center justify-center bg-gray-800/80 rounded-xl border-2 border-dashed border-emerald-500/40 text-gray-400 px-3 text-center py-5">
             <Sparkles className="w-8 h-8 text-emerald-400/80 mb-2" />
             <span className="text-[10px] font-bold uppercase leading-tight">
               {registrationOpen ? 'Pide tu lugar abajo mientras el host prepara la tómbola' : 'Sin bola aún'}
             </span>
           </div>
         )}
         {(hasBall || (history?.length ?? 0) > 0) && (
           <div className="mt-3 border-t border-white/10 pt-2">
             <h5 className="text-[10px] uppercase font-bold text-gray-400 mb-2 tracking-wider">
               Historial ({history.length}{hasBall ? ' + actual' : ''})
             </h5>
             <div className="flex flex-wrap gap-1.5 justify-center max-h-24 overflow-y-auto scrollbar-thin">
               {history.map((hId, i) => {
                 const b = BINGO_BALLS.find((x) => x.id === hId);
                 if (!b) return null;
                 return (
                   <div
                     key={`${hId}-${i}`}
                     className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-[9px] sm:text-[10px] font-black border shrink-0 ${b.color}`}
                   >
                     {b.letter}{b.number}
                   </div>
                 );
               })}
             </div>
           </div>
         )}
       </div>

       {!myPlayerState ? (
         registrationOpen ? (
           <div className="bg-gradient-to-br from-emerald-900/80 to-[#121215] border border-emerald-500/30 p-4 rounded-xl shadow-2xl flex flex-col gap-3 font-sans">
             <h3 className="text-white text-xs font-black tracking-widest uppercase flex items-center gap-2">
               <Sparkles className="h-4 w-4 text-emerald-400" /> Mesa de Bingo Activa
             </h3>
             <p className="text-emerald-100/70 text-[11px] leading-relaxed">El anfitrión está aceptando solicitudes para jugar {gameMode === 'full' ? 'a cartón lleno' : gameMode === 'single' ? 'una bola directa' : 'líneas'}.</p>
             <div className="flex items-center gap-4 text-[10px] text-emerald-300 font-bold uppercase tracking-widest bg-emerald-950/40 py-2 px-3 rounded-lg border border-emerald-500/20">
               <div className="flex items-center gap-1.5"><Users className="w-3.5 h-3.5" />{approvedCount}/{capPlayers} Inscritos</div>
             </div>
             {requestError && (
               <div className="bg-red-950/50 border border-red-500/30 p-2 rounded-lg flex gap-2 items-start mt-1">
                 <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                 <p className="text-xs text-red-200">{requestError}</p>
               </div>
             )}
             {requestStatus === 'idle' || requestStatus === 'error' ? (
               <button type="button" onClick={handleRequestJoin} disabled={approvedCount >= capPlayers} className="w-full mt-2 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-black text-xs uppercase tracking-widest py-3 rounded-xl shadow-lg shadow-emerald-900/50 transition-all disabled:opacity-50 disabled:cursor-not-allowed border border-emerald-400/50">
                 {approvedCount >= capPlayers ? 'Mesa Llena' : 'Solicitar Lugar'}
               </button>
             ) : requestStatus === 'sending' ? (
               <button type="button" disabled className="w-full mt-2 bg-emerald-600/50 text-white/50 font-black text-xs uppercase tracking-widest py-3 rounded-xl cursor-wait border border-transparent">
                 Solicitando...
               </button>
             ) : (
               <button type="button" disabled className="w-full mt-2 bg-teal-600/30 border border-teal-500 text-teal-300 font-black text-xs uppercase tracking-widest py-3 rounded-xl cursor-default flex items-center justify-center gap-2">
                 <CheckCircle2 className="w-4 h-4" /> Petición Enviada
               </button>
             )}
           </div>
         ) : (
           <div className="rounded-xl border border-white/10 bg-[#1a1c23] p-4 shadow-lg flex flex-col items-center text-center gap-2">
             <Users className="w-9 h-9 text-emerald-500/45" />
             <h4 className="text-[11px] font-black text-white uppercase tracking-wider">Mirando el bingo</h4>
             <p className="text-[10px] text-gray-400 leading-relaxed">
               La bola y el historial los ve todo el mundo. Solo quienes están en la mesa pueden marcar cartón abajo cuando el anfitrión los apruebe.
             </p>
           </div>
         )
       ) : myPlayerState.status === 'pending' ? (
         <div className="bg-[#1a1c23] border border-white/10 p-4 rounded-xl shadow-xl flex flex-col items-center justify-center gap-3 py-6 font-sans">
           <Clock className="w-10 h-10 text-emerald-500 opacity-60 animate-pulse mb-1" />
           <h3 className="text-emerald-400 text-[11px] font-black tracking-widest uppercase">Esperando Aprobación</h3>
           <p className="text-white/40 text-[10px] text-center max-w-[220px] leading-relaxed">Tu petición está en la lista del anfitrión. En breve se te asignará un lugar si hay cupo.</p>
           <div className="mt-1 text-[9px] text-white/30 uppercase tracking-widest font-bold">Cupo: {approvedCount}/{capPlayers}</div>
         </div>
       ) : (
         <>
       <div className="flex bg-[#121215] border border-white/10 rounded-xl overflow-hidden shadow-lg p-1 mx-2 relative z-20">
         <button onClick={() => setActiveTab('carton')} className={`flex-1 py-2 text-[10px] font-black uppercase tracking-widest rounded-lg transition-colors ${activeTab === 'carton' ? 'bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow-md border border-emerald-400/30' : 'text-white/40 hover:text-white/70'}`}>
            Mi Bingo
         </button>
         <button onClick={() => setActiveTab('rivales')} className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-[10px] font-black uppercase tracking-widest rounded-lg transition-colors ${activeTab === 'rivales' ? 'bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow-md border border-emerald-400/30' : 'text-white/40 hover:text-white/70'}`}>
            Mesa <span className="bg-black/30 px-1.5 py-0.5 rounded-full text-[9px]">{approvedCount}</span>
         </button>
       </div>

       <div className="relative w-full h-[360px] sm:h-[400px]">
          {/* TAB: MI CARTÓN */}
          <div className={activeTab === 'carton' ? 'block' : 'hidden'} aria-hidden={activeTab !== 'carton'}>
            <BingoTablaViewer 
              currentBall={currentBall}
              history={history}
              boardSeed={boardSeed}
              onRequestNewCarton={!bingoGameStarted ? handleRequestNewCarton : undefined}
              onMarksChange={handleMarksChange}
              initialMarks={myMarksFromHost}
              gameMode={gameMode}
              currentUserId={currentUserId}
              currentUserName={currentUserName}
              playerRank={myRankRow?.rank || 1}
              allPlayerMarks={playerMarks}
              forceWinnerScreen={isSurvivorWinner}
            />
          </div>

          {/* TAB: RIVALES / LEADERBOARD */}
          <div className={activeTab === 'rivales' ? 'block' : 'hidden'} aria-hidden={activeTab !== 'rivales'}>
             <BingoLeaderboard 
               rows={globalRankedRows} 
               players={players} 
               gameMode={gameMode} 
               currentUserId={currentUserId} 
               gameStarted={bingoGameStarted} 
             />
          </div>
       </div>
         </>
       )}
    </div>
  );
}

function BingoLeaderboard({ rows, players, gameMode, currentUserId, gameStarted }: { rows: BingoRankedRow[], players: BingoSpectatorPanelProps['players'], gameMode: 'full' | 'lines' | 'single', currentUserId?: string, gameStarted: boolean }) {
  if (!gameStarted) {
    return (
      <div className="flex flex-col items-center justify-center h-[340px] px-6 text-center bg-black/40 border border-white/5 mx-2 mt-2 rounded-2xl shadow-inner font-sans">
         <TrophyIcon className="w-10 h-10 text-white/30 mb-4" />
         <p className="text-xs text-white/60 font-medium leading-relaxed">La tabla muestra quién va ganando en tiempo real una vez que el anfitrión saque la primera bola.</p>
         <div className="mt-6 flex flex-wrap justify-center gap-2">
            {players.filter(p => p.status === 'approved').map(p => (
               <div key={p.id} className={`px-3 py-1.5 text-[10px] font-black uppercase tracking-widest rounded-full border ${currentUserId === p.id ? 'bg-amber-500/20 text-amber-400 border-amber-500/30' : 'bg-white/5 text-white/60 border-white/10'}`}>
                  {p.name || 'Anónimo'}
               </div>
            ))}
         </div>
      </div>
    );
  }

  return (
    <div className="mx-2 mt-2 bg-[#09090b] border border-white/10 rounded-2xl shadow-xl h-[340px] sm:h-[380px] flex flex-col overflow-hidden font-sans relative">
      <div className="grid grid-cols-12 gap-2 border-b border-white/10 px-4 py-3 bg-black/60 text-[9px] font-black text-white/50 uppercase tracking-widest shrink-0">
          <div className="col-span-2 text-center">Pos</div>
          <div className="col-span-6">Jugador</div>
          <div className="col-span-4 text-right">{gameMode === 'single' ? 'Estado' : 'Faltan'}</div>
      </div>
      <div className="flex-1 overflow-y-auto scrollbar-hide py-1 relative">
         <div className="absolute inset-0 bg-gradient-to-b from-emerald-500/5 to-transparent pointer-events-none z-0" />
         <motion.div layout className="relative z-10">
          {rows.map((r) => {
              const pInfo = players.find(p => p.id === r.playerId);
              const isWinner = r.faltan === 0;
              const isEliminated = r.eliminated === true;
              const isMe = r.playerId === currentUserId;
              const rankColor = r.rank === 1 ? 'text-yellow-400' : r.rank === 2 ? 'text-slate-300' : r.rank === 3 ? 'text-amber-600' : 'text-white/40';
              return (
                <motion.div layout key={r.playerId} className={`grid grid-cols-12 gap-2 px-4 py-3 border-b border-white/5 items-center text-xs transition-colors ${isWinner ? 'bg-yellow-500/15 border-yellow-500/20 shadow-[0_0_15px_rgba(234,179,8,0.1)_inset]' : isEliminated ? 'opacity-40 grayscale bg-red-900/10' : isMe ? 'bg-emerald-900/10 border-emerald-500/10' : 'hover:bg-white/5'}`}>
                    <div className={`col-span-2 text-center font-black ${rankColor} ${isWinner ? 'text-base drop-shadow-md' : ''}`}>{bingoPlaceLabel(r.rank)}</div>
                    <div className={`col-span-6 font-bold truncate ${isWinner ? 'text-yellow-200' : isEliminated ? 'text-red-400' : isMe ? 'text-white' : 'text-white/80'}`}>
                      {pInfo?.name || r.playerId} {isMe && <span className="text-[8px] uppercase font-black bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded-sm ml-1">Tú</span>}
                    </div>
                    <div className={`col-span-4 text-right font-black tracking-widest ${isWinner ? 'text-yellow-400 drop-shadow-[0_0_5px_rgba(250,204,21,0.8)]' : isEliminated ? 'text-red-500' : 'text-emerald-400'}`}>
                      {gameMode === 'single' ? (isEliminated ? '💀 OUT' : '🔥 SURVIVOR') : (isWinner ? `${bingoPlaceLabel(r.rank)} lugar` : r.faltan)}
                    </div>
                </motion.div>
              )
          })}
         </motion.div>
      </div>
    </div>
  );
}

function TrophyIcon(props: any) { return <Sparkles {...props} />; }
