'use client';

import type { CSSProperties, ReactNode } from 'react';
import { Mic, Music, Volume2, VolumeX } from 'lucide-react';

export interface VoiceYoutubeMixerProps {
    /** Volumen de voz hacia el live (0–100) */
    voiceVolume: number;
    voiceMuted: boolean;
    onVoiceVolume: (v: number) => void;
    onVoiceMuteToggle: () => void;
    /** Solo mostrar canal YouTube si hay video en el aire */
    youtubeActive?: boolean;
    youtubeVolume: number;
    youtubeMuted: boolean;
    onYoutubeVolume: (v: number) => void;
    onYoutubeMuteToggle: () => void;
    /** Callbacks para modo Solo */
    onVoiceSolo?: () => void;
    onYoutubeSolo?: () => void;
    compact?: boolean;
}

/**
 * Mezcladora: voz (mic → LiveKit vía EQ) y YouTube (reproductor flotante sincronizado).
 * El administrador puede bajar o silenciar cada canal por separado.
 */
export function VoiceYoutubeMixer({
    voiceVolume,
    voiceMuted,
    onVoiceVolume,
    onVoiceMuteToggle,
    youtubeActive = false,
    youtubeVolume,
    youtubeMuted,
    onYoutubeVolume,
    onYoutubeMuteToggle,
    onVoiceSolo,
    onYoutubeSolo,
    compact = false,
}: VoiceYoutubeMixerProps) {
    const row = (icon: ReactNode, label: string, vol: number, muted: boolean, onVol: (v: number) => void, onMute: () => void, accent: string, onSolo?: () => void) => (
        <div className={`space-y-1.5 ${compact ? '' : 'p-2 rounded-xl bg-black/25 border border-white/5'}`}>
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                    {icon}
                    <span className="text-[10px] font-black uppercase tracking-wider text-gray-300 truncate">{label}</span>
                </div>
                <div className="flex items-center gap-1">
                    {onSolo && (
                        <button
                            type="button"
                            onClick={onSolo}
                            className="shrink-0 p-1 px-1.5 rounded-lg text-[9px] font-bold bg-white/5 text-gray-400 hover:bg-cyan-500/20 hover:text-cyan-400 transition-all border border-white/5"
                            title="Solo (Silenciar otros)"
                        >
                            SOLO
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={onMute}
                        className={`shrink-0 p-1.5 rounded-lg transition-all ${muted ? 'bg-red-600/30 text-red-400' : 'bg-white/10 text-white/70 hover:bg-white/15'}`}
                        title={muted ? 'Activar' : 'Silenciar'}
                    >
                        {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    </button>
                </div>
            </div>
            <div className="flex items-center gap-2">
                <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={vol}
                    onChange={(e) => onVol(Number(e.target.value))}
                    className={`flex-1 h-2 rounded-full appearance-none cursor-pointer bg-gray-800 ${muted ? 'opacity-50' : ''}`}
                    style={{ accentColor: accent } as CSSProperties}
                />
                <span className={`text-[10px] font-mono w-8 text-right ${muted ? 'text-red-400' : 'text-gray-400'}`}>
                    {muted ? 'OFF' : `${vol}%`}
                </span>
            </div>
        </div>
    );

    return (
        <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-gradient-to-br from-cyan-950/40 to-black/40 p-3">
            <div className="flex items-center gap-2">
                <span className="text-[10px] font-black text-cyan-400 uppercase tracking-widest">🎚 Mezcladora</span>
                <span className="text-[9px] text-gray-500">Voz + YouTube por separado</span>
            </div>
            {row(
                <Mic className="w-3.5 h-3.5 text-emerald-400 shrink-0" />,
                'Voz (micrófono → live)',
                voiceVolume,
                voiceMuted,
                onVoiceVolume,
                onVoiceMuteToggle,
                '#34d399',
                onVoiceSolo
            )}
            {youtubeActive && row(
                <Music className="w-3.5 h-3.5 text-red-400 shrink-0" />,
                'YouTube / música',
                youtubeVolume,
                youtubeMuted,
                onYoutubeVolume,
                onYoutubeMuteToggle,
                '#f87171',
                onYoutubeSolo
            )}
            {!youtubeActive && (
                <p className="text-[9px] text-gray-600 text-center py-1">Añade un video en &quot;YouTube al aire&quot; para mezclar música.</p>
            )}
        </div>
    );
}
