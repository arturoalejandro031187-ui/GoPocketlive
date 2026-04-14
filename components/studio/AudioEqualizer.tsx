'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { Mic, Volume2, VolumeX, Music, Sliders, RefreshCw, Radio, MonitorSpeaker, Square } from 'lucide-react';

// ═══════════════════════════════════════════════════════════════════════════════
// Audio Equalizer — 3-Band EQ with Web Audio API
// Uses BiquadFilterNode for Bass, Mid, Treble + AnalyserNode for VU Meter
// ═══════════════════════════════════════════════════════════════════════════════

interface EQPreset {
    name: string;
    bass: number;
    mid: number;
    treble: number;
}

const PRESETS: EQPreset[] = [
    { name: 'Normal', bass: 0, mid: 0, treble: 0 },
    { name: 'Radio AM', bass: 6, mid: -5, treble: -8 },   // Voces cálidas, menos agudos
    { name: 'Radio FM', bass: 4, mid: 5, treble: 6 },     // Claridad y presencia
    { name: 'Voz Clara', bass: -4, mid: 8, treble: 6 },
    { name: 'Música', bass: 8, mid: 2, treble: 6 },
    { name: 'Exterior', bass: -8, mid: 10, treble: -3 },
    { name: 'Podcast', bass: 5, mid: 7, treble: 9 },      // Claridad vocal marcada
    { name: 'Bass Boost', bass: 12, mid: 0, treble: -3 },
];

export interface AudioEQState {
    bass: number;
    mid: number;
    treble: number;
}

interface AudioEqualizerProps {
    stream: MediaStream | null;
    /** null al desmontar / destruir el grafo — obligatorio para restaurar el mic crudo en LiveKit */
    onProcessedStream?: (stream: MediaStream | null) => void;
    compact?: boolean; // mobile mode
    /** Mezcladora: volumen de voz 0–100 (controlado desde fuera). Si no se pasa, se usa estado interno. */
    voiceVolume?: number;
    /** Mezcladora: silencia la voz hacia el live sin perder el nivel del fader */
    voiceMuted?: boolean;
    onVoiceVolumeChange?: (v: number) => void;
    /** Ocultar el slider duplicado de volumen cuando la mezcladora lo muestra */
    hideVoiceOutputSlider?: boolean;
}

