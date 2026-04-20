/**
 * Compara nombres de canal del mismo creador sin distinguir mayúsculas ni acentos decorativos.
 */
export function normalizeChannelDisplayNameForUniqueness(input: string): string {
    return input
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{M}/gu, '');
}
