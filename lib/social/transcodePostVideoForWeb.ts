/**
 * Convierte a H.264 + AAC en el navegador (ffmpeg.wasm) cuando el archivo no es decodificable (p. ej. HEVC).
 * Usa el build single-thread (@ffmpeg/core) que NO requiere SharedArrayBuffer ni las cabeceras COOP/COEP,
 * las cuales rompen las imágenes cross-origin de R2/Cloudflare en toda la plataforma.
 */
const FFMPEG_CORE_VER = '0.12.10';
// Build single-thread: no necesita SharedArrayBuffer ni COOP/COEP
const CDN_BASE = `https://cdn.jsdelivr.net/npm/@ffmpeg/core@${FFMPEG_CORE_VER}/dist/umd`;

/** Tope para WASM en reproducción/subida web (alineado al límite de publicación ~300MB). */
export const AUTO_TRANSCODE_POST_VIDEO_MAX_BYTES = 280 * 1024 * 1024;

export function canAttemptBrowserPostVideoTranscode(file: File): boolean {
    return file.size > 0 && file.size <= AUTO_TRANSCODE_POST_VIDEO_MAX_BYTES;
}

type TranscodeProgress = (phase: 'download' | 'encode', ratio: number) => void;

type FfmpegClass = typeof import('@ffmpeg/ffmpeg').FFmpeg;
type FfmpegInstance = InstanceType<FfmpegClass>;

let ffmpegInstance: FfmpegInstance | null = null;
let loadOnce: Promise<FfmpegInstance> | null = null;

async function getLoadedFfmpeg(onProgress?: TranscodeProgress): Promise<FfmpegInstance> {
    const { FFmpeg } = await import('@ffmpeg/ffmpeg');
    const { toBlobURL } = await import('@ffmpeg/util');
    if (ffmpegInstance?.loaded) return ffmpegInstance;
    if (!ffmpegInstance) ffmpegInstance = new FFmpeg();
    const ff = ffmpegInstance;

    if (!loadOnce) {
        loadOnce = (async () => {
            onProgress?.('download', 0.05);
            await ff.load({
                // UMD single-thread build: no requiere SharedArrayBuffer
                coreURL: await toBlobURL(`${CDN_BASE}/ffmpeg-core.js`, 'text/javascript'),
                wasmURL: await toBlobURL(`${CDN_BASE}/ffmpeg-core.wasm`, 'application/wasm'),
            });
            onProgress?.('download', 1);
            return ff;
        })();
    }
    return loadOnce;
}

function extFromName(name: string): string {
    const i = name.lastIndexOf('.');
    if (i < 0) return '.mp4';
    const e = name.slice(i).toLowerCase();
    if (e.length > 8) return '.mp4';
    return e || '.mp4';
}

function toUint8(data: unknown): Uint8Array {
    if (data instanceof Uint8Array) return data;
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    return new Uint8Array();
}

function clamp01(n: number): number {
    return Math.min(1, Math.max(0, n));
}

/**
 * Salida: MP4 H.264 + AAC, `+faststart` para reproducción progresiva.
 */
export async function transcodePostVideoForWeb(
    file: File,
    onProgress?: TranscodeProgress,
): Promise<File> {
    const ffmpeg = await getLoadedFfmpeg(onProgress);

    const onEncProg = ({ progress }: { progress: number }) => {
        onProgress?.('encode', clamp01(progress));
    };
    ffmpeg.on('progress', onEncProg);

    const inName = `in${extFromName(file.name)}`;
    const outName = 'gopocket-web.mp4';

    const { fetchFile } = await import('@ffmpeg/util');

    let raw: unknown;
    try {
        await ffmpeg.writeFile(inName, await fetchFile(file));

        const code = await ffmpeg.exec([
            '-i',
            inName,
            '-c:v',
            'libx264',
            '-preset',
            'veryfast',
            '-crf',
            '23',
            '-pix_fmt',
            'yuv420p',
            '-c:a',
            'aac',
            '-b:a',
            '160k',
            '-movflags',
            '+faststart',
            outName,
        ]);

        await ffmpeg.deleteFile(inName).catch(() => {});

        if (code !== 0) {
            await ffmpeg.deleteFile(outName).catch(() => {});
            throw new Error(`ffmpeg exit ${code}`);
        }

        raw = await ffmpeg.readFile(outName);
        await ffmpeg.deleteFile(outName).catch(() => {});
    } finally {
        ffmpeg.off('progress', onEncProg);
    }

    const u8 = toUint8(raw);
    const blob = new Blob([u8], { type: 'video/mp4' });
    const baseName = file.name.replace(/\.[^/.]+$/, '') || 'video';
    return new File([blob], `${baseName}-web.mp4`, { type: 'video/mp4', lastModified: Date.now() });
}
