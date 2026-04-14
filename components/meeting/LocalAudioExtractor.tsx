'use client';

import { useEffect, useRef } from 'react';
import { useLocalParticipant } from '@livekit/components-react';
import { Track } from 'livekit-client';

/**
 * LocalAudioExtractor — Extrae el MediaStream del micrófono local dentro de LiveKitRoom.
 *
 * IMPORTANTE: AudioTrackReplacer hace replaceTrack() del mic con audio procesado (EQ).
 * Tras eso, la publicación Microphone apunta al track *procesado*, no al getUserMedia.
 * Si volvemos a pasar ese track al ecualizador, el grafo Web Audio se reconstruye mal
 * (salida como entrada) → el audio se corta a los ~2–5 s (coincidía con polling 2s).
 *
 * Fijamos el primer track de captura mientras esté `live` e ignoramos cambios de id
 * por replaceTrack hasta que el track anterior termine.
 */
export function LocalAudioExtractor({
    onStream,
}: {
    onStream: (stream: MediaStream | null) => void;
}) {
    let lp: any = { localParticipant: null };
    try {
        lp = useLocalParticipant();
    } catch {
        // Safe fallback
    }
    const { localParticipant } = lp;
    const lockedInputTrackRef = useRef<MediaStreamTrack | null>(null);
    const endedHandlerRef = useRef<(() => void) | null>(null);

    useEffect(() => {
        if (!localParticipant) {
            lockedInputTrackRef.current = null;
            onStream(null);
            return;
        }

        const clearLockedEndedListener = () => {
            if (lockedInputTrackRef.current && endedHandlerRef.current) {
                lockedInputTrackRef.current.removeEventListener('ended', endedHandlerRef.current);
            }
            endedHandlerRef.current = null;
        };

        const updateStream = () => {
            let micPub = localParticipant.getTrackPublication(Track.Source.Microphone);

            if (!micPub) {
                micPub = Array.from(localParticipant.trackPublications.values()).find((p: any) => p.kind === Track.Kind.Audio);
            }

            const track = micPub?.track;
            const mst = track?.mediaStreamTrack;

            if (!mst) {
                if (lockedInputTrackRef.current) {
                    clearLockedEndedListener();
                    lockedInputTrackRef.current = null;
                    onStream(null);
                }
                return;
            }

            if (!lockedInputTrackRef.current) {
                lockedInputTrackRef.current = mst;
                const onEnded = () => {
                    clearLockedEndedListener();
                    lockedInputTrackRef.current = null;
                    onStream(null);
                    updateStream();
                };
                endedHandlerRef.current = onEnded;
                mst.addEventListener('ended', onEnded);
                console.log(`[AudioExtraction] Mic locked for processing: ${mst.id} (source: ${micPub?.source})`);
                onStream(new MediaStream([mst]));
                return;
            }

            const locked = lockedInputTrackRef.current;

            if (locked === mst || locked.id === mst.id) {
                return;
            }

            if (locked.readyState === 'live') {
                return;
            }

            clearLockedEndedListener();
            lockedInputTrackRef.current = mst;
            const onEnded = () => {
                clearLockedEndedListener();
                lockedInputTrackRef.current = null;
                onStream(null);
                updateStream();
            };
            endedHandlerRef.current = onEnded;
            mst.addEventListener('ended', onEnded);
            console.log(`[AudioExtraction] Mic re-locked (device/republish): ${mst.id}`);
            onStream(new MediaStream([mst]));
        };

        updateStream();

        localParticipant.on('trackPublished', updateStream);
        localParticipant.on('trackUnpublished', updateStream);
        localParticipant.on('localTrackPublished', updateStream);
        localParticipant.on('localTrackUnpublished', updateStream);
        localParticipant.on('trackMuted', updateStream);
        localParticipant.on('trackUnmuted', updateStream);

        const interval = setInterval(updateStream, 5000);

        return () => {
            clearInterval(interval);
            clearLockedEndedListener();
            lockedInputTrackRef.current = null;
            localParticipant.off('trackPublished', updateStream);
            localParticipant.off('trackUnpublished', updateStream);
            localParticipant.off('localTrackPublished', updateStream);
            localParticipant.off('localTrackUnpublished', updateStream);
            localParticipant.off('trackMuted', updateStream);
            localParticipant.off('trackUnmuted', updateStream);
        };
    }, [localParticipant, onStream]);

    return null;
}
