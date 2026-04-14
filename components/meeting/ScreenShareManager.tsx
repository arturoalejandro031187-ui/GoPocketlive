'use client';

import { useCallback, useRef, useState } from 'react';
import { useRoomContext } from '@livekit/components-react';
import { Track } from 'livekit-client';
import { createBufferedDisplayAudioTrack, type DisplayAudioPipeline } from '@/lib/audio/displayAudioPipeline';

export type ShareMode = 'window' | 'desktop' | 'browser' | 'browser_audio' | null;

/**
 * useScreenShare — hook que expone shareWindow(), shareBrowserTab() y shareDesktop()
 * using LiveKit room context to publish screen-share tracks.
 *
 * shareWindow()       → getDisplayMedia({ displaySurface: 'window' })
 * shareBrowserTab() → getDisplayMedia({ displaySurface: 'browser' }) — ideal para WhatsApp Web (audio de pestaña en Chrome)
 * shareDesktop()    → getDisplayMedia({ displaySurface: 'monitor' })
 *
 * Must be used inside a <LiveKitRoom> component.
 */
export function useScreenShare() {
    // LiveKit room context — puede no existir si este hook se usa fuera de LiveKitRoom.
    // Usamos try/catch para evitar el throw "No room provided".
    let room: any = null;
    try { room = useRoomContext(); } catch { }

    const [activeMode, setActiveMode] = useState<ShareMode>(null);
    const screenTrackRef = useRef<MediaStreamTrack | null>(null);
    /** Pista de audio original de getDisplayMedia (para detener captura del SO) */
    const audioTrackRef = useRef<MediaStreamTrack | null>(null);
    /** Pipeline Web Audio (buffer + compresor) — publicamos su outTrack, no el MediaStreamTrack crudo */
    const displayAudioPipelineRef = useRef<DisplayAudioPipeline | null>(null);

    const stopSharing = useCallback(async () => {
        if (!room) return;
        try {
            const localParticipant = room.localParticipant;
            const publications = Array.from(localParticipant.trackPublications.values()) as any[];
            for (const pub of publications) {
                if (pub.source === Track.Source.ScreenShare || pub.source === Track.Source.ScreenShareAudio) {
                    if (pub.track) {
                        await localParticipant.unpublishTrack(pub.track);
                    }
                }
            }
            if (displayAudioPipelineRef.current) {
                displayAudioPipelineRef.current.close();
                displayAudioPipelineRef.current = null;
            }
            if (screenTrackRef.current) {
                screenTrackRef.current.stop();
                screenTrackRef.current = null;
            }
            if (audioTrackRef.current) {
                audioTrackRef.current.stop();
                audioTrackRef.current = null;
            }
        } catch (e) {
            console.error('[ScreenShare] Error stopping:', e);
        }
        setActiveMode(null);
    }, [room]);

    const startShare = useCallback(async (mode: 'window' | 'desktop' | 'browser') => {
        if (!room) return;
        try {
            // If already sharing, stop first
            if (activeMode) {
                await stopSharing();
            }

            const surface =
                mode === 'desktop' ? 'monitor' : mode === 'browser' ? 'browser' : 'window';

            // Intentamos pedir más FPS para evitar “cámara lenta” en video compartido.
            // Nota: el navegador puede ignorar estas preferencias según hardware/energía/DRM.
            const videoPrefs =
                mode === 'desktop'
                    ? {
                        width: { ideal: 1920 },
                        height: { ideal: 1080 },
                        frameRate: { ideal: 30, max: 60 },
                    }
                    : {
                        width: { ideal: 1280 },
                        height: { ideal: 720 },
                        frameRate: { ideal: 30, max: 60 },
                    };

            // Request screen capture with displaySurface hint
            const displayMediaOptions: DisplayMediaStreamOptions = {
                video: {
                    // @ts-ignore — displaySurface is valid in most modern browsers
                    displaySurface: surface,
                    ...(videoPrefs as any),
                },
                audio: true,
            };

            let stream: MediaStream;
            try {
                stream = await navigator.mediaDevices.getDisplayMedia(displayMediaOptions);
            } catch (firstErr) {
                // Algunos navegadores no aceptan displaySurface 'browser' — reintentar como ventana
                if (mode === 'browser') {
                    const fallback: DisplayMediaStreamOptions = {
                        video: {
                            // @ts-ignore
                            displaySurface: 'window',
                            ...(videoPrefs as any),
                        },
                        audio: true,
                    };
                    stream = await navigator.mediaDevices.getDisplayMedia(fallback);
                } else {
                    throw firstErr;
                }
            }
            const videoTrack = stream.getVideoTracks()[0];
            const audioTrack = stream.getAudioTracks()[0];

            if (!videoTrack) {
                throw new Error('No video track from getDisplayMedia');
            }

            if (mode === 'desktop' && !audioTrack) {
                window.alert(
                    [
                        'No se recibió audio del escritorio.',
                        '',
                        'En Windows con Chrome o Edge:',
                        '• Al elegir «Pantalla completa» o «Ventana», marca «Compartir audio» o «Compartir audio del sistema».',
                        '• Si no aparece, prueba otra pantalla o actualiza el navegador.',
                        '• Firefox y algunos entornos no envían audio de pantalla completa.',
                    ].join('\n')
                );
            }

            // Re-intento: algunos browsers entregan un track con fps muy bajo.
            // Pedimos explícitamente el frameRate objetivo si es soportado.
            try {
                // @ts-ignore
                await videoTrack.applyConstraints?.({
                    // @ts-ignore
                    frameRate: { ideal: 30, max: 60 },
                    // @ts-ignore
                    width: (videoPrefs as any).width,
                    // @ts-ignore
                    height: (videoPrefs as any).height,
                });
            } catch {
                // Ignorar: applyConstraints no siempre está disponible / permitido.
            }

            // Store refs
            screenTrackRef.current = videoTrack;
            audioTrackRef.current = audioTrack || null;

            // Listen for user clicking browser's "Stop sharing" button
            videoTrack.addEventListener('ended', () => {
                void stopSharing();
            });

            // Publish through LiveKit
            await room.localParticipant.publishTrack(videoTrack, {
                source: Track.Source.ScreenShare,
                name: mode === 'browser' ? 'screen_browser_tab' : `screen_${mode}`,
            });

            if (audioTrack) {
                const pipeline = createBufferedDisplayAudioTrack(audioTrack);
                displayAudioPipelineRef.current = pipeline;
                await room.localParticipant.publishTrack(pipeline.outTrack, {
                    source: Track.Source.ScreenShareAudio,
                    name: `screen_audio_${mode}_buf`,
                });
                audioTrack.addEventListener('ended', () => {
                    void stopSharing();
                });
            }

            setActiveMode(mode);
        } catch (e: any) {
            if (e.name !== 'NotAllowedError' && e.name !== 'AbortError') {
                console.error('[ScreenShare] Error:', e);
            }
            // User cancelled — no action needed
        }
    }, [room, activeMode, stopSharing]);

    /**
     * Solo audio hacia el público: el navegador pide elegir fuente con video (requisito del SO), pero no publicamos video.
     * Orden: 1) selector sin restricción → puedes elegir **Ventana** (WhatsApp para Windows), **Pestaña** (WhatsApp Web) o pantalla.
     * 2) Fallback pestaña → ventana si el navegador lo exige.
     */
    const shareBrowserTabAudioOnly = useCallback(async () => {
        if (!room) return;
        try {
            if (activeMode) {
                await stopSharing();
            }

            const tryCapture = async (surface: 'browser' | 'window' | null): Promise<MediaStream> => {
                if (surface === null) {
                    return navigator.mediaDevices.getDisplayMedia({
                        video: {
                            width: { ideal: 1280 },
                            height: { ideal: 720 },
                            frameRate: { ideal: 30, max: 60 },
                        },
                        audio: true,
                    });
                }
                const opts: DisplayMediaStreamOptions = {
                    video: {
                        // @ts-ignore
                        displaySurface: surface,
                        width: { ideal: 1280 },
                        height: { ideal: 720 },
                        frameRate: { ideal: 30, max: 60 },
                    },
                    audio: true,
                };
                return navigator.mediaDevices.getDisplayMedia(opts);
            };

            let stream: MediaStream;
            try {
                stream = await tryCapture(null);
            } catch {
                try {
                    stream = await tryCapture('browser');
                } catch {
                    stream = await tryCapture('window');
                }
            }

            const videoTrack = stream.getVideoTracks()[0];
            const audioTrack = stream.getAudioTracks()[0];

            if (!audioTrack) {
                videoTrack?.stop();
                stream.getTracks().forEach((t) => t.stop());
                window.alert(
                    [
                        'No se capturó audio de esa fuente.',
                        '',
                        '• WhatsApp Web (Chrome): pestaña de web.whatsapp.com y marca «Compartir audio de la pestaña».',
                        '• WhatsApp para Windows: en el diálogo elige «Ventana» y la ventana de WhatsApp; si no hay audio, prueba «Pantalla completa» y marca compartir audio del sistema (Chrome/Edge en Windows).',
                        '• Móvil: abre WhatsApp Web en el navegador y comparte esa pestaña con audio.',
                    ].join('\n')
                );
                return;
            }

            screenTrackRef.current = null;
            audioTrackRef.current = audioTrack;

            audioTrack.addEventListener('ended', () => {
                void stopSharing();
            });

            // Buffer + compresor suave (reduce cortes) — publicar antes de parar el vídeo de la captura
            const pipeline = createBufferedDisplayAudioTrack(audioTrack);
            displayAudioPipelineRef.current = pipeline;

            await room.localParticipant.publishTrack(pipeline.outTrack, {
                source: Track.Source.ScreenShareAudio,
                name: 'display_audio_only_whatsapp_buf',
            });

            videoTrack?.stop();

            setActiveMode('browser_audio');
        } catch (e: any) {
            if (e.name !== 'NotAllowedError' && e.name !== 'AbortError') {
                console.error('[ScreenShare] Audio-only display capture error:', e);
            }
        }
    }, [room, activeMode, stopSharing]);

    const shareWindow = useCallback(() => startShare('window'), [startShare]);
    const shareBrowserTab = useCallback(() => startShare('browser'), [startShare]);
    const shareDesktop = useCallback(() => startShare('desktop'), [startShare]);

    return {
        shareWindow,
        shareBrowserTab,
        shareBrowserTabAudioOnly,
        shareDesktop,
        stopSharing,
        activeMode,
        isSharing: activeMode !== null,
    };
}
