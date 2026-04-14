'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { Circle, Square, Download, Monitor, Layout, Mic } from 'lucide-react';

// ════════════════════════════════════════════════════════════════════════════════
// LocalRecorder — Records the live session to the host's computer.
// Modes:
//   • Solo Panel – solo el área del panel de video
//   • Panel Completo – toda la pestaña
//   • Solo Audio – solo pistas de audio de la pestaña (podcast / radio; mismo flujo en todos los lives)
// ZERO server cost — everything stays on disk.
// ════════════════════════════════════════════════════════════════════════════════

type RecordMode = 'panel' | 'full' | 'audio';

interface LocalRecorderProps {
    sessionTitle?: string;
    hostName?: string;
    panelRef?: React.RefObject<HTMLDivElement | null>;
    /** Botón principal en cabecera clara (live venta / rifa). */
    headerTone?: 'dark' | 'light';
}

export function LocalRecorder({ sessionTitle, panelRef, headerTone = 'dark' }: LocalRecorderProps) {
    const [recording, setRecording] = useState(false);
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
    /** Para el nombre de archivo al descargar (audio vs video) */
    const lastRecordedMimeRef = useRef<string>('video/webm');

    const startRecording = useCallback(async (mode: RecordMode) => {
        setShowPicker(false);

        // Clean up any previous recording
        if (blobUrl) { URL.revokeObjectURL(blobUrl); setBlobUrl(null); }
        chunksRef.current = [];
        setFileSize(0);
        setElapsed(0);

        // Get the tab stream via getDisplayMedia
        let tabStream: MediaStream;
        try {
            tabStream = await navigator.mediaDevices.getDisplayMedia({
                video: {
                    width: { ideal: 1920 },
                    height: { ideal: 1080 },
                    frameRate: { ideal: 30 },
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

        if (mode === 'audio') {
            recordStream = new MediaStream();
            tabStream.getAudioTracks().forEach((t) => recordStream.addTrack(t));
            streamRef.current = tabStream;

            if (recordStream.getAudioTracks().length === 0) {
                tabStream.getTracks().forEach((t) => t.stop());
                window.alert(
                    'No se capturó audio de la pestaña. Al compartir, elige la pestaña donde está el live y activa «Compartir audio de la pestaña» (o equivalente) en el cuadro del navegador.'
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

        const hasAudio = recordStream.getAudioTracks().length > 0;

        // Sin pistas de audio el navegador no compartió el audio de la pestaña (caso habitual si no marcas la casilla).
        if (mode !== 'audio' && !hasAudio) {
            const continuarSoloVideo = window.confirm(
                'No se detectó audio de la pestaña: la grabación será solo vídeo.\n\n' +
                    'Para grabar vídeo y audio: en el cuadro de «Compartir», elige esta pestaña y activa «Compartir audio de la pestaña» (Chrome/Edge) o la opción equivalente.\n\n' +
                    '¿Seguir con grabación solo de vídeo?',
            );
            if (!continuarSoloVideo) {
                tabStream.getTracks().forEach((t) => t.stop());
                streamRef.current = null;
                return;
            }
        }
        
        const videoMime = hasAudio
            ? (MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
                ? 'video/webm;codecs=vp9,opus'
                : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
                    ? 'video/webm;codecs=vp8,opus'
                    : 'video/webm')
            : (MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
                ? 'video/webm;codecs=vp9'
                : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
                    ? 'video/webm;codecs=vp8'
                    : 'video/webm');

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
            streamRef.current?.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
            return;
        }

        const mimeType = mode === 'audio' ? audioMime! : videoMime;

        const recorderOptions: MediaRecorderOptions =
            mode === 'audio'
                ? { mimeType, audioBitsPerSecond: 128_000 }
                : hasAudio
                  ? { mimeType, videoBitsPerSecond: 5_000_000, audioBitsPerSecond: 128_000 }
                  : { mimeType, videoBitsPerSecond: 5_000_000 };

        const recorder = new MediaRecorder(recordStream, recorderOptions);
        lastRecordedMimeRef.current = mimeType;

        recorder.ondataavailable = (e) => {
            if (e.data.size > 0) {
                chunksRef.current.push(e.data);
                setFileSize(prev => prev + e.data.size);
            }
        };

        recorder.onstop = () => {
            const blob = new Blob(chunksRef.current, { type: mimeType });
            const url = URL.createObjectURL(blob);
            setBlobUrl(url);
            setRecording(false);

            // Stop tracking
            if (cropAnimRef.current) cancelAnimationFrame(cropAnimRef.current);

            // Stop all tracks
            streamRef.current?.getTracks().forEach(t => t.stop());
            streamRef.current = null;

            // Clear timer
            if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
        };

        // Handle stream ending (e.g. user stops sharing)
        tabStream.getVideoTracks().forEach(t => {
            t.onended = () => {
                if (mediaRecorderRef.current?.state === 'recording') {
                    mediaRecorderRef.current.stop();
                }
            };
        });

        recorder.start(1000);
        mediaRecorderRef.current = recorder;
        setRecording(true);

        // Start timer
        timerRef.current = setInterval(() => setElapsed(s => s + 1), 1000);
    }, [blobUrl, panelRef]);

    const stopRecording = useCallback(() => {
        if (mediaRecorderRef.current?.state === 'recording') {
            mediaRecorderRef.current.stop();
        }
    }, []);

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
            if (mediaRecorderRef.current?.state === 'recording') mediaRecorderRef.current.stop();
            if (timerRef.current) clearInterval(timerRef.current);
            if (cropAnimRef.current) cancelAnimationFrame(cropAnimRef.current);
            if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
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
                        className={`flex items-center gap-1.5 rounded-lg px-2 py-1 font-mono text-[10px] animate-pulse ${
                            isLightHeader
                                ? 'border border-red-300 bg-red-100 text-red-800'
                                : 'border border-red-500/30 bg-red-600/20 text-red-400'
                        }`}
                    >
                        <span
                            className={`h-2 w-2 animate-pulse rounded-full ${
                                isLightHeader ? 'bg-red-600 ring-2 ring-red-300' : 'bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.6)]'
                            }`}
                        />
                        {formatTime(elapsed)}
                    </div>
                    <span className="text-[9px] text-gray-500 font-mono">{formatSize(fileSize)}</span>
                    {/* Stop button */}
                    <button
                        onClick={stopRecording}
                        className="p-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white transition-all active:scale-95"
                        title="Detener grabación"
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
                        onClick={() => setShowPicker(true)}
                        className={`p-1 rounded-md transition-all ${isLightHeader ? 'bg-gray-200 hover:bg-gray-300 text-gray-800' : 'bg-white/10 hover:bg-white/20 text-white'}`}
                        title="Nueva grabación"
                    >
                        <Circle className="w-3 h-3 text-red-400" />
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

                        <button
                            onClick={() => startRecording('panel')}
                            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-white/5 transition-all group"
                        >
                            <div className="w-9 h-9 rounded-xl bg-blue-600/20 flex items-center justify-center group-hover:bg-blue-600/30 transition-colors">
                                <Layout className="w-4 h-4 text-blue-400" />
                            </div>
                            <div>
                                <p className="text-white text-xs font-bold">Solo Panel</p>
                                <p className="text-gray-500 text-[10px]">
                                    Vídeo del panel + audio de la pestaña si activas «Compartir audio de la pestaña»
                                </p>
                            </div>
                        </button>

                        <button
                            onClick={() => startRecording('full')}
                            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-white/5 transition-all group"
                        >
                            <div className="w-9 h-9 rounded-xl bg-purple-600/20 flex items-center justify-center group-hover:bg-purple-600/30 transition-colors">
                                <Monitor className="w-4 h-4 text-purple-400" />
                            </div>
                            <div>
                                <p className="text-white text-xs font-bold">Panel Completo</p>
                                <p className="text-gray-500 text-[10px]">
                                    Toda la pestaña + audio si marcas «Compartir audio de la pestaña» al compartir
                                </p>
                            </div>
                        </button>

                        <button
                            onClick={() => startRecording('audio')}
                            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-white/5 transition-all group"
                        >
                            <div className="w-9 h-9 rounded-xl bg-emerald-600/20 flex items-center justify-center group-hover:bg-emerald-600/30 transition-colors">
                                <Mic className="w-4 h-4 text-emerald-400" />
                            </div>
                            <div>
                                <p className="text-white text-xs font-bold">Solo audio</p>
                                <p className="text-gray-500 text-[10px]">Solo el audio que suena en esa pestaña (sesión)</p>
                            </div>
                        </button>
                    </div>
                </>
            )}
        </div>
    );
}
