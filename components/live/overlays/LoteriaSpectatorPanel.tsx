'use client';

import React, { useState, useCallback, useMemo } from 'react';
import { Sparkles } from 'lucide-react';

import { LoteriaCardFace, getLoteriaCardImageCandidates } from './LoteriaCardFace';
import { LOTERIA_CARDS } from './LoteriaCardsData';

/** Misma información que el panel del host, en la barra derecha del espectador (rifa). */
import { LoteriaTablaViewer } from './LoteriaTablaViewer';
import { LoteriaPodiumCelebration } from './LoteriaPodiumCelebration';
import { useMaybeRoomContext } from '@livekit/components-react';
import { Users, Clock, CheckCircle2, AlertCircle } from 'lucide-react';
import { motion } from 'framer-motion';
import Image from 'next/image';
import type { GamePrize } from '@/components/meeting/HostStateBroadcaster';
import { GamePrizesMarquee } from './GamePrizesMarquee';
import {
  getBoardCardsFromSeed,
  loteriaPlaceLabel,
  calculateLoteriaMissingCards,
  buildLoteriaRankedRows,
  getLoteriaSingleSurvivalWinner,
  type LoteriaRankedRow,
} from './loteriaBoardSeed';

export interface LoteriaSpectatorPanelProps {
  currentCard?: string | null;
  history?: number[];
  maxPlayers?: number;
  players: { id: string; name: string; status: 'pending'|'approved'}[];
  currentUserId?: string;
  currentUserName?: string;
  /** Identidad LiveKit del host (mismo UUID que el token del anfitrión) — envío directo del paquete de datos */
  hostLivekitIdentity?: string;
  /** El host abrió inscripciones antes de la primera carta */
  registrationOpen?: boolean;
  /** Semillas de cartón por userId (desde el host) */
  cartonSeeds?: Record<string, number>;
  /** Marcas hechas por los jugadores (desde el host) */
  playerMarks?: Record<string, number[]>;
  /** Modo de juego elegido por el anfitrión */
  gameMode?: 'full' | 'lines' | 'single';
  /** Orden de llegada del host para podio sin empates (full/líneas) */
  winOrder?: string[];
  /** Premios configurados para el evento */
  prizes?: GamePrize[];
}

