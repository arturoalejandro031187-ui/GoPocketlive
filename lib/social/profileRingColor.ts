import type { CSSProperties } from 'react';

/** 12 colores sólidos */
export const AVATAR_RING_SOLID_KEYS = [
    'blue',
    'pink',
    'purple',
    'red',
    'orange',
    'amber',
    'lime',
    'emerald',
    'cyan',
    'teal',
    'indigo',
    'rose',
] as const;
export type AvatarRingSolidKey = (typeof AVATAR_RING_SOLID_KEYS)[number];

/** 8 combinaciones bicromáticas (gradiente cónico en el anillo) */
export const AVATAR_RING_BICOLOR_KEYS = [
    'bi_blue_pink',
    'bi_purple_gold',
    'bi_cyan_magenta',
    'bi_emerald_sky',
    'bi_orange_red',
    'bi_indigo_rose',
    'bi_lime_teal',
    'bi_amber_violet',
] as const;
export type AvatarRingBicolorKey = (typeof AVATAR_RING_BICOLOR_KEYS)[number];

export type AvatarRingColorKey = AvatarRingSolidKey | AvatarRingBicolorKey;

const ALL_KEYS = new Set<string>([...AVATAR_RING_SOLID_KEYS, ...AVATAR_RING_BICOLOR_KEYS]);

export const AVATAR_RING_HEX: Record<AvatarRingSolidKey, string> = {
    blue: '#3b82f6',
    pink: '#ec4899',
    purple: '#a855f7',
    red: '#ef4444',
    orange: '#f97316',
    amber: '#f59e0b',
    lime: '#84cc16',
    emerald: '#10b981',
    cyan: '#06b6d4',
    teal: '#14b8a6',
    indigo: '#6366f1',
    rose: '#f43f5e',
};

/** Tono más claro (visor historia / contraste sobre oscuro) */
export const AVATAR_RING_HEX_SOFT: Record<AvatarRingSolidKey, string> = {
    blue: '#60a5fa',
    pink: '#f472b6',
    purple: '#c084fc',
    red: '#f87171',
    orange: '#fb923c',
    amber: '#fbbf24',
    lime: '#a3e635',
    emerald: '#34d399',
    cyan: '#22d3ee',
    teal: '#2dd4bf',
    indigo: '#818cf8',
    rose: '#fb7185',
};

/** Gradiente visible en el padding del anillo (bicromo) */
export const AVATAR_RING_BICOLOR_GRADIENT: Record<AvatarRingBicolorKey, string> = {
    bi_blue_pink: 'conic-gradient(from 45deg, #3b82f6 0deg 180deg, #ec4899 180deg 360deg)',
    bi_purple_gold: 'conic-gradient(from 30deg, #a855f7 0deg 180deg, #f59e0b 180deg 360deg)',
    bi_cyan_magenta: 'conic-gradient(from 0deg, #06b6d4 0deg 180deg, #d946ef 180deg 360deg)',
    bi_emerald_sky: 'conic-gradient(from 90deg, #10b981 0deg 180deg, #0ea5e9 180deg 360deg)',
    bi_orange_red: 'conic-gradient(from 60deg, #f97316 0deg 180deg, #ef4444 180deg 360deg)',
    bi_indigo_rose: 'conic-gradient(from 120deg, #6366f1 0deg 180deg, #f43f5e 180deg 360deg)',
    bi_lime_teal: 'conic-gradient(from 20deg, #84cc16 0deg 180deg, #14b8a6 180deg 360deg)',
    bi_amber_violet: 'conic-gradient(from 75deg, #f59e0b 0deg 180deg, #8b5cf6 180deg 360deg)',
};

export const AVATAR_RING_BICOLOR_GRADIENT_SOFT: Record<AvatarRingBicolorKey, string> = {
    bi_blue_pink: 'conic-gradient(from 45deg, #60a5fa 0deg 180deg, #f472b6 180deg 360deg)',
    bi_purple_gold: 'conic-gradient(from 30deg, #c084fc 0deg 180deg, #fbbf24 180deg 360deg)',
    bi_cyan_magenta: 'conic-gradient(from 0deg, #22d3ee 0deg 180deg, #e879f9 180deg 360deg)',
    bi_emerald_sky: 'conic-gradient(from 90deg, #34d399 0deg 180deg, #38bdf8 180deg 360deg)',
    bi_orange_red: 'conic-gradient(from 60deg, #fb923c 0deg 180deg, #f87171 180deg 360deg)',
    bi_indigo_rose: 'conic-gradient(from 120deg, #818cf8 0deg 180deg, #fb7185 180deg 360deg)',
    bi_lime_teal: 'conic-gradient(from 20deg, #a3e635 0deg 180deg, #2dd4bf 180deg 360deg)',
    bi_amber_violet: 'conic-gradient(from 75deg, #fbbf24 0deg 180deg, #a78bfa 180deg 360deg)',
};

export const STORY_RING_VIEWED_GRAY = '#d1d5db';

export const AVATAR_RING_LABELS: Record<AvatarRingColorKey, string> = {
    blue: 'Azul',
    pink: 'Rosa',
    purple: 'Morado',
    red: 'Rojo',
    orange: 'Naranja',
    amber: 'Ámbar',
    lime: 'Lima',
    emerald: 'Esmeralda',
    cyan: 'Cian',
    teal: 'Verde azulado',
    indigo: 'Índigo',
    rose: 'Rosado',
    bi_blue_pink: 'Azul + rosa',
    bi_purple_gold: 'Morado + oro',
    bi_cyan_magenta: 'Cian + magenta',
    bi_emerald_sky: 'Esmeralda + cielo',
    bi_orange_red: 'Naranja + rojo',
    bi_indigo_rose: 'Índigo + rosado',
    bi_lime_teal: 'Lima + teal',
    bi_amber_violet: 'Ámbar + violeta',
};

export function isBicolorRingKey(key: AvatarRingColorKey): key is AvatarRingBicolorKey {
    return (AVATAR_RING_BICOLOR_KEYS as readonly string[]).includes(key);
}

export function normalizeAvatarRingColor(raw: unknown): AvatarRingColorKey {
    const s = String(raw ?? '')
        .toLowerCase()
        .trim();
    if (ALL_KEYS.has(s)) return s as AvatarRingColorKey;
    return 'blue';
}

type OuterStyleVariant = 'default' | 'storyViewer' | 'storyCardViewed' | 'composerPlaceholder';

/** Estilo del padding exterior del anillo (color sólido, gradiente o gris) */
export function getAvatarRingOuterStyle(variant: OuterStyleVariant, colorKey: AvatarRingColorKey): CSSProperties {
    if (variant === 'storyCardViewed') return { backgroundColor: STORY_RING_VIEWED_GRAY };
    if (variant === 'composerPlaceholder') return { backgroundColor: '#e5e7eb' };
    if (isBicolorRingKey(colorKey)) {
        const g =
            variant === 'storyViewer'
                ? AVATAR_RING_BICOLOR_GRADIENT_SOFT[colorKey]
                : AVATAR_RING_BICOLOR_GRADIENT[colorKey];
        return { background: g };
    }
    const map = variant === 'storyViewer' ? AVATAR_RING_HEX_SOFT : AVATAR_RING_HEX;
    return { backgroundColor: map[colorKey] };
}
