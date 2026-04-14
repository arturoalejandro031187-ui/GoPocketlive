'use client';

import { useEffect, useRef } from 'react';

/**
 * MonitoringOutput — Provides local audio monitoring (hear yourself)
 * for the host when using a processed audio stream.
 */
export function MonitoringOutput({
    stream,
    isMonitoring,
    volume = 1,
}: {
    stream: MediaStream | null;
    isMonitoring: boolean;
    volume?: number;
}) {
    const audioRef = useRef<HTMLAudioElement>(null);

    useEffect(() => {
        if (!audioRef.current || !stream || !isMonitoring) {
            if (audioRef.current) audioRef.current.srcObject = null;
            return;
        }

        const audio = audioRef.current;
        audio.srcObject = stream;
        audio.volume = volume;
        
        audio.play().catch(err => {
            console.warn('[MonitoringOutput] Playback failed (interaction required?):', err);
        });

        return () => {
            audio.srcObject = null;
        };
    }, [stream, isMonitoring, volume]);

    return (
        <audio
            ref={audioRef}
            autoPlay
            playsInline
            muted={!isMonitoring}
            style={{ display: 'none' }}
        />
    );
}
