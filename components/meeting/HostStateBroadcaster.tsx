'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useMaybeRoomContext } from '@livekit/components-react';
import { RoomEvent } from 'livekit-client';
import type { VideoOverlayItem } from '@/lib/video-overlay-types';
import { parsePodcastVideoOverlays } from '@/lib/video-overlay-types';

// ─── Types ──────────────────────────────────────────────────────────────────
export interface SoundboardAudio {
    id: string;
    url: string;
    name: string;
    duration_sec?: number;
}

export interface GamePrize {
    id: string; // Ej: prize-1
    rank: number; // 1 = 1er premio, 2 = 2do premio, etc
    type: 'cash' | 'physical';
    title: string;
    amount?: number; // si es en efectivo
    imageUrl?: string; // si es físico y tiene foto
}

export interface HostUIState {
    timestamp?: number;
    hostName?: string;
    isWhiteboardOn: boolean;
    isSlideModeOn: boolean;
    isPDFReaderOn?: boolean;
    isScreenSharing: boolean;
    isYouTubeOn: boolean;
    isYouTubeOnlyAudio?: boolean;
    youtubeVideoId: string | null;
    activeCameraIdentity: string | null;
    /** Celular = frame completo (contain); pantalla = llenar (cover); null = auto (cover en escritorio, contain en móvil). */
    cameraDisplayMode?: 'phone' | 'screen' | null;
    videoFilter?: string;
    wallpaperUrl?: string | null;
    /** Si es false, no se muestra el fondo aunque haya URL (panel streamer). */
    cameraWallpaperEnabled?: boolean;
    /** Estado de cámara del host (para espectadores: fondo solo cuando está apagada). */
    hostCameraOn?: boolean;
    /** Slide image URL (fallback when Supabase broadcast fails) — max 2KB */
    currentSlideImageUrl?: string | null;
    /** PDF Reader sync */
    pdfUrl?: string | null;
    pdfName?: string | null;
    pdfPage?: number;
    /** Estudio de radio: logo del show */
    studioLogoUrl?: string | null;
    /** Audios del soundboard (MP3 subidos) */
    soundboardAudios?: SoundboardAudio[];
    /** YouTube flotante: tamaño y posición */
    ytFloatSize?: { width: number; height: number };
    ytFloatPosition?: { x: number; y: number };
    /** Mezcladora: voz hacia LiveKit (0–100) y silencio */
    mixerVoiceVolume?: number;
    mixerVoiceMuted?: boolean;
    /** Mezcladora: YouTube en reproductores de todos (0–100) y silencio */
    mixerYoutubeVolume?: number;
    mixerYoutubeMuted?: boolean;
    /** Podcast: índice de cámara mostrada en el HUD (0 Host, 1 Celular, 2 Invitado) — espectadores igual que el host */
    podcastStudioCamSlot?: number;
    /** Beneficencia: barra de meta en overlay */
    beneficenciaGoalBarVisible?: boolean;
    /** Podcast/beneficencia: PNG sobre el video (posición % del contenedor) */
    podcastVideoOverlays?: VideoOverlayItem[];
    /** Gamificación: Lotería interactiva */
    loteriaCurrentCard?: string | null;
    loteriaShowBoard?: boolean;
    loteriaHistory?: number[];
    loteriaMaxPlayers?: number;
    loteriaPlayers?: { id: string; name: string; status: 'pending' | 'approved' }[];
    /** Rifa: el host abre inscripciones a la mesa antes de sacar cartas */
    loteriaRegistrationOpen?: boolean;
    /** Semilla de cartón por userId (jugadores aprobados); evita cartones duplicados */
    loteriaCartonSeeds?: Record<string, number>;
    /** Cartas marcadas localmente por userId. El visor cruza history/cartonSeed/playerMarks */
    loteriaPlayerMarks?: Record<string, number[]>;
    /** Modo de juego Lotería (Cartón lleno = full, 1 línea = lines, relámpago 1 = single) */
    loteriaGameMode?: 'full' | 'lines' | 'single';
    loteriaLayoutMode?: 'sidebar' | 'board-fullscreen-video-pip' | 'video-fullscreen-board-pip' | 'board-only' | 'video-only';
    /** Orden de llegada en Lotería (full/líneas): índice 0 = 1º lugar */
    loteriaWinOrder?: string[];
    /** Premios a mostrar en Lotería interactiva */
    loteriaPrizes?: GamePrize[];
    /** Gamificación: Bingo interactivo */
    bingoCurrentBall?: number | null;
    bingoShowBoard?: boolean;
    bingoHistory?: number[];
    bingoMaxPlayers?: number;
    bingoPlayers?: { id: string; name: string; status: 'pending' | 'approved' }[];
    bingoRegistrationOpen?: boolean;
    bingoCartonSeeds?: Record<string, number>;
    bingoPlayerMarks?: Record<string, number[]>;
    bingoGameMode?: 'full' | 'lines' | 'single';
    bingoLayoutMode?: 'sidebar' | 'board-fullscreen-video-pip' | 'video-fullscreen-board-pip' | 'board-only' | 'video-only';
    /** Orden de llegada al bingo (cartón/línea): índice 0 = 1º lugar */
    bingoWinOrder?: string[];
    /** Premios a mostrar en Bingo interactivo */
    bingoPrizes?: GamePrize[];
    /** Rifa: sorteo con boletos vendidos (bolas + reglas; los nombres los ve el espectador vía API) */
    rifaSorteoWinRule?: 'first' | 'third' | 'last';
    rifaSorteoHistory?: number[];
    rifaSorteoCurrentBall?: number | null;
    rifaSorteoLayoutMode?: 'sidebar' | 'board-fullscreen-video-pip' | 'video-fullscreen-board-pip' | 'board-only' | 'video-only';
    rifaSorteoOverlays?: { id: string; url: string; xPct: number; yPct: number; wPct: number }[];
    /** Synchronization timestamp */
    ts?: number;
}

