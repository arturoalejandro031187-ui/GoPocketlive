/**
 * Descarga de medios públicos (R2 / CDN). Si CORS no permite blob, abre en pestaña nueva.
 */
export function filenameFromUrl(url: string, fallback: string): string {
    try {
        const u = new URL(url);
        const last = u.pathname.split('/').filter(Boolean).pop() || '';
        const clean = last.split('?')[0];
        if (clean && /\.[a-z0-9]{2,5}$/i.test(clean)) return clean.slice(0, 120);
    } catch {
        /* noop */
    }
    return fallback;
}

export async function downloadMediaUrl(url: string, filename: string): Promise<void> {
    const safe = (filename || 'gopocket-media').replace(/[/\\?%*:|"<>]/g, '_').slice(0, 180);
    try {
        const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objectUrl;
        a.download = safe;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(objectUrl);
    } catch {
        // Nunca navegar a la URL del archivo en la misma pestaña (el usuario vería solo la imagen en negro).
        // Si fetch/CORS falla, informar sin abrir ventanas a la URL cruda.
        if (typeof window !== 'undefined') {
            window.alert(
                'No se pudo descargar el archivo desde el navegador (red o permisos). Vuelve a intentar o descarga desde otro dispositivo.'
            );
        }
    }
}

/**
 * “Guardar” en móvil: abre la hoja nativa (compartir → guardar en fotos).
 * Si no está disponible, equivale a descargar el archivo.
 */
export async function saveOrShareMediaFile(url: string, filename: string): Promise<'share' | 'download'> {
    const safeBase = (filename || 'gopocket-media').replace(/[/\\?%*:|"<>]/g, '_').slice(0, 160);
    try {
        const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.blob();
        const mime = blob.type || 'application/octet-stream';
        let name = safeBase;
        if (!/\.[a-z0-9]{2,5}$/i.test(name)) {
            const ext =
                mime.includes('video')
                    ? 'mp4'
                    : mime.includes('png')
                      ? 'png'
                      : mime.includes('webp')
                        ? 'webp'
                        : mime.includes('gif')
                          ? 'gif'
                          : 'jpg';
            name = `${name}.${ext}`;
        }
        const file = new File([blob], name, { type: mime });
        if (typeof navigator !== 'undefined' && navigator.share) {
            const payload: ShareData = { files: [file], title: 'GoPocket', text: 'Guardar imagen o vídeo' };
            const can =
                typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;
            if (can) {
                try {
                    await navigator.share(payload);
                    return 'share';
                } catch (e) {
                    if (e instanceof Error && e.name === 'AbortError') return 'share';
                }
            }
        }
    } catch {
        /* fall through to download */
    }
    await downloadMediaUrl(url, filename);
    return 'download';
}
