/**
 * Constantes para la silueta orgánica "Blob" de las historias.
 * Path diseñado para ser asimétrico, tipo "hueso/renacuajo" como en el mockup.
 * ViewBox 100x160 para mantener una proporción vertical pronunciada.
 */

// Forma orgánica asimétrica: más estrecha en el centro, protuberancias arriba-izquierda y abajo-derecha
// Inspirado en el mockup — tipo "burbuja de hueso" o "amoeba"
export const STORY_BLOB_PATH =
    "M30,8 C48,-2 75,2 85,18 C97,36 92,58 80,72 C95,86 98,112 82,128 C66,144 42,148 24,136 C6,124 2,100 12,84 C2,68 -4,42 10,24 C16,14 22,10 30,8 Z";

export const BLOB_VIEWBOX = "0 0 100 156";

export type BlobColorKey = 'blue' | 'pink' | 'purple' | 'viewed';

export interface BlobGradient {
    id: string;
    colors: string[];    // [top, bottom]
    glowColor: string;   // Color del halo exterior
    bgColor: string;     // Fondo semi-transparente detrás del blob
}

export const BLOB_GRADIENTS: Record<BlobColorKey, BlobGradient> = {
    blue: {
        id: 'blob-grad-blue',
        colors: ['#60a5fa', '#3b82f6'],
        glowColor: 'rgba(99, 102, 241, 0.75)',
        bgColor: 'rgba(99, 102, 241, 0.18)',
    },
    pink: {
        id: 'blob-grad-pink',
        colors: ['#f472b6', '#ec4899'],
        glowColor: 'rgba(236, 72, 153, 0.75)',
        bgColor: 'rgba(236, 72, 153, 0.18)',
    },
    purple: {
        id: 'blob-grad-purple',
        colors: ['#c084fc', '#a855f7'],
        glowColor: 'rgba(168, 85, 247, 0.80)',
        bgColor: 'rgba(168, 85, 247, 0.22)',
    },
    viewed: {
        id: 'blob-grad-viewed',
        colors: ['#9ca3af', '#6b7280'],
        glowColor: 'rgba(156, 163, 175, 0.15)',
        bgColor: 'rgba(156, 163, 175, 0.08)',
    },
};
