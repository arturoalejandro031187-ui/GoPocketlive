import React, { useMemo, useState, useCallback } from 'react';
import { Sparkles, Play, RotateCcw, Eye, EyeOff, Users, Check, X, UserMinus, Trash2, Megaphone, DoorClosed, CircleDot } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

import { BINGO_BALLS } from './BingoBallsData';
import { getBingoBoardFromSeed, pickUniqueBingoSeed, bingoBoardKeyFromSeed, buildBingoRankedRows, bingoPlaceLabel } from './bingoBoardSeed';
import { BingoPodiumCelebration } from './BingoPodiumCelebration';
import { useLiveSessionGifts, getDonorTotalMxn } from '../BeneficenciaDonors';
import { GamePrizesEditor } from './GamePrizesEditor';
import type { GamePrize } from '@/components/meeting/HostStateBroadcaster';

export type BingoPlayer = { id: string; name: string; status: 'pending' | 'approved' };

export interface BingoHostPanelProps {
  sessionId?: string;
  currentBall: number | null;
  showBoard: boolean;
  history?: number[];
  maxPlayers?: number;
  players?: BingoPlayer[];
  onUpdateState: (ballId: number | null, showBoard: boolean, history?: number[]) => void;
  onUpdateMaxPlayers?: (max: number) => void;
  onUpdatePlayers?: (players: BingoPlayer[]) => void;
  registrationOpen?: boolean;
  onRegistrationOpenChange?: (open: boolean) => void;
  onClose?: () => void;
  bingoCartonSeeds?: Record<string, number>;
  bingoPlayerMarks?: Record<string, number[]>;
  gameMode?: 'full' | 'lines' | 'single';
  onGameModeChange?: (mode: 'full' | 'lines' | 'single') => void;
  layoutMode?: 'sidebar' | 'board-fullscreen-video-pip' | 'video-fullscreen-board-pip' | 'board-only' | 'video-only';
  onLayoutModeChange?: (mode: 'sidebar' | 'board-fullscreen-video-pip' | 'video-fullscreen-board-pip' | 'board-only' | 'video-only') => void;
  bingoWinOrder?: string[];
  bingoPrizes?: GamePrize[];
  onBingoPrizesChange?: (prizes: GamePrize[]) => void;
}

