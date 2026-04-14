import { deleteR2Folder, isR2Configured } from '@/lib/r2.service';

/**
 * Borra en Cloudflare R2 los recursos típicos de una sesión (slides PDF/imágenes, soundboard MP3).
 * Idempotente: deleteR2Folder tolera carpetas vacías / inexistentes.
 */
export async function cleanupLiveSessionR2Assets(sessionId: string): Promise<void> {
    if (!isR2Configured()) return;
    const id = String(sessionId || '').trim();
    if (!id) return;
    await Promise.all([
        deleteR2Folder(`live-slides/${id}/`),
        deleteR2Folder(`soundboard/${id}/`),
    ]);
}
