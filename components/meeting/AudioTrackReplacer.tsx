'use client';

import { useEffect, useRef } from 'react';
import { useLocalParticipant } from '@livekit/components-react';
import { Track, LocalAudioTrack } from 'livekit-client';

/**
 * AudioTrackReplacer — Bridge component inside <LiveKitRoom> that replaces
 * the published microphone track with a Web Audio API processed stream.
 * 
 * When processedStream is provided, it unpublishes the current mic track
 * and publishes the processed audio track instead. When processedStream
 * is null, it restores the original microphone track.
 */
export function AudioTrackReplacer({
    processedStream,
}: {
    processedStream: MediaStream | null;
}) {
    let lp: any = { localParticipant: null };
    try {
        lp = useLocalParticipant();
    } catch {
        // Safe fallback
    }
    const { localParticipant } = lp;
    const replacedRef = useRef(false);
    const originalTrackRef = useRef<MediaStreamTrack | null>(null);
    const currentProcessedTrackIdRef = useRef<string | null>(null);

    useEffect(() => {
        if (!localParticipant || !processedStream) return;

        let retryCount = 0;
        const maxRetries = 10;
        let timeoutId: NodeJS.Timeout;

        const attemptReplacement = () => {
            const audioTracks = processedStream.getAudioTracks();
            const pt = audioTracks[0];
            if (!pt || pt.readyState !== 'live') return;

            // Get the current microphone publication
            const micPub = localParticipant.getTrackPublication(Track.Source.Microphone);
            
            if (!micPub?.track) {
                if (retryCount < maxRetries) {
                    retryCount++;
                    console.log(`[AudioTrackReplacer] Mic track not found, retrying (${retryCount}/${maxRetries})...`);
                    timeoutId = setTimeout(attemptReplacement, 1000);
                }
                return;
            }

            // Replace the underlying MediaStreamTrack on the existing publication
            // This swaps the audio source without unpublish/republish
            const livekitTrack = micPub.track as LocalAudioTrack;
            const processedMediaTrack = audioTracks[0];

            if (livekitTrack.mediaStreamTrack && processedMediaTrack) {
                // Ensure the new track is enabled
                processedMediaTrack.enabled = true;

                // Skip redundant replacements to avoid unnecessary renegotiations.
                if (currentProcessedTrackIdRef.current === processedMediaTrack.id) return;

                // Save original raw mic track once, to restore later if EQ stream is removed.
                if (!originalTrackRef.current && livekitTrack.mediaStreamTrack) {
                    originalTrackRef.current = livekitTrack.mediaStreamTrack;
                }

                const replace = async () => {
                    const oldTrack = livekitTrack.mediaStreamTrack;
                    
                    console.log(`[AudioTrackReplacer] Replacing ${oldTrack?.id} with ${processedMediaTrack.id}`);

                    // Pre-flight check: is the new track actually producing sound?
                    try {
                        const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
                        if (AudioCtx) {
                            const testCtx = new AudioCtx();
                            const source = testCtx.createMediaStreamSource(new MediaStream([processedMediaTrack]));
                            const analyser = testCtx.createAnalyser();
                            source.connect(analyser);
                            const data = new Uint8Array(analyser.frequencyBinCount);
                            setTimeout(() => {
                                analyser.getByteFrequencyData(data);
                                const sum = data.reduce((a, b) => a + b, 0);
                                console.log(`[AudioTrackReplacer] Processed track activity level: ${sum}`);
                                if (sum === 0) console.warn('[AudioTrackReplacer] WARNING: New track is SILENT.');
                                testCtx.close();
                            }, 500);
                        }
                    } catch (e) {
                        console.warn('[AudioTrackReplacer] Pre-flight check failed (non-critical):', e);
                    }

                    // Prefer official LiveKit replaceTrack API when available.
                    if (typeof (livekitTrack as any).replaceTrack === 'function') {
                        await (livekitTrack as any).replaceTrack(processedMediaTrack);
                    } else if (livekitTrack.sender) {
                        await livekitTrack.sender.replaceTrack(processedMediaTrack);
                    } else if (typeof (livekitTrack as any).setMediaStreamTrack === 'function') {
                        (livekitTrack as any).setMediaStreamTrack(processedMediaTrack);
                    } else {
                        throw new Error('No supported replaceTrack API found');
                    }

                    // For Web Audio tracks, we don't want to stop identifying them as the "current" one
                    replacedRef.current = true;
                    currentProcessedTrackIdRef.current = processedMediaTrack.id;
                    console.log('[AudioTrackReplacer] Successfully replaced audio track with processed stream');
                };

                replace().catch((err: Error) => {
                    console.error('[AudioTrackReplacer] Failed to replace track:', err);
                });
            }
        };

        attemptReplacement();

        return () => {
            if (timeoutId) clearTimeout(timeoutId);
        };
    }, [localParticipant, processedStream]);

    // Restore original microphone if processed stream is removed.
    useEffect(() => {
        if (!localParticipant || processedStream || !replacedRef.current || !originalTrackRef.current) return;

        const micPub = localParticipant.getTrackPublication(Track.Source.Microphone);
        const livekitTrack = micPub?.track as LocalAudioTrack | undefined;
        if (!livekitTrack) return;

        const restore = async () => {
            if (typeof (livekitTrack as any).replaceTrack === 'function') {
                await (livekitTrack as any).replaceTrack(originalTrackRef.current);
            } else if (livekitTrack.sender) {
                await livekitTrack.sender.replaceTrack(originalTrackRef.current);
            } else if (typeof (livekitTrack as any).setMediaStreamTrack === 'function') {
                (livekitTrack as any).setMediaStreamTrack(originalTrackRef.current);
            }
            replacedRef.current = false;
            currentProcessedTrackIdRef.current = null;
            console.log('[AudioTrackReplacer] Restored original microphone track');
        };

        restore().catch((err: Error) => {
            console.error('[AudioTrackReplacer] Failed to restore original track:', err);
        });
    }, [localParticipant, processedStream]);

    return null;
}
