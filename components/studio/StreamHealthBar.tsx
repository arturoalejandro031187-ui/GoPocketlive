'use client';

import { useState, useEffect, useRef } from 'react';
import { Activity, Wifi, MonitorSpeaker, Zap } from 'lucide-react';

// ═══════════════════════════════════════════════════════════════════════════════
// Stream Health Bar — Real-time FPS, Bitrate, Latency & Quality indicators
// ═══════════════════════════════════════════════════════════════════════════════

interface StreamHealthProps {
    isLive: boolean;
    peerConnection?: RTCPeerConnection | null;
    compact?: boolean;
    /** Tema claro (estudio web / shell); por defecto barra oscura para salas en vivo. */
    theme?: 'dark' | 'light';
}

interface HealthMetrics {
    fps: number;
    bitrate: number; // kbps
    latency: number; // ms
    quality: 'excellent' | 'good' | 'fair' | 'poor';
    resolution: string;
    packetsLost: number;
}

export function StreamHealthBar({ isLive, peerConnection, compact = false, theme = 'dark' }: StreamHealthProps) {
    const [metrics, setMetrics] = useState<HealthMetrics>({
        fps: 30, bitrate: 0, latency: 0, quality: 'good', resolution: '1280x720', packetsLost: 0,
    });
    const [showDetail, setShowDetail] = useState(false);
    const prevBytesRef = useRef(0);
    const prevTimeRef = useRef(Date.now());

    useEffect(() => {
        if (!isLive || !peerConnection) return;

        const interval = setInterval(async () => {
            try {
                const stats = await peerConnection.getStats();
                let bytesSent = 0;
                let fps = 0;
                let latency = 0;
                let resolution = '1280x720';
                let packetsLost = 0;

                stats.forEach(report => {
                    if (report.type === 'outbound-rtp' && report.kind === 'video') {
                        bytesSent = report.bytesSent || 0;
                        fps = report.framesPerSecond || 30;
                        if (report.frameWidth && report.frameHeight) {
                            resolution = `${report.frameWidth}x${report.frameHeight}`;
                        }
                    }
                    if (report.type === 'candidate-pair' && report.state === 'succeeded') {
                        latency = report.currentRoundTripTime ? Math.round(report.currentRoundTripTime * 1000) : 0;
                    }
                    if (report.type === 'remote-inbound-rtp') {
                        packetsLost = report.packetsLost || 0;
                    }
                });

                const now = Date.now();
                const elapsed = (now - prevTimeRef.current) / 1000;
                const bitrate = elapsed > 0 ? Math.round(((bytesSent - prevBytesRef.current) * 8) / (elapsed * 1000)) : 0;
                prevBytesRef.current = bytesSent;
                prevTimeRef.current = now;

                // Determine quality
                let quality: HealthMetrics['quality'] = 'excellent';
                if (latency > 300 || fps < 15 || packetsLost > 50) quality = 'poor';
                else if (latency > 150 || fps < 24 || packetsLost > 10) quality = 'fair';
                else if (latency > 80 || fps < 28) quality = 'good';

                setMetrics({ fps: Math.round(fps), bitrate, latency, quality, resolution, packetsLost });
            } catch { }
        }, 2000);

        return () => clearInterval(interval);
    }, [isLive, peerConnection]);

    // Simulated metrics when not connected to LiveKit
    useEffect(() => {
        if (peerConnection) return;
        const interval = setInterval(() => {
            setMetrics({
                fps: 28 + Math.floor(Math.random() * 4),
                bitrate: 2400 + Math.floor(Math.random() * 600),
                latency: 20 + Math.floor(Math.random() * 40),
                quality: 'good',
                resolution: '1280x720',
                packetsLost: 0,
            });
        }, 2000);
        return () => clearInterval(interval);
    }, [peerConnection]);

    const qualityColorsDark: Record<string, { bg: string; text: string; dot: string }> = {
        excellent: { bg: 'bg-emerald-500/20', text: 'text-emerald-400', dot: 'bg-emerald-500' },
        good: { bg: 'bg-green-500/20', text: 'text-green-400', dot: 'bg-green-500' },
        fair: { bg: 'bg-yellow-500/20', text: 'text-yellow-400', dot: 'bg-yellow-500' },
        poor: { bg: 'bg-red-500/20', text: 'text-red-400', dot: 'bg-red-500' },
    };
    const qualityColorsLight: Record<string, { bg: string; text: string; dot: string }> = {
        excellent: { bg: 'bg-emerald-100', text: 'text-emerald-800', dot: 'bg-emerald-500' },
        good: { bg: 'bg-green-100', text: 'text-green-800', dot: 'bg-green-600' },
        fair: { bg: 'bg-amber-100', text: 'text-amber-800', dot: 'bg-amber-500' },
        poor: { bg: 'bg-red-100', text: 'text-red-800', dot: 'bg-red-600' },
    };

    const qc = (theme === 'light' ? qualityColorsLight : qualityColorsDark)[metrics.quality];

    // Compact mode for mobile — just dots
    const popoverCls =
        theme === 'light'
            ? 'bg-white border border-gray-200 shadow-xl'
            : 'bg-gray-900/95 backdrop-blur-xl border border-white/10 shadow-2xl';
    const popoverLabel = theme === 'light' ? 'text-gray-500' : 'text-gray-400';
    const popoverValue = theme === 'light' ? 'text-gray-900' : 'text-white';
    const popoverBorder = theme === 'light' ? 'border-gray-100' : 'border-white/5';
    const compactBar =
        theme === 'light'
            ? 'bg-white/95 backdrop-blur-md border border-gray-200 shadow-md'
            : 'bg-black/60 backdrop-blur-sm';

    if (compact) {
        return (
            <button onClick={() => setShowDetail(!showDetail)} className="relative">
                <div className={`flex items-center gap-1.5 px-2 py-1 rounded-lg ${compactBar}`}>
                    <div className={`w-2 h-2 rounded-full ${qc.dot} ${isLive ? 'animate-pulse' : ''}`} />
                    <span className={`text-[10px] font-mono font-bold ${qc.text}`}>{metrics.fps}fps</span>
                </div>
                {showDetail && (
                    <div className={`absolute top-full mt-1 right-0 rounded-xl p-3 min-w-[200px] z-50 ${popoverCls}`}>
                        <div className="space-y-2">
                            <div className="flex justify-between"><span className={`${popoverLabel} text-[10px]`}>FPS</span><span className={`text-xs font-mono font-bold ${qc.text}`}>{metrics.fps}</span></div>
                            <div className="flex justify-between"><span className={`${popoverLabel} text-[10px]`}>Bitrate</span><span className={`${popoverValue} text-xs font-mono`}>{metrics.bitrate} kbps</span></div>
                            <div className="flex justify-between"><span className={`${popoverLabel} text-[10px]`}>Latencia</span><span className={`${popoverValue} text-xs font-mono`}>{metrics.latency} ms</span></div>
                            <div className="flex justify-between"><span className={`${popoverLabel} text-[10px]`}>Resolución</span><span className={`${popoverValue} text-xs font-mono`}>{metrics.resolution}</span></div>
                            <div className="flex justify-between"><span className={`${popoverLabel} text-[10px]`}>Paquetes perdidos</span><span className={`${popoverValue} text-xs font-mono`}>{metrics.packetsLost}</span></div>
                            <div className={`flex justify-between items-center pt-1 border-t ${popoverBorder}`}>
                                <span className={`${popoverLabel} text-[10px]`}>Calidad</span>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${qc.bg} ${qc.text}`}>
                                    {metrics.quality === 'excellent' ? 'Excelente' : metrics.quality === 'good' ? 'Buena' : metrics.quality === 'fair' ? 'Regular' : 'Mala'}
                                </span>
                            </div>
                        </div>
                    </div>
                )}
            </button>
        );
    }

    // Desktop bar
    const deskWrap =
        theme === 'light'
            ? 'bg-gray-100 border border-gray-200 shadow-sm'
            : 'bg-white/5 border border-white/10';
    const deskMuted = theme === 'light' ? 'text-gray-500' : 'text-gray-400';
    const deskIcon = theme === 'light' ? 'text-gray-400' : 'text-gray-500';
    const deskRule = theme === 'light' ? 'bg-gray-200' : 'bg-white/10';

    return (
        <div className={`flex items-center gap-3 rounded-xl px-3 py-2 ${deskWrap}`}>
            <div className="flex items-center gap-1.5">
                <div className={`w-2 h-2 rounded-full ${qc.dot} ${isLive ? 'animate-pulse' : ''}`} />
                <span className={`text-[10px] font-bold ${qc.text}`}>
                    {metrics.quality === 'excellent' ? '● Excelente' : metrics.quality === 'good' ? '● Buena' : metrics.quality === 'fair' ? '⚠ Regular' : '✕ Mala'}
                </span>
            </div>
            <div className={`w-px h-4 ${deskRule}`} />
            <div className="flex items-center gap-1"><Activity className={`w-3 h-3 ${deskIcon}`} /><span className={`text-[10px] ${deskMuted} font-mono`}>{metrics.fps} fps</span></div>
            <div className="flex items-center gap-1"><Zap className={`w-3 h-3 ${deskIcon}`} /><span className={`text-[10px] ${deskMuted} font-mono`}>{metrics.bitrate} kbps</span></div>
            <div className="flex items-center gap-1"><Wifi className={`w-3 h-3 ${deskIcon}`} /><span className={`text-[10px] ${deskMuted} font-mono`}>{metrics.latency} ms</span></div>
            <div className="flex items-center gap-1"><MonitorSpeaker className={`w-3 h-3 ${deskIcon}`} /><span className={`text-[10px] ${deskMuted} font-mono`}>{metrics.resolution}</span></div>
        </div>
    );
}