const HOST_STATE_TOPIC = 'host_ui_state';

/** Lotería y Bingo: en modo `single` (1 carta / 1 bola) el cupo mínimo es 2 jugadores en mesa (sin contar al host). */
function clampTableGameMaxPlayers(raw: unknown, gameMode: 'full' | 'lines' | 'single' | undefined): number {
    const minCap = gameMode === 'single' ? 2 : 1;
    const n = Number(raw);
    const base = Number.isFinite(n) && n > 0 ? n : 10;
    return Math.max(minCap, Math.min(24, base));
}

// ─── Broadcaster (Host) ─────────────────────────────────────────────────────
export function HostStateBroadcaster({
    isWhiteboardOn,
    isSlideModeOn,
    isPDFReaderOn,
    isScreenSharing,
    isYouTubeOn,
    youtubeVideoId,
    activeCameraIdentity,
    cameraDisplayMode,
    videoFilter,
    wallpaperUrl,
    cameraWallpaperEnabled,
    hostCameraOn,
    currentSlideImageUrl,
    pdfUrl,
    pdfName,
    pdfPage,
    isYouTubeOnlyAudio,
    studioLogoUrl,
    soundboardAudios,
    ytFloatSize,
    ytFloatPosition,
    mixerVoiceVolume,
    mixerVoiceMuted,
    mixerYoutubeVolume,
    mixerYoutubeMuted,
    podcastStudioCamSlot,
    beneficenciaGoalBarVisible,
    podcastVideoOverlays,
    loteriaCurrentCard,
    loteriaShowBoard,
    loteriaHistory,
    loteriaMaxPlayers,
    loteriaPlayers,
    loteriaRegistrationOpen,
    loteriaCartonSeeds,
    loteriaPlayerMarks,
    loteriaGameMode,
    loteriaLayoutMode,
    loteriaWinOrder,
    loteriaPrizes,
    bingoCurrentBall,
    bingoShowBoard,
    bingoHistory,
    bingoMaxPlayers,
    bingoPlayers,
    bingoRegistrationOpen,
    bingoCartonSeeds,
    bingoPlayerMarks,
    bingoGameMode,
    bingoLayoutMode,
    bingoWinOrder,
    bingoPrizes,
    rifaSorteoWinRule,
    rifaSorteoHistory,
    rifaSorteoCurrentBall,
    rifaSorteoLayoutMode,
    rifaSorteoOverlays,
}: HostUIState) {
    const room: any = useMaybeRoomContext();

    const lastStateRef = useRef('');
    const currentStateRef = useRef<HostUIState>({ 
        timestamp: Date.now(),
        isWhiteboardOn, isSlideModeOn, isPDFReaderOn, isScreenSharing, 
        isYouTubeOn, youtubeVideoId, activeCameraIdentity, cameraDisplayMode: cameraDisplayMode ?? null, videoFilter, 
        isYouTubeOnlyAudio,
        wallpaperUrl,
        cameraWallpaperEnabled: cameraWallpaperEnabled !== false,
        hostCameraOn: typeof hostCameraOn === 'boolean' ? hostCameraOn : true, // default true si el padre aún no pasa el flag
        currentSlideImageUrl, pdfUrl, pdfName, pdfPage,
        studioLogoUrl, soundboardAudios, ytFloatSize, ytFloatPosition,
        mixerVoiceVolume, mixerVoiceMuted, mixerYoutubeVolume, mixerYoutubeMuted,
        podcastStudioCamSlot, beneficenciaGoalBarVisible,
        podcastVideoOverlays: Array.isArray(podcastVideoOverlays) ? podcastVideoOverlays : [],
        loteriaCurrentCard, loteriaShowBoard, loteriaHistory,
        loteriaMaxPlayers: clampTableGameMaxPlayers(loteriaMaxPlayers, loteriaGameMode),
        loteriaPlayers,
        loteriaRegistrationOpen,
        loteriaCartonSeeds,
        loteriaPlayerMarks,
        loteriaGameMode,
        loteriaLayoutMode,
        loteriaWinOrder: Array.isArray(loteriaWinOrder) ? loteriaWinOrder : [],
        loteriaPrizes: Array.isArray(loteriaPrizes) ? loteriaPrizes : [],
        bingoCurrentBall, bingoShowBoard, bingoHistory,
        bingoMaxPlayers: clampTableGameMaxPlayers(bingoMaxPlayers, bingoGameMode),
        bingoPlayers,
        bingoRegistrationOpen,
        bingoCartonSeeds,
        bingoPlayerMarks,
        bingoGameMode,
        bingoLayoutMode,
        bingoWinOrder: Array.isArray(bingoWinOrder) ? bingoWinOrder : [],
        bingoPrizes: Array.isArray(bingoPrizes) ? bingoPrizes : [],
        rifaSorteoWinRule: rifaSorteoWinRule === 'first' || rifaSorteoWinRule === 'third' || rifaSorteoWinRule === 'last' ? rifaSorteoWinRule : 'last',
        rifaSorteoHistory: Array.isArray(rifaSorteoHistory) ? rifaSorteoHistory : [],
        rifaSorteoCurrentBall: rifaSorteoCurrentBall ?? null,
        rifaSorteoLayoutMode,
        rifaSorteoOverlays: Array.isArray(rifaSorteoOverlays) ? rifaSorteoOverlays : [],
    });

    // Update the ref to store the latest state for late joiners
    useEffect(() => {
        currentStateRef.current = { 
            timestamp: Date.now(),
            isWhiteboardOn, isSlideModeOn, isPDFReaderOn, isScreenSharing, 
            isYouTubeOn, youtubeVideoId, activeCameraIdentity, cameraDisplayMode: cameraDisplayMode ?? null, videoFilter, 
            isYouTubeOnlyAudio,
            wallpaperUrl,
            cameraWallpaperEnabled: cameraWallpaperEnabled !== false,
            hostCameraOn: typeof hostCameraOn === 'boolean' ? hostCameraOn : true,
            currentSlideImageUrl, pdfUrl, pdfName, pdfPage,
            studioLogoUrl, soundboardAudios, ytFloatSize, ytFloatPosition,
            mixerVoiceVolume, mixerVoiceMuted, mixerYoutubeVolume, mixerYoutubeMuted,
            podcastStudioCamSlot, beneficenciaGoalBarVisible,
            podcastVideoOverlays: Array.isArray(podcastVideoOverlays) ? podcastVideoOverlays : [],
            loteriaCurrentCard, loteriaShowBoard, loteriaHistory,
            loteriaMaxPlayers: clampTableGameMaxPlayers(loteriaMaxPlayers, loteriaGameMode),
            loteriaPlayers,
            loteriaRegistrationOpen,
            loteriaCartonSeeds,
            loteriaPlayerMarks,
            loteriaGameMode,
            loteriaLayoutMode,
            loteriaWinOrder: Array.isArray(loteriaWinOrder) ? loteriaWinOrder : [],
            loteriaPrizes: Array.isArray(loteriaPrizes) ? loteriaPrizes : [],
            bingoCurrentBall, bingoShowBoard, bingoHistory,
            bingoMaxPlayers: clampTableGameMaxPlayers(bingoMaxPlayers, bingoGameMode),
            bingoPlayers,
            bingoRegistrationOpen,
            bingoCartonSeeds,
            bingoPlayerMarks,
            bingoGameMode,
            bingoLayoutMode,
            bingoWinOrder: Array.isArray(bingoWinOrder) ? bingoWinOrder : [],
            bingoPrizes: Array.isArray(bingoPrizes) ? bingoPrizes : [],
            rifaSorteoWinRule: rifaSorteoWinRule === 'first' || rifaSorteoWinRule === 'third' || rifaSorteoWinRule === 'last' ? rifaSorteoWinRule : 'last',
            rifaSorteoHistory: Array.isArray(rifaSorteoHistory) ? rifaSorteoHistory : [],
            rifaSorteoCurrentBall: rifaSorteoCurrentBall ?? null,
            rifaSorteoLayoutMode,
            rifaSorteoOverlays: Array.isArray(rifaSorteoOverlays) ? rifaSorteoOverlays : [],
        };
    }, [isWhiteboardOn, isSlideModeOn, isPDFReaderOn, isScreenSharing, isYouTubeOn, youtubeVideoId, activeCameraIdentity, cameraDisplayMode, videoFilter, isYouTubeOnlyAudio, wallpaperUrl, cameraWallpaperEnabled, hostCameraOn, currentSlideImageUrl, pdfUrl, pdfName, pdfPage, studioLogoUrl, soundboardAudios, ytFloatSize, ytFloatPosition, mixerVoiceVolume, mixerVoiceMuted, mixerYoutubeVolume, mixerYoutubeMuted, podcastStudioCamSlot, beneficenciaGoalBarVisible, podcastVideoOverlays, loteriaCurrentCard, loteriaShowBoard, loteriaHistory, loteriaMaxPlayers, loteriaPlayers, loteriaRegistrationOpen, loteriaCartonSeeds, loteriaPlayerMarks, loteriaGameMode, loteriaLayoutMode, loteriaWinOrder, loteriaPrizes, bingoCurrentBall, bingoShowBoard, bingoHistory, bingoMaxPlayers, bingoPlayers, bingoRegistrationOpen, bingoCartonSeeds, bingoPlayerMarks, bingoGameMode, bingoLayoutMode, bingoWinOrder, bingoPrizes, rifaSorteoWinRule, rifaSorteoHistory, rifaSorteoCurrentBall, rifaSorteoLayoutMode, rifaSorteoOverlays]);

    const broadcastState = useCallback((state: HostUIState) => {
        if (!room) return;
        try {
            const payload = { 
                type: HOST_STATE_TOPIC, 
                ...state,
                ts: Date.now() 
            };
            const data = JSON.stringify(payload);
            const encoder = new TextEncoder();
            room.localParticipant.publishData(encoder.encode(data), { reliable: true });
            console.log('[HostStateBroadcaster] Broadcasted:', payload);
        } catch (e) {
            console.error('[HostStateBroadcaster] Error:', e);
        }
    }, [room]);

    // Main broadcast on change
    useEffect(() => {
        const state: HostUIState = { 
            timestamp: Date.now(),
            isWhiteboardOn, isSlideModeOn, isPDFReaderOn: !!isPDFReaderOn, 
            isScreenSharing, isYouTubeOn, youtubeVideoId, activeCameraIdentity, 
            cameraDisplayMode: cameraDisplayMode ?? null,
            videoFilter, wallpaperUrl,
            cameraWallpaperEnabled: cameraWallpaperEnabled !== false,
            hostCameraOn: typeof hostCameraOn === 'boolean' ? hostCameraOn : true,
            currentSlideImageUrl,
            pdfUrl, pdfName, pdfPage, isYouTubeOnlyAudio,
            studioLogoUrl, soundboardAudios, ytFloatSize, ytFloatPosition,
            mixerVoiceVolume, mixerVoiceMuted, mixerYoutubeVolume, mixerYoutubeMuted,
            podcastStudioCamSlot, beneficenciaGoalBarVisible,
            podcastVideoOverlays: Array.isArray(podcastVideoOverlays) ? podcastVideoOverlays : [],
            loteriaCurrentCard, loteriaShowBoard, loteriaHistory,
            loteriaMaxPlayers: clampTableGameMaxPlayers(loteriaMaxPlayers, loteriaGameMode),
            loteriaPlayers,
            loteriaRegistrationOpen: !!loteriaRegistrationOpen,
            loteriaCartonSeeds: loteriaCartonSeeds && typeof loteriaCartonSeeds === 'object' ? loteriaCartonSeeds : {},
            loteriaPlayerMarks: loteriaPlayerMarks && typeof loteriaPlayerMarks === 'object' ? loteriaPlayerMarks : {},
            loteriaGameMode,
            loteriaLayoutMode,
            loteriaWinOrder: Array.isArray(loteriaWinOrder) ? loteriaWinOrder : [],
            loteriaPrizes: Array.isArray(loteriaPrizes) ? loteriaPrizes : [],
            bingoCurrentBall, bingoShowBoard, bingoHistory,
            bingoMaxPlayers: clampTableGameMaxPlayers(bingoMaxPlayers, bingoGameMode),
            bingoPlayers,
            bingoRegistrationOpen: !!bingoRegistrationOpen,
            bingoCartonSeeds: bingoCartonSeeds && typeof bingoCartonSeeds === 'object' ? bingoCartonSeeds : {},
            bingoPlayerMarks: bingoPlayerMarks && typeof bingoPlayerMarks === 'object' ? bingoPlayerMarks : {},
            bingoGameMode,
            bingoLayoutMode,
            bingoWinOrder: Array.isArray(bingoWinOrder) ? bingoWinOrder : [],
            bingoPrizes: Array.isArray(bingoPrizes) ? bingoPrizes : [],
            rifaSorteoWinRule: rifaSorteoWinRule === 'first' || rifaSorteoWinRule === 'third' || rifaSorteoWinRule === 'last' ? rifaSorteoWinRule : 'last',
            rifaSorteoHistory: Array.isArray(rifaSorteoHistory)
                ? rifaSorteoHistory.map((n: unknown) => Number(n)).filter((n: number) => Number.isFinite(n) && n > 0)
                : [],
            rifaSorteoCurrentBall: (() => {
                const v = rifaSorteoCurrentBall;
                if (v == null || v === '') return null;
                const n = typeof v === 'number' ? v : Number(v);
                return Number.isFinite(n) && n > 0 ? n : null;
            })(),
            rifaSorteoLayoutMode: (() => {
                const m = rifaSorteoLayoutMode;
                if (m === 'board-fullscreen-video-pip' || m === 'video-fullscreen-board-pip' || m === 'board-only' || m === 'video-only' || m === 'sidebar') return m;
                return 'sidebar';
            })(),
            rifaSorteoOverlays: (() => {
                if (!Array.isArray(rifaSorteoOverlays)) return [];
                return rifaSorteoOverlays.slice(0, 8).reduce<{ id: string; url: string; xPct: number; yPct: number; wPct: number }[]>((acc, raw) => {
                    if (!raw || typeof raw !== 'object') return acc;
                    const o = raw as Record<string, unknown>;
                    const id = typeof o.id === 'string' ? o.id : '';
                    const url = typeof o.url === 'string' ? o.url.slice(0, 2048) : '';
                    if (!id || !url) return acc;
                    const xPct = Math.max(0, Math.min(100, Number(o.xPct) || 0));
                    const yPct = Math.max(0, Math.min(100, Number(o.yPct) || 0));
                    const wPct = Math.max(4, Math.min(80, Number(o.wPct) || 18));
                    acc.push({ id, url, xPct, yPct, wPct });
                    return acc;
                }, []);
            })(),
        };
        const stateStr = JSON.stringify(state);

        if (stateStr === lastStateRef.current) return;
        lastStateRef.current = stateStr;

        broadcastState(state);
    }, [broadcastState, isWhiteboardOn, isSlideModeOn, isPDFReaderOn, isScreenSharing, isYouTubeOn, youtubeVideoId, activeCameraIdentity, cameraDisplayMode, videoFilter, wallpaperUrl, cameraWallpaperEnabled, hostCameraOn, currentSlideImageUrl, pdfUrl, pdfName, pdfPage, isYouTubeOnlyAudio, studioLogoUrl, soundboardAudios, ytFloatSize, ytFloatPosition, mixerVoiceVolume, mixerVoiceMuted, mixerYoutubeVolume, mixerYoutubeMuted, podcastStudioCamSlot, beneficenciaGoalBarVisible, podcastVideoOverlays, loteriaCurrentCard, loteriaShowBoard, loteriaHistory, loteriaMaxPlayers, loteriaPlayers, loteriaRegistrationOpen, loteriaCartonSeeds, loteriaPlayerMarks, loteriaGameMode, loteriaLayoutMode, loteriaWinOrder, loteriaPrizes, bingoCurrentBall, bingoShowBoard, bingoHistory, bingoMaxPlayers, bingoPlayers, bingoRegistrationOpen, bingoCartonSeeds, bingoPlayerMarks, bingoGameMode, bingoLayoutMode, bingoWinOrder, bingoPrizes, rifaSorteoWinRule, rifaSorteoHistory, rifaSorteoCurrentBall, rifaSorteoLayoutMode, rifaSorteoOverlays]);

    // Late joiner support
    useEffect(() => {
        if (!room) return;
        const handleParticipantConnected = () => {
            setTimeout(() => { broadcastState(currentStateRef.current); }, 1000);
        };
        room.on(RoomEvent.ParticipantConnected, handleParticipantConnected);
        return () => { room.off(RoomEvent.ParticipantConnected, handleParticipantConnected); };
    }, [room, broadcastState]);

    return null;
}

