'use client';

import { useEffect, useRef, useState, useCallback, type MutableRefObject } from 'react';
import { Circle, Square, Download, Monitor, Layout, Mic, Pause, Play } from 'lucide-react';

// ════════════════════════════════════════════════════════════════════════════════
// LocalRecorder — Records the live session to the host's computer.
// Modos (alineados con la UI):
//   • Panel Completo (`full`) – toda la pestaña: cabecera, barras, panel lateral, área de vídeo (vista “dashboard”).
//   • Solo panel (`panel`) – solo el recuadro `panelRef` (vídeo principal + PiP/cámara), sin el resto del chrome.
//   • Solo audio (`audio`) – archivo de audio (WebM/Opus u OGG según navegador; no MP3 nativo).
// Audio: mezcla siempre el stream de programa del live (`localRecordingAudioStream`: mic/estudio/EQ) + audio de pestaña si existe.
// ZERO server cost — everything stays on disk.
// Pausa / reanudar: mismo MediaRecorder y un solo archivo WebM; el tiempo en pausa no se graba
// (API nativa pause/resume; Chrome/Edge recomendado).
// ════════════════════════════════════════════════════════════════════════════════

type RecordMode = 'panel' | 'full' | 'audio';

interface LocalRecorderProps {
    sessionTitle?: string;
    hostName?: string;
    panelRef?: React.RefObject<HTMLDivElement | null>;
    /** Botón principal en cabecera clara (live venta / rifa). */
    headerTone?: 'dark' | 'light';
    /**
     * Audio del programa del live (mic procesado, EQ, escritorio/música por AudioEqualizer, etc.).
     * getDisplayMedia solo captura la salida de audio *de la pestaña* (YouTube incrustado, etc.);
     * la voz del host y el audio de “programa” externo no entran ahí, hay que sumarlos.
     */
    localRecordingAudioStream?: MediaStream | null;
    /**
     * Ref al stream de programa actual (misma señal que va al espectador). Prioridad sobre la prop
     * para evitar cierres obsoletos si el ecualizador se desmontaba al cambiar de pestaña.
     */
    localRecordingAudioStreamRef?: React.MutableRefObject<MediaStream | null>;
}

/**
 * Mezcla en una sola pista grabable:
 * - Audio de la pestaña capturada (YouTube en la página, sonidos del tab si marcas «Compartir audio»)
 * - Audio del programa del live (mic + mezcla del estudio: escritorio, etc.)
 *
 * Incluir **siempre** el programa evita silencio en «Solo panel» si Region Capture o el diálogo
 * dejan sin pistas de pestaña, y en «Solo audio» si no se marca compartir audio de pestaña.
 */
async function mergeDisplayAndProgramAudio(
    displayStream: MediaStream,
    programStream: MediaStream | null | undefined,
    ctxRef: MutableRefObject<AudioContext | null>,
): Promise<MediaStream> {
    const videoTracks = [...displayStream.getVideoTracks()];
    const tabAudioTracks = [...displayStream.getAudioTracks()].filter((t) => t.readyState === 'live');
    const programTracks =
        programStream?.getAudioTracks().filter((t) => t.readyState === 'live') ?? [];

    if (tabAudioTracks.length === 0 && programTracks.length === 0) {
        return displayStream;
    }

    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) {
        console.warn('[LocalRecorder] Sin AudioContext: se intenta passthrough de pistas sin mezcla.');
        return new MediaStream([...videoTracks, ...tabAudioTracks, ...programTracks]);
    }

    const ctx = new AC();
    ctxRef.current = ctx;
    try {
        await ctx.resume();
    } catch {
        /* noop */
    }

    const dest = ctx.createMediaStreamDestination();

    const connectWithGain = (track: MediaStreamTrack, gain: number) => {
        const src = ctx.createMediaStreamSource(new MediaStream([track]));
        const g = ctx.createGain();
        g.gain.value = gain;
        src.connect(g);
        g.connect(dest);
    };

    tabAudioTracks.forEach((t) => connectWithGain(t, 0.92));
    /**
     * Usar la pista de programa **sin** `clone()`. Las pistas salidas de `MediaStreamDestination`
     * (EQ / Web Audio) en Chrome suelen quedar **mudas** al clonarlas en otro AudioContext;
     * la misma pista sí puede enrutarse a un segundo grafo de grabación.
     * No llamamos `stop()` en estas pistas al cerrar el ctx: las sigue usando LiveKit/EQ.
     */
    programTracks.forEach((t) => connectWithGain(t, 1));

    return new MediaStream([...videoTracks, ...dest.stream.getAudioTracks()]);
}

