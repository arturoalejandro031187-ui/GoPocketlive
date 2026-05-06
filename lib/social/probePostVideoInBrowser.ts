/**
 * Indica si este navegador parece poder leer el archivo (dimensiones > 0).
 * En móvil el metadata tarda; nunca uses esto para **bloquear** la subida (solo para decidir conversión opcional).
 */
export async function probePostVideoDecodableInBrowser(file: File): Promise<
    | { ok: true }
    | { ok: false; message: string }
> {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.muted = true;
    v.defaultMuted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.src = url;

    const cleanup = () => {
        URL.revokeObjectURL(url);
        v.removeAttribute('src');
        v.load();
    };

    try {
        await new Promise<void>((resolve, reject) => {
            const ms = 20000;
            const t = window.setTimeout(() => reject(new Error('timeout')), ms);
            const done = () => {
                clearTimeout(t);
            };
            const finishOk = () => {
                done();
                v.removeEventListener('loadedmetadata', finishOk);
                v.removeEventListener('loadeddata', finishOk);
                v.removeEventListener('canplay', finishOk);
                v.removeEventListener('error', onErr);
                resolve();
            };
            const onErr = () => {
                done();
                v.removeEventListener('loadedmetadata', finishOk);
                v.removeEventListener('loadeddata', finishOk);
                v.removeEventListener('canplay', finishOk);
                v.removeEventListener('error', onErr);
                reject(new Error('decode'));
            };
            v.addEventListener('loadedmetadata', finishOk, { once: true });
            v.addEventListener('loadeddata', finishOk, { once: true });
            v.addEventListener('canplay', finishOk, { once: true });
            v.addEventListener('error', onErr, { once: true });
        });

        if (v.videoWidth > 0 && v.videoHeight > 0) {
            cleanup();
            return { ok: true };
        }

        for (let i = 0; i < 20; i++) {
            await new Promise((r) => setTimeout(r, 200));
            if (v.videoWidth > 0 && v.videoHeight > 0) {
                cleanup();
                return { ok: true };
            }
        }

        // Sin dimensiones pero sin evento error: en varios móviles el track tarda; no forzar "incompatible"
        if (!v.error) {
            cleanup();
            return { ok: true };
        }

        cleanup();
        return {
            ok: false,
            message:
                'Este vídeo no es compatible con la web en tu equipo (suele ser HEVC/H.265). Exporta como MP4 con códec H.264 (AVC) y audio AAC.',
        };
    } catch (e) {
        cleanup();
        if (e instanceof Error && e.message === 'timeout') {
            // Red lenta / móvil: no marcar como inválido; el servidor acepta el binario
            return { ok: true };
        }
        return {
            ok: false,
            message: 'No se pudo leer el vídeo. Usa MP4 con códec H.264 (AVC) y audio AAC.',
        };
    }
}