// ─── Receiver (Viewer) ──────────────────────────────────────────────────────
export function HostStateReceiver({
    onStateChange,
}: {
    onStateChange: (state: HostUIState) => void;
}) {
    const room: any = useMaybeRoomContext();

    const lastTsRef = useRef(0);

    useEffect(() => {
        if (!room) return;

        const handleData = (payload: Uint8Array) => {
            try {
                const decoder = new TextDecoder();
                const data = JSON.parse(decoder.decode(payload));
                if (data.type === HOST_STATE_TOPIC) {
                    console.log('[HostStateReceiver] RAW Data:', data);
                    
                    // Prevention: only process newer updates
                    if (data.ts && data.ts < lastTsRef.current) return;
                    if (data.ts) lastTsRef.current = data.ts;

                    const loteriaGameModeRx: 'full' | 'lines' | 'single' = (() => {
                        const m = data.loteriaGameMode;
                        if (m === 'full' || m === 'lines' || m === 'single') return m;
                        return 'full';
                    })();

                    const bingoGameModeRx: 'full' | 'lines' | 'single' = (() => {
                        const m = data.bingoGameMode;
                        if (m === 'full' || m === 'lines' || m === 'single') return m;
                        return 'full';
                    })();

                    const newState: HostUIState = {
                        timestamp: data.timestamp || Date.now(),
                        isWhiteboardOn: !!data.isWhiteboardOn,
                        isSlideModeOn: !!data.isSlideModeOn,
                        isPDFReaderOn: !!data.isPDFReaderOn,
                        isScreenSharing: !!data.isScreenSharing,
                        isYouTubeOn: !!data.isYouTubeOn,
                        isYouTubeOnlyAudio: !!data.isYouTubeOnlyAudio,
                        youtubeVideoId: data.youtubeVideoId || null,
                        activeCameraIdentity: data.activeCameraIdentity || null,
                        cameraDisplayMode: (() => {
                            const m = data.cameraDisplayMode;
                            if (m === 'phone' || m === 'screen') return m;
                            return null;
                        })(),
                        videoFilter: data.videoFilter || 'none',
                        wallpaperUrl: data.wallpaperUrl || null,
                        cameraWallpaperEnabled: data.cameraWallpaperEnabled !== false,
                        hostCameraOn: typeof data.hostCameraOn === 'boolean' ? data.hostCameraOn : true,
                        currentSlideImageUrl: data.currentSlideImageUrl || null,
                        pdfUrl: data.pdfUrl || null,
                        pdfName: data.pdfName || null,
                        pdfPage: data.pdfPage || 1,
                        studioLogoUrl: data.studioLogoUrl || null,
                        soundboardAudios: Array.isArray(data.soundboardAudios) ? data.soundboardAudios : [],
                        ytFloatSize: data.ytFloatSize || undefined,
                        ytFloatPosition: data.ytFloatPosition || undefined,
                        mixerVoiceVolume: typeof data.mixerVoiceVolume === 'number' ? data.mixerVoiceVolume : 100,
                        mixerVoiceMuted: !!data.mixerVoiceMuted,
                        mixerYoutubeVolume: typeof data.mixerYoutubeVolume === 'number' ? data.mixerYoutubeVolume : 100,
                        mixerYoutubeMuted: !!data.mixerYoutubeMuted,
                        podcastStudioCamSlot: typeof data.podcastStudioCamSlot === 'number' ? Math.max(0, Math.min(2, data.podcastStudioCamSlot)) : 0,
                        beneficenciaGoalBarVisible: data.beneficenciaGoalBarVisible !== false,
                        podcastVideoOverlays: parsePodcastVideoOverlays(data.podcastVideoOverlays),
                        loteriaCurrentCard: data.loteriaCurrentCard || null,
                        loteriaShowBoard: !!data.loteriaShowBoard,
                        loteriaHistory: Array.isArray(data.loteriaHistory)
                            ? data.loteriaHistory.map((n: unknown) => Number(n)).filter((n: number) => Number.isFinite(n) && n > 0)
                            : [],
                        loteriaMaxPlayers: clampTableGameMaxPlayers(data.loteriaMaxPlayers, loteriaGameModeRx),
                        loteriaPlayers: Array.isArray(data.loteriaPlayers) ? data.loteriaPlayers : [],
                        loteriaRegistrationOpen: !!data.loteriaRegistrationOpen,
                        loteriaCartonSeeds:
                            data.loteriaCartonSeeds && typeof data.loteriaCartonSeeds === 'object' && !Array.isArray(data.loteriaCartonSeeds)
                                ? Object.fromEntries(
                                      Object.entries(data.loteriaCartonSeeds as Record<string, unknown>).reduce<[string, number][]>((acc, [k, v]) => {
                                          const n = typeof v === 'number' ? v : Number(v);
                                          if (Number.isFinite(n)) acc.push([k, n]);
                                          return acc;
                                      }, []),
                                  )
                                : {},
                        loteriaPlayerMarks:
                            data.loteriaPlayerMarks && typeof data.loteriaPlayerMarks === 'object' && !Array.isArray(data.loteriaPlayerMarks)
                                ? Object.fromEntries(
                                      Object.entries(data.loteriaPlayerMarks as Record<string, unknown>).reduce<[string, number[]][]>((acc, [k, arr]) => {
                                          if (Array.isArray(arr)) {
                                              const validArr = arr.map(Number).filter(n => Number.isFinite(n) && n > 0);
                                              if (validArr.length >= 0) acc.push([k, validArr]); // Even empty arrays are okay
                                          }
                                          return acc;
                                      }, [])
                                  )
                                : {},
                        loteriaGameMode: loteriaGameModeRx,
                        loteriaLayoutMode: (() => {
                            const m = data.loteriaLayoutMode;
                            if (m === 'board-fullscreen-video-pip' || m === 'video-fullscreen-board-pip' || m === 'board-only' || m === 'video-only' || m === 'sidebar') return m;
                            return 'sidebar';
                        })(),
                        loteriaWinOrder: Array.isArray(data.loteriaWinOrder)
                            ? (data.loteriaWinOrder as unknown[]).filter((x): x is string => typeof x === 'string')
                            : [],
                        loteriaPrizes: Array.isArray(data.loteriaPrizes) ? data.loteriaPrizes : [],
                        bingoCurrentBall: (() => {
                            const v = data.bingoCurrentBall;
                            if (v == null || v === '') return null;
                            const n = typeof v === 'number' ? v : Number(v);
                            return Number.isFinite(n) && n > 0 ? n : null;
                        })(),
                        bingoShowBoard: !!data.bingoShowBoard,
                        bingoHistory: Array.isArray(data.bingoHistory)
                            ? data.bingoHistory.map((n: unknown) => Number(n)).filter((n: number) => Number.isFinite(n) && n > 0)
                            : [],
                        bingoMaxPlayers: clampTableGameMaxPlayers(data.bingoMaxPlayers, bingoGameModeRx),
                        bingoPlayers: Array.isArray(data.bingoPlayers) ? data.bingoPlayers : [],
                        bingoRegistrationOpen: !!data.bingoRegistrationOpen,
                        bingoCartonSeeds:
                            data.bingoCartonSeeds && typeof data.bingoCartonSeeds === 'object' && !Array.isArray(data.bingoCartonSeeds)
                                ? Object.fromEntries(
                                      Object.entries(data.bingoCartonSeeds as Record<string, unknown>).reduce<[string, number][]>((acc, [k, v]) => {
                                          const n = typeof v === 'number' ? v : Number(v);
                                          if (Number.isFinite(n)) acc.push([k, n]);
                                          return acc;
                                      }, []),
                                  )
                                : {},
                        bingoPlayerMarks:
                            data.bingoPlayerMarks && typeof data.bingoPlayerMarks === 'object' && !Array.isArray(data.bingoPlayerMarks)
                                ? Object.fromEntries(
                                      Object.entries(data.bingoPlayerMarks as Record<string, unknown>).reduce<[string, number[]][]>((acc, [k, arr]) => {
                                          if (Array.isArray(arr)) {
                                              const validArr = arr.map(Number).filter(n => Number.isFinite(n) && n > 0);
                                              if (validArr.length >= 0) acc.push([k, validArr]);
                                          }
                                          return acc;
                                      }, [])
                                  )
                                : {},
                        bingoGameMode: bingoGameModeRx,
                        bingoLayoutMode: (() => {
                            const m = data.bingoLayoutMode;
                            if (m === 'board-fullscreen-video-pip' || m === 'video-fullscreen-board-pip' || m === 'board-only' || m === 'video-only' || m === 'sidebar') return m;
                            return 'sidebar';
                        })(),
                        bingoWinOrder: Array.isArray(data.bingoWinOrder)
                            ? (data.bingoWinOrder as unknown[]).filter((x): x is string => typeof x === 'string')
                            : [],
                        bingoPrizes: Array.isArray(data.bingoPrizes) ? data.bingoPrizes : [],
                        rifaSorteoWinRule: (() => {
                            const r = data.rifaSorteoWinRule;
                            if (r === 'first' || r === 'third' || r === 'last') return r;
                            return 'last';
                        })(),
                        rifaSorteoHistory: Array.isArray(data.rifaSorteoHistory)
                            ? data.rifaSorteoHistory.map((n: unknown) => Number(n)).filter((n: number) => Number.isFinite(n) && n > 0)
                            : [],
                        rifaSorteoCurrentBall: (() => {
                            const v = data.rifaSorteoCurrentBall;
                            if (v == null || v === '') return null;
                            const n = typeof v === 'number' ? v : Number(v);
                            return Number.isFinite(n) && n > 0 ? n : null;
                        })(),
                        rifaSorteoLayoutMode: (() => {
                            const m = data.rifaSorteoLayoutMode;
                            if (m === 'board-fullscreen-video-pip' || m === 'video-fullscreen-board-pip' || m === 'board-only' || m === 'video-only' || m === 'sidebar') return m;
                            return 'sidebar';
                        })(),
                        rifaSorteoOverlays: (() => {
                            const arr = data.rifaSorteoOverlays;
                            if (!Array.isArray(arr)) return [];
                            return arr.slice(0, 8).reduce<{ id: string; url: string; xPct: number; yPct: number; wPct: number }[]>((acc, raw) => {
                                if (!raw || typeof raw !== 'object') return acc;
                                const o = raw as Record<string, unknown>;
                                const id = typeof o.id === 'string' ? o.id : '';
                                const url = typeof o.url === 'string' ? o.url.slice(0, 2048) : '';
                                if (!id || !url) return acc;
                                const xPct = Math.max(0, Math.min(100, Number(o.xPct) || 0));
                                const yPct = Math.max(0, Math.min(100, Number(o.yPct) || 0));
                                const wPct = Math.max(4, Math.min(80, Number(o.wPct) || 18));
                                acc.push({ id, url, xPct, yPct, wPct });
                                return acc;
                            }, []);
                        })(),
                        ts: data.ts
                    };
                    
                    onStateChange(newState);
                }
            } catch (e) {
                console.error('[HostStateReceiver] Parse error:', e);
            }
        };

        room.on(RoomEvent.DataReceived, handleData);
        return () => { room.off(RoomEvent.DataReceived, handleData); };
    }, [room, onStateChange]);

    return null;
}

/** Legacy hook support if needed */
export function useHostState(): HostUIState {
    const [state, setState] = useState<HostUIState>({
        timestamp: Date.now(),
        isWhiteboardOn: false,
        isSlideModeOn: false,
        isScreenSharing: false,
        isYouTubeOn: false,
        youtubeVideoId: null,
        activeCameraIdentity: null,
        videoFilter: 'none',
    });
    return state; // This would need a receiver to update, but the app uses HostStateReceiver component
}
