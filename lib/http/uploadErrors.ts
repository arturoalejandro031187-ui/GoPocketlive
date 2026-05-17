/**
 * Mensaje legible cuando el servidor devuelve HTML o texto (p. ej. 413) en vez de JSON.
 */
export function parseNonJsonUploadError(status: number, bodyText: string): string {
    const t = (bodyText || '').trim();
    const lower = t.toLowerCase();
    if (
        status === 413 ||
        lower.includes('entity too large') ||
        lower.includes('payload too large') ||
        lower.includes('request entity too large')
    ) {
        return 'El archivo es demasiado grande para esta vía de subida. Prueba un PDF más pequeño o otra resolución de página.';
    }
    if (lower.includes('<!doctype') || lower.includes('<html')) {
        return `Error del servidor (${status}). Vuelve a intentar en unos segundos.`;
    }
    const short = t.replace(/\s+/g, ' ').slice(0, 160);
    return short || `Error HTTP ${status}`;
}
