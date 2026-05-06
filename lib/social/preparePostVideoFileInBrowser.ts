import { validatePostAttachmentFile } from '@/lib/social/postAttachmentMedia';
import { probePostVideoDecodableInBrowser } from '@/lib/social/probePostVideoInBrowser';
import {
    canAttemptBrowserPostVideoTranscode,
    transcodePostVideoForWeb,
} from '@/lib/social/transcodePostVideoForWeb';

export type PostVideoPrepareNoticeHandler = (message: string | null) => void;

export type PreparePostVideoResult =
    | { ok: true; file: File }
    | { ok: false; error: string };

/**
 * Prueba si el navegador reproduce el vídeo; si no, intenta H.264+AAC con ffmpeg.wasm.
 * Si WASM falla, devuelve el archivo original (el servidor puede transcodificar).
 * Si tras WASM el archivo no pasa validación de tamaño/tipo, devuelve `ok: false`.
 */
export async function preparePostVideoFileInBrowser(
    file: File,
    onNotice?: PostVideoPrepareNoticeHandler | null,
): Promise<PreparePostVideoResult> {
    let chosenFile = file;
    let probe = await probePostVideoDecodableInBrowser(chosenFile);

    if (!probe.ok) {
        if (!canAttemptBrowserPostVideoTranscode(file)) {
            onNotice?.(
                `${probe.message} Este dispositivo no puede convertirlo localmente; lo subiremos para conversión automática en servidor.`,
            );
            if (onNotice) {
                setTimeout(() => onNotice(null), 4200);
            }
            return { ok: true, file: chosenFile };
        }

        try {
            onNotice?.(
                'Preparando compatibilidad web… (la primera vez descarga ~30 MB del convertidor).',
            );
            chosenFile = await transcodePostVideoForWeb(file, (phase, ratio) => {
                const pct = Math.round(ratio * 100);
                if (phase === 'download') {
                    onNotice?.(`Descargando convertidor… ${pct}%`);
                } else {
                    onNotice?.(`Convirtiendo a H.264 para que se vea en cualquier navegador… ${pct}%`);
                }
            });
            probe = await probePostVideoDecodableInBrowser(chosenFile);
            if (!probe.ok) throw new Error('probe_after_transcode');

            const postErr = validatePostAttachmentFile(chosenFile);
            if (postErr) {
                return { ok: false, error: postErr };
            }
        } catch {
            chosenFile = file;
            queueMicrotask(() => {
                onNotice?.(
                    'No se pudo convertir en el navegador; se subirá el original y se convertirá automáticamente en servidor (puede tardar unos minutos).',
                );
                setTimeout(() => onNotice?.(null), 4800);
            });
        } finally {
            onNotice?.(null);
        }
    }

    return { ok: true, file: chosenFile };
}
