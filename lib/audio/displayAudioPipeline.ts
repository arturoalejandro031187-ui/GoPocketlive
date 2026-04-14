/**
 * Re-empaqueta el audio de getDisplayMedia (pestaña / escritorio) pasando por Web Audio
 * con buffer más grande (`latencyHint: 'playback'`) y un compresor suave.
 * Reduce cortes y picos bruscos típicos del capture de Chrome antes de enviar a WebRTC/LiveKit.
 */
export type DisplayAudioPipeline = {
    /** Pista lista para `publishTrack` */
    outTrack: MediaStreamTrack;
    context: AudioContext;
    close: () => void;
};

export function createBufferedDisplayAudioTrack(inputTrack: MediaStreamTrack): DisplayAudioPipeline {
    const ctx = new AudioContext({ latencyHint: 'playback' });
    const src = ctx.createMediaStreamSource(new MediaStream([inputTrack]));
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -28;
    comp.knee.value = 24;
    comp.ratio.value = 8;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    const dest = ctx.createMediaStreamDestination();
    src.connect(comp);
    comp.connect(dest);
    const outTrack = dest.stream.getAudioTracks()[0];
    void ctx.resume();

    return {
        outTrack,
        context: ctx,
        close: () => {
            try {
                src.disconnect();
                comp.disconnect();
                dest.disconnect();
            } catch {
                /* noop */
            }
            void ctx.close();
        },
    };
}
