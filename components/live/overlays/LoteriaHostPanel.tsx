'use client';

import React, { useMemo, useState, useCallback } from 'react';
import { Sparkles, Play, RotateCcw, Eye, EyeOff, Users, Check, X, UserMinus, Trash2, Megaphone, DoorClosed, Gift } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

import { LOTERIA_CARDS } from './LoteriaCardsData';
import { LoteriaCardFace, getLoteriaCardImageCandidates } from './LoteriaCardFace';
import { getBoardCardsFromSeed, loteriaPlaceLabel, buildLoteriaRankedRows } from './loteriaBoardSeed';
import { LoteriaPodiumCelebration } from './LoteriaPodiumCelebration';
import { GamePrizesEditor } from './GamePrizesEditor';
import type { GamePrize } from '@/components/meeting/HostStateBroadcaster';
import Image from 'next/image';
import { useLiveSessionGifts, getDonorTotalMxn } from '../BeneficenciaDonors';

export type LoteriaPlayer = { id: string; name: string; status: 'pending' | 'approved' };

export interface LoteriaHostPanelProps {
  sessionId?: string;
  currentCard: string | null;
  showBoard: boolean;
  history?: number[];
  maxPlayers?: number;
  players?: LoteriaPlayer[];
  onUpdateState: (cardId: string | null, showBoard: boolean, history?: number[]) => void;
  onUpdateMaxPlayers?: (max: number) => void;
  onUpdatePlayers?: (players: LoteriaPlayer[]) => void;
  /** Inscripciones a la mesa antes de sacar cartas (visible para espectadores) */
  registrationOpen?: boolean;
  onRegistrationOpenChange?: (open: boolean) => void;
  onClose?: () => void;
  loteriaCartonSeeds?: Record<string, number>;
  loteriaPlayerMarks?: Record<string, number[]>;
  loteriaWinOrder?: string[];
  loteriaPrizes?: GamePrize[];
  onLoteriaPrizesChange?: (prizes: GamePrize[]) => void;
  gameMode?: 'full' | 'lines' | 'single';
  onGameModeChange?: (mode: 'full' | 'lines' | 'single') => void;
  layoutMode?: 'sidebar' | 'board-fullscreen-video-pip' | 'video-fullscreen-board-pip' | 'board-only' | 'video-only';
  onLayoutModeChange?: (mode: 'sidebar' | 'board-fullscreen-video-pip' | 'video-fullscreen-board-pip' | 'board-only' | 'video-only') => void;
}