export function LoteriaSpectatorPanel({ 
  currentCard = null, history = [], maxPlayers = 10, players, currentUserId, currentUserName,
  hostLivekitIdentity, registrationOpen = false, cartonSeeds = {}, playerMarks = {}, gameMode = 'full', winOrder = [],
  prizes = [],
}: LoteriaSpectatorPanelProps) {
  const capPlayers = useMemo(
    () =>
      Math.max(
        gameMode === 'single' ? 2 : 1,
        Math.min(24, Number(maxPlayers) > 0 ? Number(maxPlayers) : 10),
      ),
    [maxPlayers, gameMode],
  );
  const [failedCardImages, setFailedCardImages] = useState<Set<number>>(new Set());
  const [requestStatus, setRequestStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [requestError, setRequestError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'carton' | 'rivales'>('carton');
  const room: any = useMaybeRoomContext();

  const handleCardImageError = (id: number, el: HTMLImageElement) => {
    const candidates = getLoteriaCardImageCandidates(id);
    const nextTry = Number(el.dataset.tryIdx || '0') + 1;
    if (nextTry < candidates.length) {
      el.dataset.tryIdx = String(nextTry);
      el.src = candidates[nextTry];
      return;
    }
    setFailedCardImages((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  const myPlayerState = currentUserId ? players.find(p => p.id === currentUserId) : null;
  const approvedCount = players.filter(p => p.status === 'approved').length;
  const hasCard = !!currentCard && String(currentCard).trim() !== '';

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
      type: 'LOTERIA_JOIN_REQUEST',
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
      console.error('Failed to request join loteria:', e);
      setRequestStatus('error');
      setRequestError('No se pudo enviar la solicitud. Comprueba tu conexión.');
    }
  }, [room, currentUserId, currentUserName, hostLivekitIdentity]);

  const handleRequestNewCarton = useCallback(async () => {
    if (!currentUserId) return;
    if (!room?.localParticipant) return;
    const payload = {
      type: 'LOTERIA_REROLL_CARTON',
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
      type: 'LOTERIA_MARK_CARD',
      userId: currentUserId,
      marks,
    };
    const encoder = new TextEncoder();
    const opts: { reliable: boolean; destinationIdentities?: string[] } = { reliable: true };
    if (hostLivekitIdentity) {
      opts.destinationIdentities = [hostLivekitIdentity];
    }
    // we don't await because it shouldn't block UI interactions
    room.localParticipant.publishData(encoder.encode(JSON.stringify(payload)), opts).catch(console.error);
  }, [room, currentUserId, hostLivekitIdentity]);

  const boardSeed = currentUserId != null && cartonSeeds[currentUserId] != null
    ? cartonSeeds[currentUserId]
    : null;

  /** Con carta al aire o historial, la partida ya comenzó: no se puede cambiar de cartón. */
  const loteriaGameStarted = useMemo(
    () =>
      (!!currentCard && String(currentCard).trim() !== '') ||
      (history?.length ?? 0) > 0,
    [currentCard, history]
  );

  const myMarksFromHost = useMemo((): number[] => {
    if (!currentUserId) return [];
    const m = playerMarks[currentUserId];
    return Array.isArray(m) ? m.filter((n) => typeof n === 'number' && Number.isFinite(n)) : [];
  }, [currentUserId, playerMarks]);

  const globalRankedRows = useMemo(() => {
    const drawn = [...history];
    if (currentCard) {
      const parsed = parseInt(currentCard, 10);
      if (!isNaN(parsed)) drawn.push(parsed);
    }
    return buildLoteriaRankedRows(players, cartonSeeds, playerMarks, gameMode, drawn, winOrder);
  }, [players, cartonSeeds, playerMarks, gameMode, history, currentCard, winOrder]);

  const approvedCountForSurvival = useMemo(
    () => players.filter((p) => p.status === 'approved').length,
    [players],
  );

  /** Último en pie con carta viva (no cuenta quienes siguen eligiendo carta). */
  const isSurvivorWinner = useMemo(() => {
    if (gameMode !== 'single' || !loteriaGameStarted) return false;
    if (approvedCountForSurvival < 2) return false;
    const w = getLoteriaSingleSurvivalWinner(globalRankedRows);
    return w != null && w.playerId === currentUserId;
  }, [gameMode, loteriaGameStarted, approvedCountForSurvival, globalRankedRows, currentUserId]);

  /** Mismo criterio que el orden / eliminados: incluye carta al aire + historial. */
  const podiumRows = useMemo(() => {
    const drawn = [...history];
    if (currentCard) {
      const parsed = parseInt(currentCard, 10);
      if (!isNaN(parsed)) drawn.push(parsed);
    }
    return buildLoteriaRankedRows(players, cartonSeeds, playerMarks, gameMode, drawn, winOrder);
  }, [players, cartonSeeds, playerMarks, gameMode, history, currentCard, winOrder]);

  return (
    <div className="flex flex-col gap-3">
      <LoteriaPodiumCelebration rows={podiumRows} gameMode={gameMode} />
      {prizes.length > 0 && <GamePrizesMarquee prizes={prizes} variant="sidebar" />}
      {/* Banner Principal del Spectator */}
      <div className="rounded-xl border border-emerald-500/30 bg-[#1e1e24] p-3 shadow-lg shadow-black/25">
        <div className="flex items-center gap-2 mb-3">
          <div className="p-2 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-lg shrink-0">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-black tracking-wide uppercase text-white">Lotería Interactiva</h4>
            <p className="text-[10px] text-emerald-300/90 font-medium">
              {hasCard
                ? 'Carta al aire (igual que el host)'
                : registrationOpen
                  ? 'Inscripciones abiertas — el juego aún no comienza'
                  : 'Esperando carta del anfitrión'}
            </p>
          </div>
        </div>
        {hasCard ? (
          <LoteriaCardFace cardIdStr={String(currentCard)} variant="sidebar" />
        ) : (
          <div className="mx-auto flex min-h-0 w-full max-w-[200px] flex-col items-center justify-center bg-gray-800/80 aspect-[3/4] rounded-xl border-2 border-dashed border-violet-500/40 text-gray-400 max-h-[200px] px-3 text-center">
            <Sparkles className="w-8 h-8 text-violet-400/80 mb-2" />
            <span className="text-[10px] font-bold uppercase leading-tight">
              {registrationOpen ? 'Pide tu lugar abajo mientras el host prepara el mazo' : 'Sin carta aún'}
            </span>
          </div>
        )}
        {(hasCard || history.length > 0) && (
        <div className="mt-3 border-t border-white/10 pt-2">
          <h5 className="text-[10px] uppercase font-bold text-gray-400 mb-2 tracking-wider">Historial ({history.length})</h5>
          <div className="grid grid-cols-4 gap-1.5">
            {history.map((cardId) => {
              const c = LOTERIA_CARDS.find((x) => x.id === cardId);
              if (!c) return null;
              return (
                  <div key={c.id} className={`aspect-[3/4] rounded-[1px] relative overflow-hidden border border-white/20 opacity-100`}>
                     <Image
                       src={getLoteriaCardImageCandidates(c.id)[0]}
                       alt={c.name}
                       className="object-cover rounded-[1px]"
                       fill
                       sizes="30px"
                       quality={40}
                     />
                  </div>
              );
            })}
          </div>
        </div>
        )}
      </div>

      {/* Control de Sala de Espera y Tabla */}
      {!myPlayerState ? (
        <div className="rounded-xl border border-indigo-500/30 bg-[#1e1e24] p-4 shadow-lg flex flex-col items-center justify-center text-center gap-3">
          <div className="w-12 h-12 rounded-full bg-indigo-500/20 flex items-center justify-center mb-1">
            <Users className="w-6 h-6 text-indigo-400" />
          </div>
          <h4 className="text-sm font-black text-white uppercase tracking-wider">Mesa de Lotería</h4>
          <p className="text-[11px] text-gray-400">
            El anfitrión ha limitado el número de jugadores para esta partida. ({approvedCount}/{capPlayers} asientos ocupados)
          </p>
          {requestError && (
            <div className="flex items-start gap-2 text-left w-full rounded-lg bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-[11px] text-rose-100">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{requestError}</span>
            </div>
          )}
          <button 
            type="button"
            onClick={() => void handleRequestJoin()}
            disabled={approvedCount >= capPlayers || requestStatus === 'sending' || !currentUserId}
            className={`mt-2 w-full py-2.5 rounded-lg text-xs font-black tracking-widest uppercase transition-all shadow-lg ${
              approvedCount >= capPlayers
                ? 'bg-gray-800 text-gray-500 cursor-not-allowed border border-gray-700'
                : !currentUserId
                  ? 'bg-gray-800 text-gray-500 cursor-not-allowed border border-gray-700'
                  : requestStatus === 'sending'
                    ? 'bg-indigo-800 text-indigo-200 cursor-wait border border-indigo-600'
                    : 'bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white border border-indigo-400/30 active:scale-95'
            }`}
          >
            {approvedCount >= capPlayers
              ? 'Sala Llena'
              : !currentUserId
                ? 'Inicia sesión para solicitar'
                : requestStatus === 'sending'
                  ? 'Enviando…'
                  : requestStatus === 'sent'
                    ? 'Solicitud enviada ✓'
                    : 'Solicitar Entrada'}
          </button>
          {!currentUserId && (
            <p className="text-[10px] text-amber-200/80">Debes iniciar sesión para que el anfitrión pueda identificarte.</p>
          )}
        </div>
      ) : myPlayerState.status === 'pending' ? (
        <div className="rounded-xl border border-amber-500/30 bg-[#1e1e24] p-5 shadow-lg flex flex-col items-center justify-center text-center gap-3">
          <motion.div 
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 4, ease: "linear" }}
            className="mb-1"
          >
            <Clock className="w-10 h-10 text-amber-400" />
          </motion.div>
          <h4 className="text-sm font-black text-amber-100 uppercase tracking-wider">En lista de espera</h4>
          <p className="text-[11px] text-amber-200/60">
            Tu solicitud fue enviada al anfitrión. Esperando autorización para generar tu tabla...
          </p>
        </div>
      ) : (
        <>
          <div className="flex w-full items-center gap-1 rounded-lg bg-gray-900/50 p-1 mt-1 border border-gray-700/50">
            <button
              onClick={() => setActiveTab('carton')}
              className={`flex-1 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-md transition-all ${
                activeTab === 'carton' ? 'bg-indigo-600 shadow text-white' : 'text-gray-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              Mi Cartón
            </button>
            <button
              onClick={() => setActiveTab('rivales')}
              className={`flex-1 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-md transition-all flex items-center justify-center gap-1 ${
                activeTab === 'rivales' ? 'bg-fuchsia-600 shadow text-white' : 'text-gray-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              Posiciones
            </button>
          </div>
          
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/20 rounded-lg shadow-inner w-fit self-center">
            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
            <span className="text-[9px] font-black uppercase text-emerald-400 tracking-wider">¡Entrada Autorizada!</span>
          </div>

          {/* Ambas vistas montadas: al ocultar «Mi cartón» no se pierden los frijolitos al volver de Posiciones */}
          <div className={activeTab === 'carton' ? 'block' : 'hidden'} aria-hidden={activeTab !== 'carton'}>
            <LoteriaTablaViewer
              currentCard={currentCard}
              history={history}
              boardSeed={boardSeed}
              onRequestNewCarton={loteriaGameStarted ? undefined : handleRequestNewCarton}
              onMarksChange={handleMarksChange}
              initialMarks={myMarksFromHost}
              gameMode={gameMode}
              currentUserId={currentUserId}
              currentUserName={currentUserName}
              playerRank={globalRankedRows.find(r => r.playerId === currentUserId)?.rank || 1}
              allPlayerMarks={playerMarks}
              forceWinnerScreen={isSurvivorWinner}
            />
          </div>

          <div className={activeTab === 'rivales' ? 'block' : 'hidden'} aria-hidden={activeTab !== 'rivales'}>
             <LoteriaLeaderboard 
               players={players} 
               cartonSeeds={cartonSeeds} 
               allPlayerMarks={playerMarks} 
               currentUserId={currentUserId}
               gameMode={gameMode}
               rankedRows={globalRankedRows}
             />
          </div>
        </>
      )}
    </div>
  );
}

// ─── Componente Rivales ────────────────────────────────────────────────────────

function LoteriaLeaderboard({
  players, cartonSeeds, allPlayerMarks, currentUserId, gameMode = 'full', rankedRows,
}: {
  players: LoteriaSpectatorPanelProps['players'];
  cartonSeeds: Record<string, number>;
  allPlayerMarks: Record<string, number[]>;
  currentUserId?: string;
  gameMode?: 'full' | 'lines' | 'single';
  rankedRows: LoteriaRankedRow[];
}) {
  const approvedPlayers = useMemo(() => players.filter(p => p.status === 'approved'), [players]);
  const survivalWinnerId = useMemo(
    () => (gameMode === 'single' ? getLoteriaSingleSurvivalWinner(rankedRows)?.playerId : undefined),
    [gameMode, rankedRows],
  );

  const rowsData = useMemo(() => {
    return rankedRows
      .map((row) => {
        const seed = cartonSeeds[row.playerId];
        if (seed == null) return null;
        const p = approvedPlayers.find((ap) => ap.id === row.playerId);
        if (!p) return null;
        const marks = new Set(allPlayerMarks[row.playerId] || []);
        const boardCards = getBoardCardsFromSeed(seed);
        return {
          player: p,
          seed,
          marks,
          boardCards,
          markCount: row.markCount,
          faltan: row.faltan,
          rank: row.rank,
          eliminated: row.eliminated,
          isMe: p.id === currentUserId,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x != null);
  }, [approvedPlayers, cartonSeeds, allPlayerMarks, currentUserId, rankedRows]);

  if (approvedPlayers.length === 0) {
    return <div className="text-center py-6 text-[11px] text-gray-500 uppercase tracking-widest font-black">No hay jugadores</div>;
  }

  if (rowsData.length === 0) {
    return (
      <div className="text-center py-6 text-[11px] text-gray-500 font-medium px-2">
        Aún no hay cartones asignados. Cuando el anfitrión apruebe jugadores, verás el orden aquí.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 p-1 max-h-[480px] overflow-y-auto live-scroll">
      <div className="rounded-xl border border-amber-500/25 bg-gradient-to-br from-amber-950/40 to-black/30 p-3 shadow-inner">
        <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-200/90 mb-2.5">
          Orden en la mesa
        </h4>
        <ol className="flex flex-col gap-2 list-none m-0 p-0">
          {rowsData.map((row) => (
            <li
              key={row.player.id}
              className={`flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-lg border bg-black/20 px-2.5 py-2 text-left ${
                row.isMe ? 'border-indigo-500/50 bg-indigo-500/10' : 'border-white/10'
              } ${row.eliminated ? 'opacity-40 grayscale pointer-events-none' : ''}`}
            >
              {row.eliminated ? (
                <span className="text-[11px] font-black text-red-500 shrink-0">💀 OUT</span>
              ) : (
                <span className="text-[11px] font-black text-amber-300 shrink-0">{loteriaPlaceLabel(row.rank)}</span>
              )}

              <span className={`text-[11px] font-bold truncate min-w-0 ${row.eliminated ? 'text-gray-500 line-through' : 'text-white'}`}>
                {row.isMe ? 'Tú' : `— ${row.player.name}`}
              </span>

              {gameMode === 'single' ? (
                row.eliminated ? null : (
                    row.faltan === 1 ? (
                      <span className="ml-auto text-[9px] font-black uppercase text-gray-500 shrink-0">Eligiendo...</span>
                    ) : survivalWinnerId === row.player.id ? (
                      <span className="ml-auto text-[9px] font-black uppercase text-amber-300 shrink-0">Ganador</span>
                    ) : (
                      <span className="ml-auto text-[9px] font-black uppercase text-emerald-400 shrink-0">Superviviente</span>
                    )
                )
              ) : (
                <span className="ml-auto text-[10px] font-black uppercase text-rose-300 shrink-0">
                  Faltan {row.faltan}
                </span>
              )}
            </li>
          ))}
        </ol>
      </div>

      {gameMode !== 'single' && (
      <div className="grid grid-cols-2 gap-3 mt-2">
        {rowsData.map(({ player: p, marks, boardCards, isMe, faltan, rank }) => (
          <div
            key={p.id}
            className={`flex flex-col gap-2 bg-[#1e1e24] border ${isMe ? 'border-indigo-500/50' : 'border-white/10'} rounded-xl p-2 shadow items-center relative overflow-hidden`}
          >
            {/* The Board */}
            <div className="w-full grid grid-cols-4 gap-[2px] bg-black/40 p-1.5 rounded-lg border border-white/5 relative z-10">
              {boardCards.map((c) => {
                const isMarked = marks.has(c.id);
                return (
                  <div
                    key={c.id}
                    className={`aspect-[3/4] rounded-[1px] relative overflow-hidden ${isMarked ? 'border border-[#d32f2f] ring-1 ring-[#d32f2f]/50' : 'border border-white/10 opacity-90'}`}
                  >
                    <Image
                      src={getLoteriaCardImageCandidates(c.id)[0]}
                      alt={c.name}
                      className="object-cover rounded-[1px] z-0"
                      fill
                      sizes="(max-width: 768px) 70px, 90px"
                      quality={50}
                    />
                    {isMarked && (
                      <div className="absolute inset-0 z-[2] bg-[#d32f2f]/75 flex items-center justify-center pointer-events-none">
                        <span className="text-sm drop-shadow-md brightness-[1.15]" aria-hidden>🫘</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Text Info */}
            <div className="flex flex-col w-full text-left z-10 px-1">
              <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-amber-400/90 leading-tight">
                {loteriaPlaceLabel(rank)}
              </span>
              <span className={`text-xs sm:text-[13px] font-black uppercase leading-tight truncate mt-0.5 mb-1 ${isMe ? 'text-indigo-400' : 'text-gray-200'}`}>
                {isMe ? 'Tú' : p.name}
              </span>
              <div className="flex justify-between items-center w-full">
                 <span className="text-[9px] text-gray-500 font-bold uppercase tracking-wide">
                   Faltan {faltan}
                 </span>
                 {faltan === 0 && (
                   <span className="bg-yellow-500 text-black text-[8px] font-black px-1.5 py-0.5 rounded-sm uppercase tracking-widest leading-none">
                     Ganador
                   </span>
                 )}
              </div>
              <div className="w-full bg-black/40 h-1.5 mt-1.5 rounded-full overflow-hidden border border-white/5">
                <div
                  className="h-full bg-gradient-to-r from-fuchsia-600 to-indigo-500 transition-all duration-300"
                  style={{ width: `${(marks.size / 16) * 100}%` }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
      )}
    </div>
  );
}