export function BingoHostPanel({ 
  sessionId, currentBall, showBoard, history: historyProp = [], onUpdateState, onClose, 
  maxPlayers = 10, players = [], onUpdateMaxPlayers, onUpdatePlayers,
  registrationOpen = false, onRegistrationOpenChange,
  bingoCartonSeeds = {}, bingoPlayerMarks = {},
  gameMode = 'full', onGameModeChange,
  layoutMode = 'sidebar', onLayoutModeChange,
  bingoWinOrder = [], bingoPrizes = [], onBingoPrizesChange,
}: BingoHostPanelProps) {
  /** Modo "1 bola / supervivencia": mínimo 2 jugadores en mesa además del host (mismo criterio que Lotería "A 1 carta"). */
  const minMaxPlayersCap = gameMode === 'single' ? 2 : 1;
  const effectiveMaxPlayers = Math.max(
    minMaxPlayersCap,
    Math.min(24, Number(maxPlayers) > 0 ? Number(maxPlayers) : 10),
  );

  const usedBallIds = useMemo(() => {
    const s = new Set<number>();
    for (const h of historyProp) {
      if (typeof h === 'number' && Number.isFinite(h)) s.add(h);
    }
    if (currentBall) {
       s.add(currentBall);
    }
    return s;
  }, [historyProp, currentBall]);

  const deck = useMemo(
    () => BINGO_BALLS.map((c) => c.id).filter((id) => !usedBallIds.has(id)),
    [usedBallIds]
  );

  const [activeTab, setActiveTab] = useState<'tombola' | 'jugadores' | 'tableros' | 'configuracion'>('tombola');
  const [isPrizeEditorOpen, setIsPrizeEditorOpen] = useState(false);

  const gifts = useLiveSessionGifts(sessionId || '');
  const donationFor = useCallback(
    (userId: string, displayName?: string | null) => getDonorTotalMxn(gifts, userId, displayName),
    [gifts]
  );

  const handleReset = () => {
    onRegistrationOpenChange?.(false);
    onUpdateState(null, false, []);
  };

  const isDeckEmpty = deck.length === 0;
  const gameStarted = historyProp.length > 0 || currentBall != null;
  const showPodium = gameStarted && players.length > 0;

  const currentBallData = currentBall ? BINGO_BALLS.find((b) => b.id === currentBall) : null;

  const approvedPlayers = players.filter((p) => p.status === 'approved');
  const pendingPlayers = players.filter((p) => p.status === 'pending');
  const isListFull = approvedPlayers.length >= effectiveMaxPlayers;

  /** Prioridad: más donación PocketCash primero (solo host ve montos). */
  const pendingSorted = useMemo(
    () =>
      [...pendingPlayers].sort((a, b) => {
        const db = donationFor(b.id, b.name);
        const da = donationFor(a.id, a.name);
        if (db !== da) return db - da;
        return (a.name || '').localeCompare(b.name || '', 'es', { sensitivity: 'base' });
      }),
    [pendingPlayers, donationFor]
  );

  const approvedSorted = useMemo(
    () =>
      [...approvedPlayers].sort((a, b) => {
        const db = donationFor(b.id, b.name);
        const da = donationFor(a.id, a.name);
        if (db !== da) return db - da;
        return (a.name || '').localeCompare(b.name || '', 'es', { sensitivity: 'base' });
      }),
    [approvedPlayers, donationFor]
  );

  const approvePlayer = (id: string) => {
    if (approvedPlayers.length >= effectiveMaxPlayers) return;
    if (!onUpdatePlayers) return;
    onUpdatePlayers(players.map((p) => (p.id === id ? { ...p, status: 'approved' as const } : p)));
  };

  const rejectPlayer = (id: string) => {
    onUpdatePlayers?.(players.filter((p) => p.id !== id));
  };

  const rankedRows = useMemo(() => {
    if (!gameStarted || approvedPlayers.length === 0) return [];
    return buildBingoRankedRows(
      approvedPlayers,
      bingoCartonSeeds,
      bingoPlayerMarks,
      gameMode,
      [...(currentBall ? [currentBall] : []), ...historyProp],
      bingoWinOrder
    );
  }, [gameStarted, approvedPlayers, bingoCartonSeeds, bingoPlayerMarks, gameMode, currentBall, historyProp, bingoWinOrder]);

  // Contar cuántos jugadores aceptados en la mesa no han elegido bola (para modo Supervivencia)
  const pendingChoicesCount = gameMode === 'single' ? approvedPlayers.filter(p => !bingoPlayerMarks[p.id] || bingoPlayerMarks[p.id].length === 0).length : 0;
  const preventDrawDueToMissingChoices = historyProp.length === 0 && pendingChoicesCount > 0;
  /** Supervivencia: la primera bola exige al menos 2 jugadores aprobados en mesa. */
  const preventDrawDueToMinPlayersSurvival = gameMode === 'single' && !gameStarted && approvedPlayers.length < 2;
  const preventFirstBallDraw = preventDrawDueToMinPlayersSurvival || preventDrawDueToMissingChoices;

  const handleDrawBall = () => {
    if (preventFirstBallDraw) return;
    if (deck.length === 0) return;
    const randomIndex = Math.floor(Math.random() * deck.length);
    const drawnId = deck[randomIndex];

    let nextHistory = historyProp;
    if (currentBall) {
      if (!historyProp.includes(currentBall)) {
        nextHistory = [currentBall, ...historyProp];
      }
    }

    onUpdateState(drawnId, true, nextHistory);
  };

  return (
    <>
    <div className="flex flex-col h-[75vh] w-full max-w-sm bg-black border-l border-white/10 shadow-2xl overflow-hidden font-sans">
      <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-emerald-900 to-[#1a1c23] border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2">
            <h2 className="text-white font-black text-sm uppercase tracking-widest flex items-center gap-2">
              <CircleDot className="w-5 h-5 text-emerald-400" /> Control de Bingo
            </h2>
        </div>
        <div className="flex items-center gap-2">
            <button 
                onClick={() => setIsPrizeEditorOpen(true)}
                className="flex items-center justify-center gap-1.5 p-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 text-emerald-400 rounded-md transition-colors"
                title="Configurar Premios"
            >
                <div className="relative">
                    <span className="text-sm">🎁</span>
                    {bingoPrizes.length > 0 && (
                        <span className="absolute -top-1 -right-1 min-w-[12px] h-[12px] bg-amber-500 text-black text-[8px] font-black rounded-full flex items-center justify-center px-0.5 shadow-sm">
                            {bingoPrizes.length}
                        </span>
                    )}
                </div>
            </button>
            {onClose && (
              <button onClick={onClose} className="p-1.5 rounded-full hover:bg-white/10 transition-colors text-white/70">
                <X className="w-4 h-4" />
              </button>
            )}
        </div>
      </div>

      <div className="flex bg-[#121215] border-b border-white/5 shrink-0 overflow-x-auto snap-x scrollbar-hide">
        <button onClick={() => setActiveTab('tombola')} className={`px-4 py-3 border-b-2 text-xs font-bold uppercase tracking-wider snap-start shrink-0 transition-colors ${activeTab === 'tombola' ? 'border-emerald-500 text-emerald-400' : 'border-transparent text-white/50 hover:text-white/80'}`}>Tómbola</button>
        <button onClick={() => setActiveTab('jugadores')} className={`px-4 py-3 border-b-2 text-xs font-bold uppercase tracking-wider snap-start shrink-0 transition-colors flex items-center gap-1.5 ${activeTab === 'jugadores' ? 'border-emerald-500 text-emerald-400' : 'border-transparent text-white/50 hover:text-white/80'}`}>Jugadores {pendingPlayers.length > 0 && <span className="bg-red-500 text-white text-[9px] px-1.5 py-0.5 rounded-full">{pendingPlayers.length}</span>}</button>
        <button onClick={() => setActiveTab('tableros')} className={`px-4 py-3 border-b-2 text-xs font-bold uppercase tracking-wider snap-start shrink-0 transition-colors ${activeTab === 'tableros' ? 'border-emerald-500 text-emerald-400' : 'border-transparent text-white/50 hover:text-white/80'}`}>Partida</button>
      </div>

      <div className="flex-1 overflow-y-auto bg-[#09090b] relative">
        <AnimatePresence mode="wait">
          {activeTab === 'tombola' && (
            <motion.div key="mazo" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, scale: 0.95 }} className="p-4 space-y-6">
              {/* Antes de la 1.ª bola: modo + inscripciones (supervivencia bloquea primera extracción hasta 2 aprobados) */}
              {!gameStarted && (
                 <div className="flex flex-col gap-3 p-4 bg-white/5 rounded-2xl border border-white/10">
                    <h3 className="text-xs font-bold text-white uppercase tracking-wider">Mesa de Juego</h3>
                    
                    <div className="grid grid-cols-3 gap-2">
                      <button onClick={() => onGameModeChange?.('full')} className={`flex flex-col items-center justify-center p-2 rounded-xl border-2 transition-all ${gameMode === 'full' ? 'border-emerald-500 bg-emerald-500/20 shadow-[0_0_15px_rgba(16,185,129,0.3)] text-emerald-300' : 'border-white/10 bg-white/5 hover:border-white/20 text-white/60'}`}>
                         <span className="text-xl mb-1">🎯</span><span className="text-[9px] font-black uppercase text-center leading-tight">Cartón<br/>Lleno</span>
                      </button>
                      <button onClick={() => onGameModeChange?.('lines')} className={`flex flex-col items-center justify-center p-2 rounded-xl border-2 transition-all ${gameMode === 'lines' ? 'border-blue-500 bg-blue-500/20 shadow-[0_0_15px_rgba(59,130,246,0.3)] text-blue-300' : 'border-white/10 bg-white/5 hover:border-white/20 text-white/60'}`}>
                         <span className="text-xl mb-1">🛤️</span><span className="text-[9px] font-black uppercase text-center leading-tight">Por<br/>Líneas</span>
                      </button>
                      <button onClick={() => onGameModeChange?.('single')} className={`flex flex-col items-center justify-center p-2 rounded-xl border-2 transition-all ${gameMode === 'single' ? 'border-orange-500 bg-orange-500/20 shadow-[0_0_15px_rgba(249,115,22,0.3)] text-orange-300' : 'border-white/10 bg-white/5 hover:border-white/20 text-white/60'}`}>
                         <span className="text-xl mb-1">🔥</span><span className="text-[9px] font-black uppercase text-center leading-tight">1 Bola<br/>Supervivencia</span>
                      </button>
                    </div>

                    <p className="text-[10px] text-white/50 text-center uppercase tracking-widest px-2 leading-relaxed">
                      {gameMode === 'full' ? 'Rellenar las 24 casillas requeridas' :
                       gameMode === 'lines' ? 'Rellenar 5 posiciones en vertical, horizontal o diagonal' :
                       'Cada usuario elige 1 bola libre. Último en salir gana.'}
                    </p>

                    <button type="button" onClick={() => onRegistrationOpenChange?.(!registrationOpen)} className={`mt-2 flex items-center justify-center gap-2 py-3 rounded-xl font-black text-xs uppercase tracking-widest transition-all shadow-lg ${registrationOpen ? 'bg-red-600 hover:bg-red-500 text-white shadow-red-500/20' : 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-500/20'}`}>
                      {registrationOpen ? <><DoorClosed className="w-4 h-4" /> Cerrar Mesa</> : <><Users className="w-4 h-4" /> Anunciar Mesa <span className="text-[9px] font-bold bg-black/30 px-1.5 py-0.5 rounded-full ml-1">{approvedPlayers.length}/{effectiveMaxPlayers}</span></>}
                    </button>
                    <p className="text-[9px] text-white/40 text-center leading-snug">
                      {gameMode === 'single'
                        ? 'Supervivencia: aprobá al menos 2 jugadores antes de la primera bola. Podés abrir la mesa para que pidan lugar.'
                        : 'Podés abrir la mesa para que pidan lugar y, cuando quieras, sacar la primera bola abajo (no hace falta esperar).'}
                    </p>
                 </div>
              )}

              {/* Tómbola: siempre visible (antes la UI exigía una bola previa para mostrar el botón → imposible empezar) */}
              <div className="flex flex-col items-center">
                   <div className="relative mb-4">
                        <div className="absolute inset-0 bg-emerald-500/20 blur-3xl rounded-full" />
                        <div className={`w-36 h-36 flex flex-col items-center justify-center rounded-full shadow-2xl border-4 ${currentBallData ? currentBallData.color.replace('bg-', 'border-').split(' ')[0] : 'border-white/20 bg-gray-900'} ring-8 ring-black relative z-10 transition-colors duration-500 overflow-hidden`}>
                             {currentBallData ? (
                               <>
                                 <div className={`absolute inset-0 ${currentBallData.color} opacity-90`} />
                                 <span className={`relative z-20 text-5xl font-black tracking-tighter drop-shadow-md ${currentBallData.color.includes('text-slate') ? 'text-slate-900' : 'text-white'}`}>{currentBallData.letter}{currentBallData.number}</span>
                               </>
                             ) : (
                               <div className="text-white/35 text-[10px] font-bold uppercase tracking-widest text-center px-3 leading-snug">Primera<br/>bola</div>
                             )}
                        </div>
                   </div>

                   <button type="button" onClick={handleDrawBall} disabled={isDeckEmpty || preventFirstBallDraw} className={`w-full max-w-[240px] flex items-center justify-center gap-2 py-4 rounded-full font-black text-sm uppercase tracking-widest transition-all shadow-xl active:scale-95 ${!isDeckEmpty && !preventFirstBallDraw ? 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white shadow-emerald-500/30 ring-2 ring-emerald-400/50' : 'bg-gray-800 text-gray-500 cursor-not-allowed'}`}>
                     {!isDeckEmpty ? (preventDrawDueToMinPlayersSurvival ? 'Mín. 2 jugadores' : preventDrawDueToMissingChoices ? 'Esperando...' : <><Play className="w-5 h-5 fill-current" /> Extraer Bola</>) : 'Tómbola Vacía'}
                   </button>
                   {!gameStarted && !preventFirstBallDraw && (
                     <p className="mt-2 text-[9px] text-white/35 text-center max-w-[260px]">La partida comienza al sacar la primera bola.</p>
                   )}
                   {preventDrawDueToMinPlayersSurvival && (
                     <p className="mt-2 text-[10px] text-red-400 text-center font-bold px-4 leading-tight">
                       En Supervivencia hacen falta al menos 2 jugadores aprobados en mesa para sacar la primera bola.
                     </p>
                   )}
                   {preventDrawDueToMissingChoices && !preventDrawDueToMinPlayersSurvival && (
                     <p className="mt-2 text-[10px] text-red-400 text-center font-bold px-4 leading-tight">
                       Falta que {pendingChoicesCount} {pendingChoicesCount === 1 ? 'jugador elija' : 'jugadores elijan'} su bola de Supervivencia (tienen 60 segundos).
                     </p>
                   )}
              </div>

              {historyProp.length > 0 && (
                <div className="bg-white/5 p-4 rounded-2xl border border-white/10">
                   <div className="flex items-center justify-between mb-3">
                     <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2"><RotatedIcon /> Historial <span className="bg-white/10 text-[9px] px-1.5 py-0.5 rounded-sm">{historyProp.length}{currentBall ? '+1' : ''}/75</span></h3>
                     <button onClick={handleReset} className="text-[10px] text-red-400 hover:text-red-300 font-bold uppercase tracking-widest">Reiniciar</button>
                   </div>
                   <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-white/20 snap-x">
                     {historyProp.map((hId, i) => {
                        const ball = BINGO_BALLS.find((b) => b.id === hId);
                        if (!ball) return null;
                        const killedSomePlayer = gameMode === 'single' && Object.values(bingoPlayerMarks).some(m => m[0] === hId);
                        return (
                          <div key={i} className={`relative shrink-0 w-12 h-12 flex items-center justify-center rounded-full text-xs font-black shadow-md border snap-start ${ball.color}`}>
                             {ball.letter}{ball.number}
                             {killedSomePlayer && (
                                <div className="absolute -bottom-2 -right-2 text-lg drop-shadow-[0_2px_2px_rgba(0,0,0,0.8)]" title="Esta bola eliminó a alguien">💀</div>
                             )}
                          </div>
                        );
                     })}
                   </div>
                 </div>
              )}

              <div className="bg-white/5 p-4 rounded-2xl border border-white/10 mt-2">
                 <h3 className="text-xs font-bold text-white uppercase tracking-wider mb-3 flex items-center gap-2"><Eye className="w-4 h-4 text-emerald-400" /> Vista del Público</h3>
                 <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => onLayoutModeChange?.('sidebar')} className={`p-2 rounded-xl text-[9px] font-black tracking-widest uppercase transition-all flex flex-col items-center justify-center gap-1 border-2 ${layoutMode === 'sidebar' ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300' : 'bg-transparent border-white/10 text-white/50 hover:bg-white/5'}`}>
                      <span className="text-base mb-1">▶️</span> Estándar<br/>(Video)
                    </button>
                    <button onClick={() => onLayoutModeChange?.('board-fullscreen-video-pip')} className={`p-2 rounded-xl text-[9px] font-black tracking-widest uppercase transition-all flex flex-col items-center justify-center gap-1 border-2 ${layoutMode === 'board-fullscreen-video-pip' ? 'bg-purple-500/20 border-purple-500 text-purple-300' : 'bg-transparent border-white/10 text-white/50 hover:bg-white/5'}`}>
                      <span className="text-base mb-1">✨</span> Bingo<br/>Gigante
                    </button>
                 </div>
              </div>

            </motion.div>
          )}

          {activeTab === 'jugadores' && (
            <motion.div key="jugadores" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="p-4 flex flex-col gap-4 h-full"> 
               <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">Jugadores</h3>
                  <div className="flex items-center gap-2 bg-white/5 px-2 py-1 rounded-lg border border-white/10">
                     <span className="text-[10px] text-white/50 uppercase font-bold">Límite:</span>
                     <select
                        value={effectiveMaxPlayers}
                        onChange={(e) => onUpdateMaxPlayers?.(Number(e.target.value))}
                        className="bg-black/50 border border-white/15 rounded-lg px-2 py-1 text-emerald-400 text-xs font-black outline-none cursor-pointer min-w-[4.5rem]"
                        aria-label="Cupo máximo de jugadores"
                     >
                        {Array.from({ length: 25 - minMaxPlayersCap }, (_, i) => i + minMaxPlayersCap).map((n) => (
                           <option key={n} value={n}>{n}</option>
                        ))}
                     </select>
                  </div>
               </div>

               {pendingPlayers.length > 0 && (
                 <div className="bg-emerald-900/30 border border-emerald-500/30 rounded-xl overflow-hidden shrink-0">
                    <div className="bg-emerald-500/20 px-3 py-1.5 text-[10px] font-black text-emerald-300 uppercase tracking-widest">Peticiones Nuevas ({pendingPlayers.length})</div>
                    <div className="max-h-40 overflow-y-auto">
                       {pendingSorted.map(p => (
                         <div key={p.id} className="flex items-center justify-between p-2 border-b border-white/5 last:border-0 hover:bg-white/5">
                            <div className="flex items-center gap-1.5 flex-wrap flex-1 min-w-0 pr-2">
                               <span className="text-xs font-bold text-white max-w-[120px] truncate">{p.name || 'Espectador'}</span>
                               {donationFor(p.id, p.name) > 0 && (
                                   <span className="text-[9px] font-black text-emerald-400 bg-emerald-400/10 px-1.5 py-0.5 rounded flex items-center gap-0.5">
                                       +${donationFor(p.id, p.name).toLocaleString('es-MX')}
                                   </span>
                               )}
                            </div>
                            <div className="flex gap-1.5 shrink-0">
                               {isListFull ? (
                                  <span className="text-[9px] text-red-400 font-black tracking-widest flex items-center bg-red-500/10 px-2 rounded-full border border-red-500/20">Llene</span>
                               ) : (
                                  <button onClick={() => approvePlayer(p.id)} className="w-6 h-6 rounded-full bg-emerald-600 hover:bg-emerald-500 flex items-center justify-center text-white"><Check className="w-3.5 h-3.5" /></button>
                               )}
                               <button onClick={() => rejectPlayer(p.id)} className="w-6 h-6 rounded-full bg-red-600/50 hover:bg-red-500 flex items-center justify-center text-white"><X className="w-3.5 h-3.5" /></button>
                            </div>
                         </div>
                       ))}
                    </div>
                 </div>
               )}

               <div className="flex-1 min-h-0 flex flex-col bg-white/5 border border-white/10 rounded-xl overflow-hidden">
                   <div className="px-3 py-1.5 text-[10px] font-black text-white/70 uppercase tracking-widest border-b border-white/10 flex justify-between bg-black/40">
                      <span>Mesa Aprobada</span>
                      <span className="text-emerald-400">{approvedPlayers.length} / {effectiveMaxPlayers}</span>
                   </div>
                   <div className="flex-1 overflow-y-auto p-1">
                      {approvedPlayers.length === 0 ? (
                         <div className="h-full flex flex-col items-center justify-center text-white/30 text-xs uppercase tracking-widest font-bold text-center px-4">
                            Nadie ha entrado a la sala todavía
                         </div>
                      ) : (
                         approvedSorted.map(p => (
                           <div key={p.id} className="flex items-center justify-between p-2 rounded-lg hover:bg-white/5 group">
                               <div className="flex items-center gap-2 flex-wrap min-w-0">
                                  <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center text-[10px] font-black text-white shadow-inner shrink-0">{p.name?.[0]?.toUpperCase() || '?'}</div>
                                  <span className="text-xs font-bold text-white/90 truncate">{p.name}</span>
                                  {donationFor(p.id, p.name) > 0 && (
                                    <span className="text-[9px] font-black text-emerald-400/90 bg-emerald-500/15 px-1.5 py-0.5 rounded">
                                      +${donationFor(p.id, p.name).toLocaleString('es-MX')}
                                    </span>
                                  )}
                               </div>
                               <button onClick={() => rejectPlayer(p.id)} className="w-7 h-7 rounded-full hover:bg-red-500/20 text-red-400 opacity-0 group-hover:opacity-100 transition-all flex items-center justify-center"><UserMinus className="w-3.5 h-3.5" /></button>
                           </div>
                         ))
                      )}
                   </div>
               </div>
            </motion.div>
          )}

          {activeTab === 'tableros' && (
            <motion.div key="tableros" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="p-4 flex flex-col gap-4 h-full">
                {showPodium ? (
                   <>
                    <div className="bg-gradient-to-br from-indigo-900/40 to-fuchsia-900/20 border border-indigo-500/30 rounded-2xl p-4 shadow-xl">
                        <BingoPodiumCelebration rankedRows={rankedRows} players={players} gameMode={gameMode} />
                    </div>

                    <div className="flex-1 bg-white/5 border border-white/10 rounded-xl flex flex-col overflow-hidden">
                       <div className="grid grid-cols-12 gap-2 border-b border-white/10 px-4 py-2 bg-black/40 text-[9px] font-black text-white/50 uppercase tracking-widest">
                          <div className="col-span-2 text-center">Pos</div>
                          <div className="col-span-6">Jugador</div>
                          <div className="col-span-4 text-right">{gameMode === 'single' ? 'Estado' : 'Faltan'}</div>
                       </div>
                       <div className="flex-1 overflow-y-auto">
                           {rankedRows.map((r) => {
                               const pInfo = players.find(p => p.id === r.playerId);
                               const isWinner = r.faltan === 0;
                               const isEliminated = r.eliminated === true;
                               const rankColor = r.rank === 1 ? 'text-yellow-400' : r.rank === 2 ? 'text-slate-300' : r.rank === 3 ? 'text-amber-600' : 'text-white/40';

                               let chosenBallNode = null;
                               if (gameMode === 'single') {
                                   const chosenId = bingoPlayerMarks[r.playerId]?.[0];
                                   const b = chosenId ? BINGO_BALLS.find(x => x.id === chosenId) : null;
                                   if (b) {
                                      chosenBallNode = (
                                        <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[8px] font-black border shrink-0 ${b.color.includes('text-slate') ? 'text-slate-900' : 'text-white'} ${b.color.split(' ').find(c => c.startsWith('bg-'))} ${isEliminated ? 'opacity-30 grayscale' : 'shadow-md'}`}>
                                          {b.letter}{b.number}
                                        </div>
                                      );
                                   } else {
                                      chosenBallNode = <span className="text-[9px] text-slate-500 uppercase">Sin bola</span>;
                                   }
                               }

                               return (
                                  <div key={r.playerId} className={`grid grid-cols-12 gap-2 px-4 py-2 border-b border-white/5 items-center text-xs ${isWinner && gameMode !== 'single' ? 'bg-yellow-500/10' : isEliminated && gameMode === 'single' ? 'opacity-50 grayscale bg-red-900/10' : ''}`}>
                                     <div className={`col-span-2 text-center font-black ${rankColor}`}>{bingoPlaceLabel(r.rank)}</div>
                                     <div className={`col-span-6 font-bold truncate flex items-center gap-2 ${isWinner && gameMode !== 'single' ? 'text-yellow-200' : isEliminated ? 'text-red-400 line-through' : 'text-white/90'}`}>
                                        {pInfo?.name || r.playerId}
                                        {gameMode === 'single' && chosenBallNode}
                                     </div>
                                     <div className={`col-span-4 text-right font-black tracking-widest flex items-center justify-end gap-1 ${isWinner && gameMode !== 'single' ? 'text-yellow-400 drop-shadow-[0_0_5px_rgba(250,204,21,0.8)]' : isEliminated ? 'text-red-500' : 'text-emerald-400'}`}>
                                        {gameMode === 'single' ? (isEliminated ? '💀 ELIMINADO' : 'SAFE') : (isWinner ? '¡BINGO!' : r.faltan)}
                                     </div>
                                  </div>
                               )
                           })}
                       </div>
                    </div>
                   </>
                ) : (
                    <div className="h-full flex flex-col items-center justify-center gap-4 opacity-50 px-6 text-center">
                        <TrophyIcon className="w-12 h-12 text-white/50" />
                        <h3 className="text-white font-bold text-sm tracking-widest uppercase">Podio de Bingo</h3>
                        <p className="text-xs text-white/50">La tabla de posiciones se activará automáticamente al sacar la primera bola de la tómbola.</p>
                    </div>
                )}
            </motion.div>
          )}

        </AnimatePresence>
      </div>
    </div>
    {isPrizeEditorOpen && sessionId && onBingoPrizesChange && (
      <GamePrizesEditor
        sessionId={sessionId}
        prizes={bingoPrizes}
        onChange={onBingoPrizesChange}
        onClose={() => setIsPrizeEditorOpen(false)}
      />
    )}
    </>
  );
}

function RotatedIcon() { return <RotateCcw className="w-3.5 h-3.5 mb-0.5" />; }
function TrophyIcon(props: any) { return <Sparkles {...props} />; }