export function AudioEqualizer({
    stream,
    onProcessedStream,
    compact = false,
    voiceVolume: voiceVolumeProp,
    voiceMuted = false,
    onVoiceVolumeChange,
    hideVoiceOutputSlider = false,
}: AudioEqualizerProps) {
    const [bass, setBass] = useState(0);
    const [mid, setMid] = useState(0);
    const [treble, setTreble] = useState(0);
    /** Volumen de salida al stream: 0% = silencio, 100% = nivel normal. Por defecto 100% para que el live transmita sonido. */
    const [outputVolume, setOutputVolume] = useState(100);
    const [audioLevel, setAudioLevel] = useState(0);
    const [activePreset, setActivePreset] = useState('Normal');
    const [isExpanded, setIsExpanded] = useState(!compact);
    const [retryKey, setRetryKey] = useState(0);

    const audioCtxRef = useRef<AudioContext | null>(null);
    const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
    const desktopStreamRef = useRef<MediaStream | null>(null);
    const desktopSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
    const desktopPcCompressorRef = useRef<DynamicsCompressorNode | null>(null);
    const desktopPcAnalyserRef = useRef<AnalyserNode | null>(null);
    const preGainRef = useRef<GainNode | null>(null);
    const lowCutFilterRef = useRef<BiquadFilterNode | null>(null);
    const bassFilterRef = useRef<BiquadFilterNode | null>(null);
    const midFilterRef = useRef<BiquadFilterNode | null>(null);
    const trebleFilterRef = useRef<BiquadFilterNode | null>(null);
    const micGainRef = useRef<GainNode | null>(null);
    const desktopGainRef = useRef<GainNode | null>(null);
    const outputGainRef = useRef<GainNode | null>(null);
    const compressorRef = useRef<DynamicsCompressorNode | null>(null);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const destRef = useRef<MediaStreamAudioDestinationNode | null>(null);
    const lastStreamIdRef = useRef<string | null>(null);
    const mixNotifyGenRef = useRef(0);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const animFrameRef = useRef<number>(0);
    const onProcessedStreamRef = useRef(onProcessedStream);
    onProcessedStreamRef.current = onProcessedStream;

    const [desktopLevel, setDesktopLevel] = useState(0);
    const [isDesktopCaptured, setIsDesktopCaptured] = useState(false);
    const [desktopVolume, setDesktopVolume] = useState(80);
    /** Fader canal micrófono (pre-mecla) — el master al aire suele ser voiceVolumeProp */
    const [micChannelVolume, setMicChannelVolume] = useState(100);
    const [desktopMuted, setDesktopMuted] = useState(false);

    const pushProcessedStream = useCallback((inputStream: MediaStream, dest: MediaStreamAudioDestinationNode) => {
        const videoTracks = inputStream.getVideoTracks();
        const processedStream = new MediaStream([...dest.stream.getAudioTracks(), ...videoTracks]);
        mixNotifyGenRef.current += 1;
        lastStreamIdRef.current = inputStream.id;
        onProcessedStreamRef.current?.(processedStream);
    }, []);

    const disconnectDesktopPcChain = useCallback(() => {
        try {
            if (desktopSourceRef.current) {
                desktopSourceRef.current.disconnect();
                desktopSourceRef.current = null;
            }
            if (desktopPcCompressorRef.current) {
                desktopPcCompressorRef.current.disconnect();
                desktopPcCompressorRef.current = null;
            }
            if (desktopPcAnalyserRef.current) {
                desktopPcAnalyserRef.current.disconnect();
                desktopPcAnalyserRef.current = null;
            }
            if (desktopStreamRef.current) {
                desktopStreamRef.current.getTracks().forEach((t) => t.stop());
                desktopStreamRef.current = null;
            }
        } catch {
            /* noop */
        }
    }, []);

    const stopDesktopCapture = useCallback(() => {
        disconnectDesktopPcChain();
        setIsDesktopCaptured(false);
        setDesktopLevel(0);
        const dest = destRef.current;
        const s = stream;
        if (dest && s) {
            pushProcessedStream(s, dest);
        }
    }, [stream, pushProcessedStream, disconnectDesktopPcChain]);

    // Initialize audio pipeline (NO depende de isDesktopCaptured: evita que el cleanup corte la captura de PC)
    useEffect(() => {
        if (!stream || stream.getAudioTracks().length === 0) {
            onProcessedStreamRef.current?.(null);
            return;
        }

        // Al reconstruir el grafo del mic, cortar captura de escritorio anterior
        disconnectDesktopPcChain();
        setIsDesktopCaptured(false);

        let ctx = audioCtxRef.current;
        if (!ctx) {
            ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
            audioCtxRef.current = ctx;
        }

        if (ctx.state === 'suspended') {
            ctx.resume().catch((e) => console.warn('[AudioEqualizer] AudioContext resume failed:', e));
        }

        const source = ctx.createMediaStreamSource(stream);
        sourceRef.current = source;

        const bassFilter = ctx.createBiquadFilter();
        bassFilter.type = 'lowshelf';
        bassFilter.frequency.value = 250;
        bassFilter.gain.value = bass;
        bassFilterRef.current = bassFilter;

        const midFilter = ctx.createBiquadFilter();
        midFilter.type = 'peaking';
        midFilter.frequency.value = 1500;
        midFilter.Q.value = 1;
        midFilter.gain.value = mid;
        midFilterRef.current = midFilter;

        const trebleFilter = ctx.createBiquadFilter();
        trebleFilter.type = 'highshelf';
        trebleFilter.frequency.value = 4000;
        trebleFilter.gain.value = treble;
        trebleFilterRef.current = trebleFilter;

        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -20;
        compressor.knee.value = 12;
        compressor.ratio.value = 3;
        compressor.attack.value = 0.01;
        compressor.release.value = 0.25;
        compressorRef.current = compressor;

        const outputGain = ctx.createGain();
        const initialVol = voiceVolumeProp !== undefined ? voiceVolumeProp : outputVolume;
        outputGain.gain.value = voiceMuted ? 0 : initialVol / 100;
        outputGainRef.current = outputGain;

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.8;
        analyserRef.current = analyser;

        const dest = ctx.createMediaStreamDestination();
        destRef.current = dest;

        const preGain = ctx.createGain();
        preGain.gain.value = 1.0;
        preGainRef.current = preGain;

        const lowCutFilter = ctx.createBiquadFilter();
        lowCutFilter.type = 'highpass';
        lowCutFilter.frequency.value = 80;
        lowCutFilterRef.current = lowCutFilter;

        const micGain = ctx.createGain();
        micGain.gain.value = micChannelVolume / 100;
        micGainRef.current = micGain;

        const desktopGain = ctx.createGain();
        desktopGain.gain.value = desktopMuted ? 0 : desktopVolume / 100;
        desktopGainRef.current = desktopGain;

        source.connect(preGain);
        preGain.connect(lowCutFilter);
        lowCutFilter.connect(bassFilter);
        bassFilter.connect(midFilter);
        midFilter.connect(trebleFilter);
        trebleFilter.connect(micGain);

        // Mezcla radio: mic + música/PC suman en el compresor (siempre ambos nodos al compressor)
        micGain.connect(compressor);
        desktopGain.connect(compressor);

        compressor.connect(outputGain);
        outputGain.connect(analyser);
        analyser.connect(dest);

        if (onProcessedStreamRef.current) {
            pushProcessedStream(stream, dest);
        }

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        let deskBuf: Uint8Array | null = null;
        const updateVisuals = () => {
            analyser.getByteFrequencyData(dataArray);
            const avg = dataArray.reduce((sum, v) => sum + v, 0) / dataArray.length;
            setAudioLevel(Math.min(100, (avg / 128) * 100));

            const dDesk = desktopPcAnalyserRef.current;
            if (dDesk) {
                if (!deskBuf || deskBuf.length !== dDesk.frequencyBinCount) {
                    deskBuf = new Uint8Array(dDesk.frequencyBinCount);
                }
                dDesk.getByteFrequencyData(deskBuf);
                const dAvg = deskBuf.reduce((s, v) => s + v, 0) / deskBuf.length;
                setDesktopLevel(Math.min(100, (dAvg / 255) * 115));
            }

            if (canvasRef.current) {
                const canvas = canvasRef.current;
                const c2d = canvas.getContext('2d');
                if (c2d) {
                    const width = canvas.width;
                    const height = canvas.height;
                    c2d.clearRect(0, 0, width, height);
                    const barWidth = (width / dataArray.length) * 2.5;
                    let x = 0;
                    for (let i = 0; i < dataArray.length; i++) {
                        const barHeight = (dataArray[i] / 255) * height;
                        const gradient = c2d.createLinearGradient(0, height, 0, height - barHeight);
                        gradient.addColorStop(0, '#8b5cf6');
                        gradient.addColorStop(0.5, '#ec4899');
                        gradient.addColorStop(1, '#06b6d4');
                        c2d.fillStyle = gradient;
                        c2d.fillRect(x, height - barHeight, barWidth - 1, barHeight);
                        x += barWidth;
                    }
                }
            }
            animFrameRef.current = requestAnimationFrame(updateVisuals);
        };
        updateVisuals();

        return () => {
            cancelAnimationFrame(animFrameRef.current);
            try {
                source.disconnect();
                preGain.disconnect();
                lowCutFilter.disconnect();
                bassFilter.disconnect();
                midFilter.disconnect();
                trebleFilter.disconnect();
                micGain.disconnect();
                desktopGain.disconnect();
                compressor.disconnect();
                outputGain.disconnect();
                analyser.disconnect();
                dest.disconnect();
            } catch {
                /* noop */
            }
            disconnectDesktopPcChain();
            sourceRef.current = null;
            destRef.current = null;
            onProcessedStreamRef.current?.(null);
        };
        // Solo stream/retryKey: si añadimos EQ/volúmenes aquí, el cleanup cortaría la captura de PC en cada movimiento de fader
        // eslint-disable-next-line react-hooks/exhaustive-deps -- gains y EQ se actualizan en efectos dedicados
    }, [stream, retryKey]);

    useEffect(() => {
        if (micGainRef.current) micGainRef.current.gain.value = micChannelVolume / 100;
    }, [micChannelVolume]);

    useEffect(() => {
        if (!desktopGainRef.current) return;
        desktopGainRef.current.gain.value = desktopMuted ? 0 : desktopVolume / 100;
    }, [desktopVolume, desktopMuted]);

    // Captura audio del sistema (Pestañas de video, Música, etc.) — Navegador: marcar "Compartir audio"
    const captureDesktopAudio = async () => {
        resumeContextOnInteraction();
        const ctx = audioCtxRef.current;
        const dg = desktopGainRef.current;
        if (!ctx || !dg) {
            window.alert('Espera unos segundos a que cargue el micrófono y vuelve a intentar.');
            return;
        }
        try {
            const dStream = await navigator.mediaDevices.getDisplayMedia({
                video: {
                    frameRate: { max: 15 },
                    width: { max: 1280 },
                    height: { max: 720 },
                },
                audio: {
                    echoCancellation: false,
                    noiseSuppression: false,
                    autoGainControl: false,
                } as MediaTrackConstraints,
            });

            const audioTrack = dStream.getAudioTracks()[0];
            if (!audioTrack) {
                dStream.getTracks().forEach((t) => t.stop());
                window.alert(
                    'No hay audio en la captura. En tu navegador: elige una pestaña con Video/Música y marca «Compartir audio de la pestaña», o «Toda la pantalla» con «Compartir audio del sistema».'
                );
                return;
            }

            disconnectDesktopPcChain();

            desktopStreamRef.current = dStream;
            const dSource = ctx.createMediaStreamSource(dStream);
            const comp = ctx.createDynamicsCompressor();
            comp.threshold.value = -26;
            comp.knee.value = 22;
            comp.ratio.value = 6;
            comp.attack.value = 0.003;
            comp.release.value = 0.14;
            const dAn = ctx.createAnalyser();
            dAn.fftSize = 256;
            dAn.smoothingTimeConstant = 0.72;
            desktopSourceRef.current = dSource;
            desktopPcCompressorRef.current = comp;
            desktopPcAnalyserRef.current = dAn;
            dSource.connect(comp);
            comp.connect(dAn);
            dAn.connect(dg);
            dg.gain.value = desktopMuted ? 0 : desktopVolume / 100;

            setIsDesktopCaptured(true);

            audioTrack.onended = () => {
                stopDesktopCapture();
            };

            const dest = destRef.current;
            if (dest && stream) {
                pushProcessedStream(stream, dest);
            }
        } catch (e) {
            console.error('[AudioEqualizer] Error capturando audio PC:', e);
        }
    };

    // Volumen de salida: mezcladora (props) o slider interno
    useEffect(() => {
        if (!outputGainRef.current) return;
        const vol = voiceVolumeProp !== undefined ? voiceVolumeProp : outputVolume;
        outputGainRef.current.gain.value = voiceMuted ? 0 : vol / 100;
    }, [outputVolume, voiceVolumeProp, voiceMuted]);

    // Update filter gains when sliders change
    useEffect(() => {
        if (bassFilterRef.current) bassFilterRef.current.gain.value = bass;
    }, [bass]);
    useEffect(() => {
        if (midFilterRef.current) midFilterRef.current.gain.value = mid;
    }, [mid]);
    useEffect(() => {
        if (trebleFilterRef.current) trebleFilterRef.current.gain.value = treble;
    }, [treble]);

    const resumeContextOnInteraction = useCallback(() => {
        if (audioCtxRef.current?.state === 'suspended') {
            audioCtxRef.current.resume().then(() => {
                console.log('[AudioEqualizer] AudioContext resumed on user interaction');
            }).catch(() => {});
        }
    }, []);

    const applyPreset = useCallback((preset: EQPreset) => {
        resumeContextOnInteraction();
        setBass(preset.bass);
        setMid(preset.mid);
        setTreble(preset.treble);
        setActivePreset(preset.name);
        // Aplicar de inmediato para efecto instantáneo (sin esperar al siguiente render)
        if (bassFilterRef.current) bassFilterRef.current.gain.value = preset.bass;
        if (midFilterRef.current) midFilterRef.current.gain.value = preset.mid;
        if (trebleFilterRef.current) trebleFilterRef.current.gain.value = preset.treble;
    }, [resumeContextOnInteraction]);

    const EQSlider = ({ label, value, onChange, color, icon }: {
        label: string; value: number; onChange: (v: number) => void; color: string; icon: React.ReactNode;
    }) => (
        <div className={`${compact ? 'flex items-center gap-2' : 'space-y-1'}`}>
            <div className="flex items-center gap-1.5 min-w-[60px]">
                {icon}
                <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">{label}</span>
            </div>
            <div className="flex items-center gap-2 flex-1">
                <input
                    type="range"
                    min={-18}
                    max={18}
                    step={1}
                    value={value}
                    aria-label={`Ecualizador ${label}: ${value > 0 ? '+' : ''}${value} decibelios`}
                    onChange={e => { onChange(Number(e.target.value)); setActivePreset(''); }}
                    className="flex-1 h-1 rounded-full appearance-none cursor-pointer"
                    style={{
                        background: `linear-gradient(to right, ${color}40 0%, ${color} ${((value + 18) / 36) * 100}%, #374151 ${((value + 18) / 36) * 100}%, #374151 100%)`,
                    }}
                />
                <span className={`text-xs font-mono w-8 text-right ${value > 0 ? 'text-emerald-400' : value < 0 ? 'text-red-400' : 'text-gray-500'}`}>
                    {value > 0 ? '+' : ''}{value}
                </span>
            </div>
        </div>
    );

    // Compact mobile mode — just a thin bar
    if (compact && !isExpanded) {
        return (
            <button
                type="button"
                onClick={() => setIsExpanded(true)}
                className="w-full flex items-center justify-between bg-white/5 border border-white/10 rounded-xl px-3 py-2"
                aria-expanded={false}
                aria-label="Abrir estación de radio: ecualizador y mezcla micrófono y PC"
            >
                <div className="flex items-center gap-2">
                    <Sliders className="w-3.5 h-3.5 text-purple-400" />
                    <span className="text-white text-xs font-bold">EQ Audio</span>
                    <span className="text-gray-500 text-[10px]">{activePreset || 'Custom'}</span>
                </div>
                {/* Mini VU */}
                <div className="w-16 h-2 bg-gray-800 rounded-full overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-100"
                        style={{
                            width: `${audioLevel}%`,
                            background: audioLevel > 80 ? '#ef4444' : audioLevel > 50 ? '#eab308' : '#22c55e',
                        }} />
                </div>
            </button>
        );
    }

    return (
        <div className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-xl p-3 space-y-3">
            <div className="flex items-center justify-between">
                <h4 className="text-white text-xs font-bold flex items-center gap-2">
                    <Radio className="w-3.5 h-3.5 text-purple-400" />
                    <span>Estación de radio</span>
                    <span className="text-[9px] font-normal text-gray-500 normal-case">EQ + mezcla mic + PC</span>
                </h4>
                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    <button
                        type="button"
                        onClick={() => {
                            resumeContextOnInteraction();
                            setRetryKey(k => k + 1);
                        }}
                        className="p-1.5 rounded-lg bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white transition-all"
                        title="Reiniciar audio (si no se escucha)"
                        aria-label="Reiniciar cadena de audio"
                    >
                        <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => applyPreset(PRESETS[0])}
                        className="text-[10px] font-bold px-2 py-1 rounded-lg bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white"
                        title="Volver a EQ neutro (Normal)"
                    >
                        Reset EQ
                    </button>
                    {compact && (
                        <button type="button" onClick={() => setIsExpanded(false)} className="text-gray-500 text-xs hover:text-white">Minimizar</button>
                    )}
                </div>
            </div>

            {/* Volumen de salida al stream (oculto si la mezcladora controla la voz) */}
            {!hideVoiceOutputSlider && (
                <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Volumen de salida</span>
                        <span className={`text-xs font-mono w-10 text-right ${(voiceVolumeProp !== undefined ? voiceVolumeProp : outputVolume) === 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                            {(voiceVolumeProp !== undefined ? voiceVolumeProp : outputVolume)}%
                        </span>
                    </div>
                    <div className="flex items-center gap-2">
                        <Volume2 className="w-3 h-3 text-gray-500 shrink-0" />
                        <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={voiceVolumeProp !== undefined ? voiceVolumeProp : outputVolume}
                            aria-label="Volumen de salida al stream"
                            onChange={(e) => {
                                resumeContextOnInteraction();
                                const v = Number(e.target.value);
                                if (onVoiceVolumeChange) onVoiceVolumeChange(v);
                                else setOutputVolume(v);
                            }}
                            className="flex-1 h-2 rounded-full appearance-none cursor-pointer accent-emerald-500 bg-gray-800"
                        />
                    </div>
                    {(voiceVolumeProp !== undefined ? voiceVolumeProp : outputVolume) === 0 && (
                        <p className="text-[10px] text-red-400">En 0% el live no transmite sonido. Sube el volumen.</p>
                    )}
                </div>
            )}

            {/* Visual Equalizer / Spectrum */}
            <div>
                <p className="text-[9px] text-gray-500 font-bold uppercase tracking-wider mb-1">Espectro (post-EQ)</p>
                <div className="bg-black/40 rounded-xl overflow-hidden border border-white/5 h-16 relative" role="img" aria-label="Visualizador de espectro de frecuencias">
                <canvas ref={canvasRef} className="w-full h-full" width={300} height={64} />
                {!stream && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/60">
                        <span className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">Esperando Audio...</span>
                    </div>
                )}
                </div>
            </div>

            {/* VU Meter (nivel de entrada del micrófono) */}
            <div className="space-y-1">
                <p className="text-[9px] text-gray-500 font-bold uppercase tracking-wider">Nivel de entrada (mic)</p>
                <div className="flex items-center gap-2">
                    <Volume2 className="w-3 h-3 text-gray-500" aria-hidden />
                    <div className="flex-1 h-3 bg-gray-800 rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all duration-100"
                            style={{
                                width: `${audioLevel}%`,
                                background: audioLevel > 80
                                    ? 'linear-gradient(90deg, #22c55e 0%, #eab308 60%, #ef4444 100%)'
                                    : audioLevel > 50
                                        ? 'linear-gradient(90deg, #22c55e 0%, #eab308 100%)'
                                        : '#22c55e',
                            }} />
                    </div>
                    <span className="text-[10px] text-gray-500 w-8 text-right" title="Nivel de entrada del micrófono">{Math.round(audioLevel)}%</span>
                </div>
            </div>

            {/* EQ Sliders */}
            <div className={compact ? 'space-y-2' : 'space-y-3'}>
                <EQSlider label="Bajos" value={bass} onChange={(v) => { resumeContextOnInteraction(); setBass(v); }} color="#8b5cf6"
                    icon={<div className="w-2.5 h-2.5 rounded bg-purple-500" />} />
                <EQSlider label="Medios" value={mid} onChange={(v) => { resumeContextOnInteraction(); setMid(v); }} color="#06b6d4"
                    icon={<div className="w-2.5 h-2.5 rounded bg-cyan-500" />} />
                <EQSlider label="Agudos" value={treble} onChange={(v) => { resumeContextOnInteraction(); setTreble(v); }} color="#f59e0b"
                    icon={<div className="w-2.5 h-2.5 rounded bg-amber-500" />} />
            </div>

            {/* Consola de Radio: Sliders Horizontales de Alta Visibilidad */}
            <div className="space-y-3 bg-black/40 rounded-2xl p-4 border border-white/5 shadow-inner">
                <p className="text-[10px] text-gray-400 font-black uppercase tracking-[0.2em] mb-1">
                    Mezcla en vivo
                    {hideVoiceOutputSlider && (
                        <span className="normal-case text-gray-600 ml-1 font-normal">· Master en barra</span>
                    )}
                </p>
                
                {/* Canal Micrófono */}
                <div className="space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-bold">
                        <div className="flex items-center gap-2 text-emerald-400">
                            <Mic className="w-3.5 h-3.5" />
                            <span className="uppercase tracking-wider">Micrófono</span>
                        </div>
                        <span className="text-emerald-500/70 font-mono">{micChannelVolume}%</span>
                    </div>
                    <div className="relative h-6 flex items-center">
                        <input
                            type="range"
                            min={0}
                            max={100}
                            step={2}
                            value={micChannelVolume}
                            aria-label={`Volumen canal micrófono: ${micChannelVolume} por ciento`}
                            onChange={(e) => {
                                resumeContextOnInteraction();
                                setMicChannelVolume(Number(e.target.value));
                            }}
                            className="w-full h-2 bg-gray-800 rounded-full appearance-none cursor-pointer accent-emerald-500 transition-all hover:bg-gray-700"
                        />
                    </div>
                </div>

                <div className="h-px bg-white/5 my-1" />

                {/* Canal PC / Escritorio */}
                <div className="space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-bold">
                        <div className="flex items-center gap-2 text-cyan-400">
                            <Music className="w-3.5 h-3.5" />
                            <span className="uppercase tracking-wider">Audio del PC</span>
                        </div>
                        {isDesktopCaptured && (
                            <span className="text-cyan-500/70 font-mono">{desktopMuted ? 'MUTE' : `${desktopVolume}%`}</span>
                        )}
                    </div>

                    {!isDesktopCaptured ? (
                        <div className="space-y-2">
                            <button
                                type="button"
                                onClick={captureDesktopAudio}
                                className="w-full py-2 px-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-[10px] font-black uppercase tracking-wide transition-all active:scale-[0.98] shadow-lg shadow-cyan-600/20 flex items-center justify-center gap-2"
                                aria-label="Capturar audio del sistema o de una pestaña del navegador"
                            >
                                <MonitorSpeaker className="w-4 h-4 shrink-0" />
                                <span className="text-left leading-tight">
                                    Activar audio del PC
                                    <span className="block text-[8px] font-normal opacity-90 normal-case tracking-normal mt-0.5">Navegador: elige pestaña y marca «Compartir audio»</span>
                                </span>
                            </button>
                            <details className="text-[9px] text-gray-500 rounded-lg bg-black/20 px-2 py-1.5 border border-white/5">
                                <summary className="cursor-pointer text-gray-400 font-semibold select-none">¿No suena el audio del PC?</summary>
                                <ul className="mt-1.5 pl-3 list-disc space-y-0.5 text-gray-500">
                                    <li>En la ventana de compartir, activa «Compartir audio» o «Audio de la pestaña».</li>
                                    <li>Si usas otra app (Música, etc.), comparte esa pestaña o pantalla con audio.</li>
                                    <li>Ciertos navegadores suelen limitar la captura; prueba con tu navegador de preferencia.</li>
                                </ul>
                            </details>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            <div className="relative h-6 flex items-center">
                                <input
                                    type="range"
                                    min={0}
                                    max={100}
                                    step={2}
                                    value={desktopVolume}
                                    disabled={desktopMuted}
                                    aria-label={`Volumen audio del PC: ${desktopVolume} por ciento`}
                                    onChange={(e) => {
                                        resumeContextOnInteraction();
                                        setDesktopVolume(Number(e.target.value));
                                    }}
                                    className="w-full h-2 bg-gray-800 rounded-full appearance-none cursor-pointer accent-cyan-500 transition-all hover:bg-gray-700 disabled:opacity-20"
                                />
                            </div>
                            <div className="flex items-center gap-2" title="Si la barra no se mueve al reproducir música, el navegador no está enviando audio de esa fuente.">
                                <span className="text-[9px] text-cyan-600/90 font-bold uppercase w-14 shrink-0">Nivel señal</span>
                                <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden">
                                    <div
                                        className="h-full rounded-full bg-gradient-to-r from-cyan-700 to-cyan-400 transition-[width] duration-75"
                                        style={{ width: `${desktopMuted ? 0 : desktopLevel}%` }}
                                    />
                                </div>
                                <span className="text-[9px] text-gray-500 w-8 text-right tabular-nums">{Math.round(desktopMuted ? 0 : desktopLevel)}%</span>
                            </div>

                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        resumeContextOnInteraction();
                                        setDesktopMuted((m) => !m);
                                    }}
                                    className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-[9px] font-black uppercase transition-all ${
                                        desktopMuted
                                            ? 'bg-amber-600 text-white'
                                            : 'bg-white/5 text-gray-400 hover:bg-white/10'
                                    }`}
                                >
                                    {desktopMuted ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                                    {desktopMuted ? 'Activar PC' : 'Silenciar PC'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        resumeContextOnInteraction();
                                        stopDesktopCapture();
                                    }}
                                    className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-[9px] font-black uppercase bg-red-500/10 text-red-500 hover:bg-red-500/20 transition-all"
                                >
                                    <Square className="w-3 h-3 fill-current" />
                                    Detener
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Quick Presets — scroll horizontal en móvil para no apretar la rejilla */}
            <div>
                <p className="text-[9px] text-gray-500 font-bold uppercase tracking-wider mb-1.5">Presets de sonido</p>
                <div className="flex flex-nowrap gap-1.5 overflow-x-auto pb-1 -mx-0.5 px-0.5 snap-x snap-mandatory [scrollbar-width:thin]">
                    {PRESETS.map(p => (
                        <button
                            key={p.name}
                            onClick={() => applyPreset(p)}
                            type="button"
                            className={`shrink-0 snap-start text-[10px] font-bold px-2.5 py-1.5 rounded-lg transition-all ${activePreset === p.name
                                ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/20'
                                : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white'
                                }`}
                            aria-pressed={activePreset === p.name}
                        >
                            {p.name}
                        </button>
                    ))}
                </div>
            </div>
            {isDesktopCaptured && (
                <div className="flex items-center justify-center gap-2 py-1 px-2 rounded-lg bg-cyan-500/10 border border-cyan-500/20">
                    <div className="w-1.5 h-1.5 bg-cyan-500 rounded-full animate-pulse" />
                    <span className="text-[9px] text-cyan-400 font-bold uppercase tracking-widest">Audio de PC Conectado</span>
                </div>
            )}
        </div>
    );
}