export function LoteriaHostPanel({ 
  sessionId, currentCard, showBoard, history: historyProp = [], onUpdateState, onClose, 
  maxPlayers = 10, players = [], onUpdateMaxPlayers, onUpdatePlayers,
  registrationOpen = false, onRegistrationOpenChange,
  loteriaCartonSeeds = {}, loteriaPlayerMarks = {}, loteriaWinOrder = [],
  loteriaPrizes = [], onLoteriaPrizesChange,
  gameMode = 'full', onGameModeChange,
  layoutMode = 'sidebar', onLayoutModeChange,
}: LoteriaHostPanelProps) {
  /** Modo "A 1 carta" (relámpago): mínimo 2 jugadores en mesa además del host. */
  const minMaxPlayersCap = gameMode === 'single' ? 2 : 1;
  const effectiveMaxPlayers = Math.max(
    minMaxPlayersCap,
    Math.min(24, Number(maxPlayers) > 0 ? Number(maxPlayers) : 10),
  );

  /** Mazo derivado del estado del padre: si el panel se desmonta (cambio de pestaña) no se pierde el progreso. */
  const usedCardIds = useMemo(() => {
    const s = new Set<number>();
    for (const h of historyProp) {
      if (typeof h === 'number' && Number.isFinite(h)) s.add(h);
    }
    if (currentCard) {
      const n = parseInt(currentCard, 10);
      if (!isNaN(n)) s.add(n);
    }
    return s;
  }, [historyProp, currentCard]);

  const deck = useMemo(
    () => LOTERIA_CARDS.map((c) => c.id).filter((id) => !usedCardIds.has(id)),
    [usedCardIds]
  );

  const [activeTab, setActiveTab] = useState<'mazo' | 'jugadores' | 'tableros'>('mazo');
  const [failedCardImages, setFailedCardImages] = useState<Set<number>>(new Set());
  const [isPrizeEditorOpen, setIsPrizeEditorOpen] = useState(false);

  const gifts = useLiveSessionGifts(sessionId || '');
  const donationFor = useCallback(
    (userId: string, displayName?: string | null) => getDonorTotalMxn(gifts, userId, displayName),
    [gifts]
  );

  const approvedPlayers = players.filter((p) => p.status === 'approved');
  const pendingPlayers = players.filter((p) => p.status === 'pending');
  const approvedCount = approvedPlayers.length;
  const pendingCount = pendingPlayers.length;
  const isListFull = approvedCount >= effectiveMaxPlayers;

  /** Misma prioridad que Bingo: más PocketCash primero (solo host ve montos). */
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

  const handleDrawCard = () => {
    if (deck.length === 0) return;
    const randomIndex = Math.floor(Math.random() * deck.length);
    const drawnId = deck[randomIndex];

    let nextHistory = historyProp;
    if (currentCard) {
      const pId = parseInt(currentCard, 10);
      if (!isNaN(pId) && !historyProp.includes(pId)) {
        nextHistory = [pId, ...historyProp];
      }
    }

    onUpdateState(drawnId.toString(), true, nextHistory);
  };

  const handleReset = () => {
    onRegistrationOpenChange?.(false);
    onUpdateState(null, false, []);
  };

  const isDeckEmpty = deck.length === 0;
  const currentCardData = currentCard ? LOTERIA_CARDS.find(c => c.id.toString() === currentCard) : null;

  const rankedMinimal = useMemo(() => {
    const drawn = [...historyProp];
    if (currentCard) {
      const parsed = parseInt(currentCard, 10);
      if (!isNaN(parsed)) drawn.push(parsed);
    }
    return buildLoteriaRankedRows(players, loteriaCartonSeeds, loteriaPlayerMarks, gameMode, drawn, loteriaWinOrder);
  }, [players, loteriaCartonSeeds, loteriaPlayerMarks, gameMode, historyProp, currentCard, loteriaWinOrder]);

  const tablerosRanked = useMemo(() => {
    return rankedMinimal
      .map((row) => {
        const p = players.find((x) => x.id === row.playerId && x.status === 'approved');
        if (!p) return null;
        const seed = loteriaCartonSeeds[row.playerId];
        if (seed == null) return null;
        const marks = new Set(loteriaPlayerMarks[row.playerId] || []);
        const boardCards = getBoardCardsFromSeed(seed);
        return { p, marks, boardCards, markCount: row.markCount, faltan: row.faltan, rank: row.rank, eliminated: row.eliminated };
      })
      .filter((x): x is NonNullable<typeof x> => x != null);
  }, [rankedMinimal, players, loteriaCartonSeeds, loteriaPlayerMarks]);

  const handleApprove = (id: string) => {
    if (approvedCount >= effectiveMaxPlayers) return;
    if (onUpdatePlayers) {
      onUpdatePlayers(players.map(p => p.id === id ? { ...p, status: 'approved' } : p));
    }
  };

  const handleDecline = (id: string) => {
    if (onUpdatePlayers) {
      onUpdatePlayers(players.filter(p => p.id !== id));
    }
  };

  const handleClearPlayers = () => {
    if (onUpdatePlayers) {
        onUpdatePlayers([]);
    }
  };

  return (
    <>
    <div className="flex min-h-full w-full flex-col bg-[#1e1e24] text-white">
      <LoteriaPodiumCelebration rows={rankedMinimal} gameMode={gameMode} />
      {/* HEADER */}
      <div className="flex flex-col p-3 sm:p-4 border-b border-white/10 shrink-0 gap-3 bg-black/20">
        <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-lg">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="text-sm font-black tracking-wide uppercase">Lotería Interactiva</h2>
                <p className="text-[10px] text-gray-400 font-medium">{deck.length} cartas restantes</p>
              </div>
            </div>
            
            <button 
                onClick={() => setIsPrizeEditorOpen(true)}
                className="flex items-center justify-center gap-1.5 p-2 bg-gradient-to-r from-amber-500/20 to-yellow-500/20 hover:from-amber-500/30 hover:to-yellow-500/30 border border-amber-500/30 rounded-lg text-amber-400 transition-colors"
                title="Configurar Premios"
            >
                <div className="relative">
                    <Gift className="w-4 h-4" />
                    {loteriaPrizes.length > 0 && (
                        <span className="absolute -top-1.5 -right-1.5 min-w-[14px] h-[14px] bg-amber-500 text-black text-[9px] font-black rounded-full flex items-center justify-center px-0.5 shadow-sm shadow-amber-500/50">
                            {loteriaPrizes.length}
                        </span>
                    )}
                </div>
            </button>
        </div>
        
        {/* TABS */}
        <div className="flex bg-black/40 rounded-lg p-1 gap-1">
            <button
              onClick={() => setActiveTab('mazo')}
              className={`flex-1 py-1.5 text-[11px] font-bold rounded-md transition-colors uppercase tracking-wider ${activeTab === 'mazo' ? 'bg-indigo-500 text-white' : 'text-gray-400 hover:bg-white/5'}`}
            >
              Control de Juego
            </button>
            <button
              onClick={() => setActiveTab('jugadores')}
              className={`flex-1 py-1.5 text-[11px] font-bold rounded-md transition-colors uppercase tracking-wider flex items-center justify-center gap-1.5
              ${activeTab === 'jugadores' ? 'bg-indigo-500 text-white' : 'text-gray-400 hover:bg-white/5'}`}
            >
              <Users className="w-3.5 h-3.5" />
              Jugadores {pendingCount > 0 && <span className="bg-rose-500 text-white px-1.5 py-0.5 rounded-full text-[9px]">{pendingCount}</span>}
            </button>
            <button
              onClick={() => setActiveTab('tableros')}
              className={`flex-1 py-1.5 text-[11px] font-bold rounded-md transition-colors uppercase tracking-wider ${activeTab === 'tableros' ? 'bg-fuchsia-600 shadow text-white' : 'text-gray-400 hover:bg-white/5'}`}
            >
              Tableros
            </button>
        </div>
      </div>

      {activeTab === 'mazo' ? (
      <>
        {/* CARTA ACTUAL */}
        <div className="flex-none flex items-center justify-center px-2 py-3 bg-black/20 overflow-hidden">
            <div className="w-full flex items-center justify-center min-h-0">
            <AnimatePresence mode="wait">
                {currentCardData && currentCard ? (
                <motion.div
                    key={currentCardData.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, transition: { duration: 0.12 } }}
                    transition={{ duration: 0.2 }}
                    className="flex w-full justify-center overflow-hidden"
                >
                    <LoteriaCardFace cardIdStr={currentCard} variant="sidebar" />
                </motion.div>
                ) : (
                <div className="mx-auto flex min-h-0 w-full max-w-[200px] flex-col items-center justify-center bg-gray-800 aspect-[3/4] rounded-xl border-2 border-dashed border-gray-600 text-gray-500 max-h-[200px]">
                    <Sparkles className="w-8 h-8 text-gray-600 mb-2" />
                    <span className="text-xs font-bold uppercase">Sin Carta</span>
                </div>
                )}
            </AnimatePresence>
            </div>
        </div>

        {/* HISTORIAL: crece con las cartas; el scroll es del panel lateral, no de esta caja */}
        <div className="flex shrink-0 flex-col border-t border-white/5 p-3 pt-2 sm:p-4">
            <div className="flex items-center justify-between mb-2">
                <h3 className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">Historial — cartas salidas ({historyProp.length})</h3>
                <button onClick={handleReset} className="text-[10px] text-red-400 hover:text-red-300 font-bold uppercase tracking-widest">Reiniciar</button>
            </div>
            <p className="text-[9px] text-gray-600 mb-2">La carta actual se muestra arriba; aquí van las anteriores.</p>
            <div className="grid grid-cols-4 gap-2">
            {historyProp.map(cardId => {
                const c = LOTERIA_CARDS.find(c => c.id === cardId);
                if (!c) return null;
                return (
                <div key={cardId} className="aspect-[3/4] bg-[#f8f5eb] rounded-md border border-gray-300 flex flex-col items-center justify-center p-1 opacity-90 overflow-hidden isolate relative">
                    {c && !failedCardImages.has(c.id) ? (
                    <Image
                        src={getLoteriaCardImageCandidates(c.id)[0]}
                        alt={c.name}
                        fill
                        sizes="(max-width: 768px) 60px, 90px"
                        quality={50}
                        className="object-cover rounded-[2px]"
                        onError={() => setFailedCardImages(prev => new Set(prev).add(c.id))}
                    />
                    ) : (
                    <>
                        <div className="text-xl drop-shadow-sm">{c.emoji}</div>
                        <div className="text-[8px] font-black text-[#2d2d2d] leading-none mt-1 uppercase text-center w-full truncate">{c.name}</div>
                    </>
                    )}
                </div>
                );
            })}
            </div>
        </div>

        {/* CONTROLES */}
        <div className="shrink-0 p-3 sm:p-4 pt-2 space-y-3 bg-black/25 border-t border-white/5">
            {onRegistrationOpenChange && (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => onRegistrationOpenChange(!registrationOpen)}
                  className={`w-full py-2.5 sm:py-3 rounded-xl flex items-center justify-center gap-2 font-black uppercase tracking-wider text-[11px] sm:text-xs transition-all border
                    ${registrationOpen
                      ? 'bg-amber-500/20 text-amber-200 border-amber-500/40 hover:bg-amber-500/30'
                      : 'bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white border-fuchsia-400/30 shadow-lg shadow-fuchsia-900/30 active:scale-[0.99]'
                    }`}
                >
                  <Megaphone className="w-4 h-4 shrink-0" />
                  {registrationOpen ? 'Cerrar inscripciones a la mesa' : 'Abrir inscripciones a la mesa'}
                </button>
                <p className="text-[9px] text-center text-gray-500 leading-snug px-1">
                  {registrationOpen
                    ? 'Los espectadores pueden solicitar entrada. Ve a «Jugadores» para autorizar sin barajar.'
                    : 'Activa esto para que pidan lugar antes de sacar la primera carta.'}
                </p>
                {registrationOpen && approvedCount >= effectiveMaxPlayers && onRegistrationOpenChange && (
                  <button
                    type="button"
                    onClick={() => onRegistrationOpenChange(false)}
                    className="w-full py-2 rounded-xl flex items-center justify-center gap-2 font-black uppercase tracking-wider text-[10px] bg-slate-700/80 text-white border border-slate-500/50 hover:bg-slate-600 active:scale-[0.99]"
                  >
                    <DoorClosed className="w-3.5 h-3.5" />
                    Cerrar mesa (cupos llenos)
                  </button>
                )}
              </div>
            )}

            <button
            onClick={handleDrawCard}
            disabled={isDeckEmpty}
            className={`w-full py-3.5 sm:py-4 rounded-2xl flex items-center justify-center gap-3 font-black uppercase tracking-wider transition-all
                ${isDeckEmpty 
                ? 'bg-gray-800 text-gray-600 cursor-not-allowed' 
                : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white shadow-lg shadow-teal-500/30 hover:shadow-teal-500/50 active:scale-95'
                }`}
            >
            {isDeckEmpty ? (
                'Mazo Vacío'
            ) : (
                <>
                <Play className="w-6 h-6 fill-current" />
                Sacar Carta
                </>
            )}
            </button>

            {/* VISTA DEL PÚBLICO */}
            <div className="bg-white/5 p-3 rounded-2xl border border-white/10 mt-2">
                 <h3 className="text-xs font-bold text-white uppercase tracking-wider mb-3 flex items-center gap-2"><Eye className="w-4 h-4 text-fuchsia-400" /> Vista del Público</h3>
                 <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => onLayoutModeChange?.('sidebar')} className={`p-2 rounded-xl text-[9px] font-black tracking-widest uppercase transition-all flex flex-col items-center justify-center gap-1 border-2 ${layoutMode === 'sidebar' ? 'bg-fuchsia-500/20 border-fuchsia-500 text-fuchsia-300' : 'bg-transparent border-white/10 text-white/50 hover:bg-white/5'}`}>
                      <span className="text-base mb-1">▶️</span> Estándar<br/>(Video)
                    </button>
                    <button onClick={() => onLayoutModeChange?.('board-fullscreen-video-pip')} className={`p-2 rounded-xl text-[9px] font-black tracking-widest uppercase transition-all flex flex-col items-center justify-center gap-1 border-2 ${layoutMode === 'board-fullscreen-video-pip' ? 'bg-indigo-500/20 border-indigo-500 text-indigo-300' : 'bg-transparent border-white/10 text-white/50 hover:bg-white/5'}`}>
                      <span className="text-base mb-1">✨</span> Lotería<br/>Gigante
                    </button>
                 </div>
            </div>
        </div>
      </>
      ) : activeTab === 'jugadores' ? (
      <>
        {/* PESTAÑA JUGADORES */}
        <div className="flex flex-col gap-4 bg-[#1e1e24] p-4 text-sm">
            
            {/* CONFIGURACIÓN: MODO DE JUEGO */}
            <div className="flex flex-col p-3 bg-white/5 border border-white/10 rounded-xl mb-1 gap-2">
                <div>
                   <h3 className="text-xs font-bold text-white mb-0.5">Modo de Juego</h3>
                   <p className="text-[9px] text-gray-400">Reglas para encontrar al ganador. Solo se puede cambiar antes de empezar.</p>
                </div>
                <div className="flex bg-black/40 rounded-lg overflow-hidden border border-white/10">
                    <button
                        onClick={() => historyProp.length === 0 && !currentCard && onGameModeChange && onGameModeChange('full')}
                        disabled={historyProp.length > 0 || !!currentCard}
                        className={`flex-1 px-2 py-2 text-[10px] font-black uppercase transition-colors ${(historyProp.length > 0 || !!currentCard) ? 'opacity-50 cursor-not-allowed' : ''} ${gameMode === 'full' ? 'bg-indigo-500 text-white' : 'text-gray-400 hover:text-white hover:bg-white/10'}`}
                        title="Llena 16 cartas"
                    >
                        Cartón Lleno
                    </button>
                    <button
                        onClick={() => historyProp.length === 0 && !currentCard && onGameModeChange && onGameModeChange('lines')}
                        disabled={historyProp.length > 0 || !!currentCard}
                        className={`flex-1 px-2 py-2 text-[10px] font-black uppercase transition-colors border-l border-white/5 ${(historyProp.length > 0 || !!currentCard) ? 'opacity-50 cursor-not-allowed' : ''} ${gameMode === 'lines' ? 'bg-indigo-500 text-white' : 'text-gray-400 hover:text-white hover:bg-white/10'}`}
                        title="Primera línea de 4"
                    >
                        Por Líneas
                    </button>
                    <button
                        onClick={() => historyProp.length === 0 && !currentCard && onGameModeChange && onGameModeChange('single')}
                        disabled={historyProp.length > 0 || !!currentCard}
                        className={`flex-1 px-2 py-2 text-[10px] font-black uppercase transition-colors border-l border-white/5 ${(historyProp.length > 0 || !!currentCard) ? 'opacity-50 cursor-not-allowed' : ''} ${gameMode === 'single' ? 'bg-indigo-500 text-white' : 'text-gray-400 hover:text-white hover:bg-white/10'}`}
                        title="Relámpago de 1"
                    >
                        A 1 Carta
                    </button>
                </div>
            </div>

            {/* LIMIT SETTINGS — 1–24 (2–24 en modo "A 1 carta") */}
            <div className="flex items-center justify-between gap-3 p-3 bg-white/5 border border-white/10 rounded-xl">
                <div className="min-w-0">
                   <h3 className="text-xs font-bold text-white mb-0.5">Límite de Jugadores</h3>
                   <p className="text-[9px] text-gray-400">
                    Cupo: {approvedCount} de {effectiveMaxPlayers}{' '}
                    {gameMode === 'single'
                      ? '(relámpago: mín. 2, elige de 2 a 24)'
                      : '(elige de 1 a 24)'}
                   </p>
                </div>
                <select
                    value={effectiveMaxPlayers}
                    onChange={(e) => onUpdateMaxPlayers?.(Number(e.target.value))}
                    disabled={!onUpdateMaxPlayers}
                    className="shrink-0 bg-black/50 border border-white/15 rounded-lg px-2.5 py-1.5 text-indigo-300 text-xs font-black outline-none cursor-pointer disabled:opacity-50"
                    aria-label="Cupo máximo de jugadores"
                >
                    {Array.from({ length: 25 - minMaxPlayersCap }, (_, i) => i + minMaxPlayersCap).map((n) => (
                        <option key={n} value={n}>{n}</option>
                    ))}
                </select>
            </div>

            {registrationOpen && approvedCount >= effectiveMaxPlayers && onRegistrationOpenChange && (
              <button
                type="button"
                onClick={() => onRegistrationOpenChange(false)}
                className="w-full py-2.5 rounded-xl flex items-center justify-center gap-2 font-black uppercase tracking-wider text-[11px] bg-slate-700/80 text-white border border-slate-500/50 hover:bg-slate-600"
              >
                <DoorClosed className="w-4 h-4" />
                Cerrar mesa (cupos llenos)
              </button>
            )}

            {/* ACTION CLEAR */}
            {players.length > 0 && (
                <div className="flex justify-end">
                    <button 
                        onClick={handleClearPlayers}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 text-[10px] font-bold uppercase rounded-lg border border-red-500/20 transition-all"
                    >
                        <Trash2 className="w-3 h-3" /> Limpiar Jugadores
                    </button>
                </div>
            )}

            {/* PLAYERS LIST — misma estructura que Control de Bingo */}
            <div className="flex flex-col gap-3 flex-1 min-h-0">
                {pendingPlayers.length > 0 && (
                    <div className="bg-indigo-900/30 border border-indigo-500/30 rounded-xl overflow-hidden shrink-0">
                        <div className="bg-indigo-500/20 px-3 py-1.5 text-[10px] font-black text-indigo-200 uppercase tracking-widest">
                            Peticiones nuevas ({pendingPlayers.length})
                        </div>
                        <div className="max-h-40 overflow-y-auto live-scroll">
                            {pendingSorted.map((p) => {
                                const donated = donationFor(p.id, p.name);
                                return (
                                    <div key={p.id} className="flex items-center justify-between p-2 border-b border-white/5 last:border-0 hover:bg-white/5">
                                        <div className="flex items-center gap-1.5 flex-wrap flex-1 min-w-0 pr-2">
                                            <span className="text-xs font-bold text-white max-w-[140px] truncate">{p.name || 'Espectador'}</span>
                                            {donated > 0 && (
                                                <span className="text-[9px] font-black text-emerald-400 bg-emerald-400/10 px-1.5 py-0.5 rounded flex items-center gap-0.5">
                                                    +${donated.toLocaleString('es-MX')}
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex gap-1.5 shrink-0">
                                            {isListFull ? (
                                                <span className="text-[9px] text-red-400 font-black tracking-widest flex items-center bg-red-500/10 px-2 rounded-full border border-red-500/20">
                                                    Lleno
                                                </span>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => handleApprove(p.id)}
                                                    className="w-7 h-7 rounded-full bg-emerald-600 hover:bg-emerald-500 flex items-center justify-center text-white"
                                                    title="Aprobar"
                                                >
                                                    <Check className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => handleDecline(p.id)}
                                                className="w-7 h-7 rounded-full bg-red-600/50 hover:bg-red-500 flex items-center justify-center text-white"
                                                title="Rechazar"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                <div className="flex-1 min-h-[8rem] flex flex-col bg-white/5 border border-white/10 rounded-xl overflow-hidden">
                    <div className="px-3 py-1.5 text-[10px] font-black text-white/70 uppercase tracking-widest border-b border-white/10 flex justify-between bg-black/40">
                        <span>Mesa aprobada</span>
                        <span className="text-indigo-300">{approvedPlayers.length} / {effectiveMaxPlayers}</span>
                    </div>
                    <div className="flex-1 overflow-y-auto p-1 live-scroll min-h-0">
                        {approvedPlayers.length === 0 ? (
                            <div className="h-full min-h-[6rem] flex flex-col items-center justify-center text-white/30 text-[11px] uppercase tracking-widest font-bold text-center px-4">
                                Nadie ha entrado a la sala todavía
                            </div>
                        ) : (
                            approvedSorted.map((p) => {
                                const donated = donationFor(p.id, p.name);
                                return (
                                    <div key={p.id} className="flex items-center justify-between p-2 rounded-lg hover:bg-white/5 group">
                                        <div className="flex items-center gap-2 flex-wrap min-w-0">
                                            <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-indigo-600 to-purple-500 flex items-center justify-center text-[10px] font-black text-white shadow-inner shrink-0">
                                                {p.name?.[0]?.toUpperCase() || '?'}
                                            </div>
                                            <span className="text-xs font-bold text-white/90 truncate">{p.name}</span>
                                            {donated > 0 && (
                                                <span className="text-[9px] font-black text-emerald-400/90 bg-emerald-500/15 px-1.5 py-0.5 rounded">
                                                    +${donated.toLocaleString('es-MX')}
                                                </span>
                                            )}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => handleDecline(p.id)}
                                            className="w-7 h-7 rounded-full hover:bg-red-500/20 text-red-400 opacity-70 group-hover:opacity-100 transition-all flex items-center justify-center shrink-0"
                                            title="Quitar de la mesa"
                                        >
                                            <UserMinus className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>

        </div>
      </>
      ) : activeTab === 'tableros' ? (
      <>
        {/* PESTAÑA TABLEROS */}
         <div className="flex flex-col gap-3 bg-[#1e1e24] p-3">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest px-1">Progreso de Jugadores</h3>
            {players.filter(p => p.status === 'approved').length === 0 && (
                <div className="flex flex-col items-center justify-center p-8 text-gray-500 text-center border border-dashed border-gray-700/50 rounded-xl">
                    <p className="text-xs font-semibold">No hay jugadores aprobados.</p>
                </div>
            )}
            {approvedCount > 0 && tablerosRanked.length === 0 && (
                <div className="rounded-xl border border-dashed border-amber-600/30 bg-amber-950/20 p-4 text-center text-[11px] text-amber-100/80">
                    Los cartones se asignan al aprobar jugadores. Aquí verás el orden (primer lugar, segundo lugar…).
                </div>
            )}
            {tablerosRanked.length > 0 && (
                <div className="rounded-xl border border-amber-500/25 bg-gradient-to-br from-amber-950/40 to-black/30 p-3 shadow-inner">
                    <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-200/90 mb-2.5">
                        Orden en la mesa
                    </h4>
                    <ol className="flex flex-col gap-2 list-none m-0 p-0">
                        {tablerosRanked.map(({ p, rank, markCount, eliminated, faltan }) => (
                            <li
                                key={p.id}
                                className={`flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-lg border border-white/10 bg-black/20 px-2.5 py-2 text-left ${eliminated ? 'opacity-40 grayscale' : ''}`}
                            >
                                {eliminated ? (
                                    <span className="text-[11px] font-black text-red-500 shrink-0">💀 OUT</span>
                                ) : (
                                    <span className="text-[11px] font-black text-amber-300 shrink-0">{loteriaPlaceLabel(rank)}</span>
                                )}
                                <span className={`text-[11px] font-bold truncate min-w-0 ${eliminated ? 'text-gray-500 line-through' : 'text-white'}`}>— {p.name}</span>
                                
                                {gameMode === 'single' ? (
                                    eliminated ? null : (
                                        faltan === 1 ? (
                                        <span className="ml-auto text-[9px] font-black uppercase text-gray-500 shrink-0">Eligiendo...</span>
                                        ) : (
                                        <span className="ml-auto text-[9px] font-black uppercase text-emerald-400 shrink-0">Superviviente</span>
                                        )
                                    )
                                ) : (
                                    <span className="text-[10px] text-gray-400 ml-auto shrink-0">{markCount}/16</span>
                                )}
                            </li>
                        ))}
                    </ol>
                </div>
            )}
            
            {gameMode !== 'single' && (
            <div className="grid grid-cols-2 gap-3 mt-2">
                {tablerosRanked.map(({ p, marks, boardCards, faltan, rank }) => (
                    <div key={p.id} className="flex flex-col gap-2 bg-[#1e1e24] border border-white/10 rounded-xl p-2 shadow items-center relative overflow-hidden opacity-95 hover:opacity-100 transition-opacity">
                        
                        {/* The Board */}
                        <div className="w-full grid grid-cols-4 gap-[2px] bg-black/40 p-1.5 rounded-lg border border-white/5 relative z-10">
                            {boardCards.map(c => {
                                const isMarked = marks.has(c.id);
                                return (
                                <div key={c.id} className={`aspect-[3/4] rounded-[1px] relative overflow-hidden ${isMarked ? 'border border-[#d32f2f] ring-1 ring-[#d32f2f]/50' : 'border border-white/10 opacity-90'}`}>
                                    <Image
                                        src={getLoteriaCardImageCandidates(c.id)[0]}
                                        className="object-cover rounded-[1px]"
                                        alt=""
                                        fill
                                        sizes="(max-width: 768px) 60px, 90px"
                                        quality={50}
                                    />
                                    {isMarked && (
                                        <div className="absolute inset-0 bg-[#d32f2f]/80 flex items-center justify-center pointer-events-none">
                                            <span className="text-xs sm:text-[14px] drop-shadow-md brightness-[1.15]">🫘</span>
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
                            <span className="text-xs sm:text-[13px] font-black uppercase leading-tight truncate mt-0.5 mb-1 text-gray-200">
                                {p.name}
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
                                <div className="h-full bg-gradient-to-r from-fuchsia-600 to-indigo-500 transition-all duration-300" style={{ width: `${(marks.size / 16) * 100}%` }} />
                            </div>
                        </div>
                    </div>
                ))}
            </div>
            )}
         </div>
      </>
      ) : null}
    </div>
    {isPrizeEditorOpen && sessionId && onLoteriaPrizesChange && (
      <GamePrizesEditor
        sessionId={sessionId}
        prizes={loteriaPrizes}
        onChange={onLoteriaPrizesChange}
        onClose={() => setIsPrizeEditorOpen(false)}
      />
    )}
    </>
  );
}