export function LocalRecorder({
    sessionTitle,
    panelRef,
    headerTone = 'dark',
    localRecordingAudioStream,
    localRecordingAudioStreamRef,
}: LocalRecorderProps) {
    const [recording, setRecording] = useState(false);
    /** true = grabación activa; false = en pausa (mismo archivo, sin escribir datos) */
    const [recordingPaused, setRecordingPaused] = useState(false);
    const [elapsed, setElapsed] = useState(0);
    const [blobUrl, setBlobUrl] = useState<string | null>(null);
    const [fileSize, setFileSize] = useState(0);
    const [showPicker, setShowPicker] = useState(false);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const cropAnimRef = useRef<number>(0);
    const cropCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const cropVideoRef = useRef<HTMLVideoElement | null>(null);
    /** Refrescar mux WebM periódicamente (evita cortes a ~10–15s con VP9 + keyframes largos) */
    const requestDataIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    /** Para el nombre de archivo al descargar (audio vs video) */
    const lastRecordedMimeRef = useRef<string>('video/webm');
    /** Grafo Web Audio usado al mezclar pestaña + audio de programa (misma pista que LiveKit, sin clone). */
    const recordingAudioCtxRef = useRef<AudioContext | null>(null);

    const releaseRecordingAudioGraph = useCallback(() => {
        if (recordingAudioCtxRef.current) {
            try {
                recordingAudioCtxRef.current.close();
            } catch {
                /* noop */
            }
            recordingAudioCtxRef.current = null;
        }
    }, []);

    const clearRequestDataInterval = useCallback(() => {
        if (requestDataIntervalRef.current) {
            clearInterval(requestDataIntervalRef.current);
            requestDataIntervalRef.current = null;
        }
    }, []);

    const startRecording = useCallback(async (mode: RecordMode) => {
        setShowPicker(false);

        // Clean up any previous recording (una sesión nueva reemplaza la anterior en memoria)
        if (blobUrl) {
            const ok = window.confirm(
                '¿Iniciar una grabación nueva?\n\nLa grabación anterior solo está en la memoria del navegador: descárgala antes si la quieres conservar; al continuar se descartará.'
            );
            if (!ok) return;
            URL.revokeObjectURL(blobUrl);
            setBlobUrl(null);
        }
        chunksRef.current = [];
        setFileSize(0);
        setElapsed(0);
        releaseRecordingAudioGraph();

        // Get the tab stream via getDisplayMedia
        let tabStream: MediaStream;
        try {
            tabStream = await navigator.mediaDevices.getDisplayMedia({
                video: {
                    width: { ideal: 1920 },
                    height: { ideal: 1080 },
                    frameRate: { ideal: 30, max: 30 },
                },
                audio: true,
                // @ts-ignore — Chrome: prefer current tab
                preferCurrentTab: true,
                // @ts-ignore — Chrome: include self in picker
                selfBrowserSurface: 'include',
            } as any);
        } catch (e) {
            console.error('[LocalRecorder] getDisplayMedia failed:', e);
            return;
        }

        if (!tabStream) return;

        let recordStream: MediaStream;

        /** Leer después de getDisplayMedia: ref actualizado con la mezcla al aire (EQ) en el momento de grabar. */
        const programStreamForMix =
            localRecordingAudioStreamRef?.current ?? localRecordingAudioStream ?? null;

        if (mode === 'audio') {
            recordStream = new MediaStream();
            tabStream.getAudioTracks().forEach((t) => recordStream.addTrack(t));
            streamRef.current = tabStream;

            const programOk =
                (programStreamForMix?.getAudioTracks().filter((t) => t.readyState === 'live').length ?? 0) > 0;
            if (recordStream.getAudioTracks().length === 0 && !programOk) {
                tabStream.getTracks().forEach((t) => t.stop());
                window.alert(
                    '⚠️ Sin audio para grabar\n\n' +
                    'Para grabar el audio completo del live:\n' +
                    '1. En el diálogo de compartir, elige «Esta pestaña» (no Pantalla ni Ventana)\n' +
                    '2. Activa la casilla «Compartir audio de la pestaña» antes de hacer clic en Compartir\n' +
                    '3. Activa el micrófono en el live (botón Mic) antes de grabar'
                );
                return;
            }
        } else if (mode === 'panel' && panelRef?.current) {
            recordStream = tabStream;
            streamRef.current = tabStream;
            
            // ── Region Capture API (Chrome 104+) ──
            // Cropea el MediaStream nativamente sin usar Canvas para evitar Canvas Tainting
            try {
                if ('CropTarget' in window) {
                    const cropTarget = await (window as any).CropTarget.fromElement(panelRef.current);
                    const videoTrack = tabStream.getVideoTracks()[0];
                    if (videoTrack && cropTarget && 'cropTo' in videoTrack) {
                        try {
                            await (videoTrack as any).cropTo(cropTarget);
                            console.log('[LocalRecorder] Stream cropeado al panel exitosamente.');
                        } catch (cropError) {
                            console.error('[LocalRecorder] Error al recortar:', cropError);
                            window.alert('⚠️ IMPORTANTE: Para que "Solo Panel" funcione correctamente, en la ventana de compartir debes elegir "Pestaña de Chrome" y seleccionar ESTA pestaña. Si eliges tu pantalla completa, se grabará toda la pantalla sin recortar.');
                        }
                    }
                }
            } catch (e) {
                console.warn('[LocalRecorder] Region Capture API falló:', e);
            }
        } else {
            // ── Panel Completo: record the full tab ──
            recordStream = tabStream;
            streamRef.current = tabStream;
        }

        try {
            recordStream = await mergeDisplayAndProgramAudio(recordStream, programStreamForMix, recordingAudioCtxRef);
        } catch (e) {
            console.error('[LocalRecorder] Mezcla audio pestaña + programa del live:', e);
            releaseRecordingAudioGraph();
            tabStream.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
            window.alert('No se pudo combinar el audio del live con la captura. Prueba de nuevo o recarga la página.');
            return;
        }

        const hasAudio = recordStream.getAudioTracks().length > 0;

        // Sin audio de pestaña ni mic mezclado: solo vídeo (o el usuario cancela).
        if (mode !== 'audio' && !hasAudio) {
            const continuarSoloVideo = window.confirm(
                '⚠️ No se detectó audio en la grabación\n\n' +
                'Para grabar el audio del live junto con el vídeo:\n' +
                '• En el diálogo de compartir → elige «Esta pestaña» (Chrome/Edge)\n' +
                '• Activa «Compartir audio de la pestaña» antes de clic en Compartir\n' +
                '• Asegúrate de que el micrófono esté activo en el live (botón Mic)\n\n' +
                'ℹ️ Nota: Chrome NO permite capturar el audio del sistema completo (otras apps, altavoces). Solo puede capturar audio de pestañas del navegador.\n\n' +
                '¿Continuar de todas formas con grabación solo de vídeo?',
            );
            if (!continuarSoloVideo) {
                releaseRecordingAudioGraph();
                tabStream.getTracks().forEach((t) => t.stop());
                streamRef.current = null;
                return;
            }
        }
        
        // VP9 priorizado antes causaba GOP muy largo en captura de pantalla → imagen “congelada” tras ~10–15 s en muchos reproductores.
        // VP8 + timeslice corto + requestData periódico suele mantener keyframes y mux más estables en WebM largo.
        const videoMime = hasAudio
            ? MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
                ? 'video/webm;codecs=vp8,opus'
                : MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
                  ? 'video/webm;codecs=vp9,opus'
                  : 'video/webm'
            : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
              ? 'video/webm;codecs=vp8'
              : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
                ? 'video/webm;codecs=vp9'
                : 'video/webm';

        const audioMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
            ? 'audio/webm;codecs=opus'
            : MediaRecorder.isTypeSupported('audio/webm')
                ? 'audio/webm'
                : MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')
                    ? 'audio/ogg;codecs=opus'
                    : null;

        if (mode === 'audio' && !audioMime) {
            window.alert(
                'Tu navegador no soporta grabación solo-audio (WebM/Opus). Prueba con Chrome o Edge actualizado.'
            );
            releaseRecordingAudioGraph();
            streamRef.current?.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
            return;
        }

        const mimeType = mode === 'audio' ? audioMime! : videoMime;

        const recorderOptions: MediaRecorderOptions =
            mode === 'audio'
                ? { mimeType, audioBitsPerSecond: 128_000 }
                : hasAudio
                  ? { mimeType, videoBitsPerSecond: 2_800_000, audioBitsPerSecond: 128_000 }
                  : { mimeType, videoBitsPerSecond: 2_800_000 };

        const recorder = new MediaRecorder(recordStream, recorderOptions);
        lastRecordedMimeRef.current = mimeType;

        if (typeof recorder.pause !== 'function' || typeof recorder.resume !== 'function') {
            releaseRecordingAudioGraph();
            tabStream.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
            window.alert(
                'Tu navegador no permite pausar la grabación (MediaRecorder.pause). Usa Chrome o Edge reciente para pausar y reanudar en el mismo archivo.'
            );
            return;
        }

        recorder.ondataavailable = (e) => {
            if (e.data.size > 0) {
                chunksRef.current.push(e.data);
                setFileSize((prev) => prev + e.data.size);
            }
        };

        recorder.onerror = (ev) => {
            console.error('[LocalRecorder] MediaRecorder error:', ev);
        };

        recorder.addEventListener('pause', () => setRecordingPaused(true));
        recorder.addEventListener('resume', () => setRecordingPaused(false));

        recorder.onstop = () => {
            clearRequestDataInterval();
            const blob = new Blob(chunksRef.current, { type: mimeType });
            const url = URL.createObjectURL(blob);
            setBlobUrl(url);
            setRecording(false);
            setRecordingPaused(false);

            // Stop tracking
            if (cropAnimRef.current) cancelAnimationFrame(cropAnimRef.current);

            // Stop all tracks
            streamRef.current?.getTracks().forEach((t) => t.stop());
            streamRef.current = null;

            releaseRecordingAudioGraph();

            // Clear timer
            if (timerRef.current) {
                clearInterval(timerRef.current);
                timerRef.current = null;
            }
        };

        // Handle stream ending (e.g. user stops sharing)
        tabStream.getVideoTracks().forEach(t => {
            t.onended = () => {
                const mr = mediaRecorderRef.current;
                if (mr && (mr.state === 'recording' || mr.state === 'paused')) {
                    mr.stop();
                }
            };
        });

        // Timeslice corto: más fragmentos con cabeceras/clusters, mejor continuidad que 1000 ms en capturas largas.
        const TIMESLICE_MS = 250;
        recorder.start(TIMESLICE_MS);
        mediaRecorderRef.current = recorder;
        setRecording(true);
        setRecordingPaused(false);

        clearRequestDataInterval();
        requestDataIntervalRef.current = setInterval(() => {
            const mr = mediaRecorderRef.current;
            if (mr && mr.state === 'recording') {
                try {
                    mr.requestData();
                } catch {
                    /* noop */
                }
            }
        }, 2000);

        // Start timer (solo tiempo “en grabación”; se detiene al pausar)
        timerRef.current = setInterval(() => setElapsed((s) => s + 1), 1000);
    }, [
        blobUrl,
        panelRef,
        clearRequestDataInterval,
        localRecordingAudioStream,
        localRecordingAudioStreamRef,
        releaseRecordingAudioGraph,
    ]);

    const stopRecording = useCallback(() => {
        const r = mediaRecorderRef.current;
        if (r && (r.state === 'recording' || r.state === 'paused')) {
            r.stop();
        }
    }, []);

    const togglePauseRecording = useCallback(() => {
        const r = mediaRecorderRef.current;
        if (!r || (r.state !== 'recording' && r.state !== 'paused')) return;

        try {
            if (r.state === 'recording') {
                r.pause();
                clearRequestDataInterval();
                if (timerRef.current) {
                    clearInterval(timerRef.current);
                    timerRef.current = null;
                }
            } else {
                r.resume();
                requestDataIntervalRef.current = setInterval(() => {
                    const mr = mediaRecorderRef.current;
                    if (mr && mr.state === 'recording') {
                        try {
                            mr.requestData();
                        } catch {
                            /* noop */
                        }
                    }
                }, 2000);
                timerRef.current = setInterval(() => setElapsed((s) => s + 1), 1000);
            }
        } catch (e) {
            console.error('[LocalRecorder] pause/resume:', e);
            window.alert('No se pudo pausar o reanudar la grabación en este navegador.');
        }
    }, [clearRequestDataInterval]);

    const downloadRecording = useCallback(() => {
        if (!blobUrl) return;
        const date = new Date().toISOString().slice(0, 10);
        const safeName = (sessionTitle || 'grabacion').replace(/[^a-zA-Z0-9áéíóúñ\s]/g, '').trim().replace(/\s+/g, '_');
        const a = document.createElement('a');
        a.href = blobUrl;
        // Sugerir el Disco D en el nombre si el navegador lo permite
        const ext = lastRecordedMimeRef.current.includes('ogg') ? 'ogg' : 'webm';
        a.download = `[D_DRIVE]_GoPocket_Live_${safeName}_${date}.${ext}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    }, [blobUrl, sessionTitle]);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            if (requestDataIntervalRef.current) {
                clearInterval(requestDataIntervalRef.current);
                requestDataIntervalRef.current = null;
            }
            const r = mediaRecorderRef.current;
            if (r && (r.state === 'recording' || r.state === 'paused')) r.stop();
            if (timerRef.current) clearInterval(timerRef.current);
            if (cropAnimRef.current) cancelAnimationFrame(cropAnimRef.current);
            if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
            recordingAudioCtxRef.current?.close().catch(() => {});
            recordingAudioCtxRef.current = null;
            if (blobUrl) URL.revokeObjectURL(blobUrl);
        };
    }, []);

    const formatTime = (s: number) => {
        const h = Math.floor(s / 3600);
        const m = Math.floor((s % 3600) / 60);
        const sec = s % 60;
        return h > 0
            ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
            : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
    };

    const formatSize = (bytes: number) => {
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
        if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
        return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    };

    const isLightHeader = headerTone === 'light';

    return (
        <div className="flex items-center gap-1.5 relative">
            {recording ? (
                <>
                    {/* Recording indicator */}
                    <div
                        className={`flex items-center gap-1.5 rounded-lg px-2 py-1 font-mono text-[10px] ${
                            recordingPaused ? '' : 'animate-pulse'
                        } ${
                            isLightHeader
                                ? recordingPaused
                                    ? 'border border-amber-300 bg-amber-100 text-amber-900'
                                    : 'border border-red-300 bg-red-100 text-red-800'
                                : recordingPaused
                                  ? 'border border-amber-500/30 bg-amber-600/20 text-amber-200'
                                  : 'border border-red-500/30 bg-red-600/20 text-red-400'
                        }`}
                    >
                        <span
                            className={`h-2 w-2 rounded-full ${
                                recordingPaused
                                    ? isLightHeader
                                        ? 'bg-amber-600'
                                        : 'bg-amber-400'
                                    : isLightHeader
                                      ? 'animate-pulse bg-red-600 ring-2 ring-red-300'
                                      : 'animate-pulse bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.6)]'
                            }`}
                        />
                        {recordingPaused ? 'Pausa' : 'REC'} {formatTime(elapsed)}
                    </div>
                    <span className="text-[9px] text-gray-500 font-mono">{formatSize(fileSize)}</span>
                    <button
                        type="button"
                        onClick={togglePauseRecording}
                        className={`p-1.5 rounded-lg transition-all active:scale-95 ${
                            recordingPaused
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                : isLightHeader
                                  ? 'bg-amber-500 hover:bg-amber-600 text-white'
                                  : 'bg-amber-600/90 hover:bg-amber-600 text-white'
                        }`}
                        title={recordingPaused ? 'Reanudar grabación (mismo archivo)' : 'Pausar grabación'}
                    >
                        {recordingPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                    </button>
                    {/* Stop button */}
                    <button
                        type="button"
                        onClick={stopRecording}
                        className="p-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white transition-all active:scale-95"
                        title="Detener y finalizar archivo"
                    >
                        <Square className="w-3 h-3" />
                    </button>
                </>
            ) : blobUrl ? (
                <>
                    {/* Download ready */}
                    <div
                        className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] ${
                            isLightHeader
                                ? 'border border-green-300 bg-green-100 text-green-900'
                                : 'border border-green-500/30 bg-green-600/20 text-green-400'
                        }`}
                    >
                        ✅ {formatSize(fileSize)}
                    </div>
                    <button
                        onClick={downloadRecording}
                        className="flex items-center gap-1 bg-green-600 hover:bg-green-700 text-white text-[10px] font-bold px-2 py-1 rounded-lg transition-all active:scale-95"
                        title="Descargar grabación"
                    >
                        <Download className="w-3 h-3" /> Descargar
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowPicker(true)}
                        className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold transition-all ${
                            isLightHeader
                                ? 'border border-gray-300 bg-white hover:bg-red-50 text-gray-800 hover:text-red-700'
                                : 'border border-white/15 bg-white/10 hover:bg-red-600/25 text-white hover:text-red-200'
                        }`}
                        title="Terminar esta y grabar otro archivo nuevo"
                    >
                        <Circle className="h-3 w-3 shrink-0 text-red-400" />
                        Otra grabación
                    </button>
                </>
            ) : (
                /* Start recording button */
                <button
                    onClick={() => setShowPicker(true)}
                    className={
                        isLightHeader
                            ? 'flex items-center gap-1 bg-gray-100 hover:bg-red-50 border border-gray-300 hover:border-red-300 text-gray-800 hover:text-red-600 text-[10px] font-bold px-2 py-1 rounded-lg transition-all active:scale-95'
                            : 'flex items-center gap-1 bg-white/10 hover:bg-red-600/20 border border-white/10 hover:border-red-500/30 text-white hover:text-red-400 text-[10px] font-bold px-2 py-1 rounded-lg transition-all active:scale-95'
                    }
                    title="Grabar sesión localmente"
                >
                    <Circle className="w-3 h-3 text-red-400 fill-red-400" /> Grabar
                </button>
            )}

            {/* ── Recording Mode Picker ─────────────────────────────────── */}
            {showPicker && (
                <>
                    {/* Backdrop */}
                    <div className="fixed inset-0 z-[200] bg-black/40 backdrop-blur-sm animate-in fade-in" onClick={() => setShowPicker(false)} />
                    
                    {/* Modal */}
                    <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[201] bg-[#1e1f22] border border-white/15 rounded-2xl shadow-2xl shadow-black/80 p-2 w-[280px] max-w-[90vw] animate-in zoom-in-95 fade-in duration-200">
                        <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider px-3 pt-2 pb-1.5">
                            ¿Qué deseas grabar?
                        </p>

                        {/* 1 — Toda la interfaz (equivalente a tu “imagen 1”: dashboard completo en la pestaña) */}
                        <button
                            onClick={() => startRecording('full')}
                            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-white/5 transition-all group"
                        >
                            <div className="w-9 h-9 rounded-xl bg-purple-600/20 flex items-center justify-center group-hover:bg-purple-600/30 transition-colors">
                                <Monitor className="w-4 h-4 text-purple-400" />
                            </div>
                            <div>
                                <p className="text-white text-xs font-bold">Panel completo</p>
                                <p className="text-gray-500 text-[10px]">
                                    Toda la pestaña (cabecera, barra de acciones, panel lateral, reproductor). En el diálogo de Chrome elige <span className="text-yellow-400 font-bold">«Esta pestaña» + activa «Compartir audio»</span> para grabar el micrófono y el sonido completo.
                                </p>
                            </div>
                        </button>

                        {/* 2 — Solo el recuadro de vídeo principal (equivalente a tu “imagen 2”: YouTube + cámara PiP) */}
                        <button
                            onClick={() => startRecording('panel')}
                            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-white/5 transition-all group"
                        >
                            <div className="w-9 h-9 rounded-xl bg-blue-600/20 flex items-center justify-center group-hover:bg-blue-600/30 transition-colors">
                                <Layout className="w-4 h-4 text-blue-400" />
                            </div>
                            <div>
                                <p className="text-white text-xs font-bold">Solo panel de vídeo</p>
                                <p className="text-gray-500 text-[10px]">
                                    Área central de vídeo sin el resto del layout. En el diálogo de Chrome elige <span className="text-yellow-400 font-bold">«Esta pestaña» + «Compartir audio»</span> para que el micrófono y el audio queden grabados.
                                </p>
                            </div>
                        </button>

                        {/* 3 — Sin vídeo; archivo de audio del navegador (no MP3) */}
                        <button
                            onClick={() => startRecording('audio')}
                            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-white/5 transition-all group"
                        >
                            <div className="w-9 h-9 rounded-xl bg-emerald-600/20 flex items-center justify-center group-hover:bg-emerald-600/30 transition-colors">
                                <Mic className="w-4 h-4 text-emerald-400" />
                            </div>
                            <div>
                                <p className="text-white text-xs font-bold">Solo audio</p>
                                <p className="text-gray-500 text-[10px]">
                                    Solo sonido: mezcla del live (mic/estudio) + audio de la pestaña si lo compartes. En el diálogo elige <span className="text-yellow-400 font-bold">«Esta pestaña» + activa «Compartir audio»</span>. Descarga .webm u .ogg (Opus). ⚠️ Chrome no puede grabar el audio del escritorio completo (otras apps).
                                </p>
                            </div>
                        </button>
                    </div>
                </>
            )}
        </div>
    );
}
