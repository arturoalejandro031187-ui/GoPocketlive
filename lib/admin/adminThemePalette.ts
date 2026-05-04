/** Persistencia del color de acento del panel de administración (solo variables CSS; no toca anillos de avatar). */

export const ADMIN_THEME_STORAGE_KEY = 'gopocket_admin_theme_v1';

/** Violeta unificado por defecto (similar al menú admin anterior). */
export const DEFAULT_ADMIN_PRIMARY_HEX = '#6d28d9';

type RGB = { r: number; g: number; b: number };

function clamp(n: number, a: number, b: number): number {
    return Math.max(a, Math.min(b, n));
}

export function parseHex(hex: string): RGB | null {
    const s = hex.trim().replace(/^#/, '');
    if (!/^[0-9a-f]{6}$/i.test(s)) return null;
    const n = parseInt(s, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function normalizeHexOrDefault(hex: string | null | undefined): string {
    const raw = typeof hex === 'string' ? hex.trim() : '';
    if (!raw) return DEFAULT_ADMIN_PRIMARY_HEX;
    return parseHex(raw) ? (raw.startsWith('#') ? raw : `#${raw}`) : DEFAULT_ADMIN_PRIMARY_HEX;
}

function toHex({ r, g, b }: RGB): string {
    return (
        '#' +
        [r, g, b]
            .map((x) => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0'))
            .join('')
    );
}

function mix(a: RGB, b: RGB, t: number): RGB {
    return {
        r: a.r * (1 - t) + b.r * t,
        g: a.g * (1 - t) + b.g * t,
        b: a.b * (1 - t) + b.b * t,
    };
}

const WHITE: RGB = { r: 255, g: 255, b: 255 };
const BLACK: RGB = { r: 0, g: 0, b: 0 };

/**
 * Genera variables CSS para acentos del admin (fondos claros derivados del primario).
 */
export function buildAdminThemeCssVars(primaryHex: string): Record<string, string> {
    const base = parseHex(primaryHex) ?? parseHex(DEFAULT_ADMIN_PRIMARY_HEX)!;
    const hover = mix(base, BLACK, 0.12);
    const soft = mix(base, WHITE, 0.88);
    const softer = mix(base, WHITE, 0.93);
    const border = mix(base, WHITE, 0.72);
    const borderLight = mix(base, WHITE, 0.82);
    const ink = mix(base, BLACK, 0.34);
    const text = mix(base, BLACK, 0.14);
    const ring = `rgb(${clamp(Math.round(base.r), 0, 255)} ${clamp(Math.round(base.g), 0, 255)} ${clamp(Math.round(base.b), 0, 255)} / 0.38)`;

    return {
        '--admin-p': toHex(base),
        '--admin-p-hover': toHex(hover),
        '--admin-p-soft': toHex(soft),
        '--admin-p-softer': toHex(softer),
        '--admin-p-border': toHex(border),
        '--admin-p-border-light': toHex(borderLight),
        '--admin-p-ink': toHex(ink),
        '--admin-p-text': toHex(text),
        '--admin-p-icon': toHex(base),
        '--admin-p-ring': ring,
    };
}

export function readStoredAdminPrimary(): string {
    if (typeof window === 'undefined') return DEFAULT_ADMIN_PRIMARY_HEX;
    try {
        const raw = window.localStorage.getItem(ADMIN_THEME_STORAGE_KEY);
        if (!raw) return DEFAULT_ADMIN_PRIMARY_HEX;
        const j = JSON.parse(raw) as { primary?: string };
        const p = typeof j.primary === 'string' ? j.primary.trim() : '';
        if (parseHex(p)) return p.startsWith('#') ? p : `#${p}`;
    } catch {
        /* ignore */
    }
    return DEFAULT_ADMIN_PRIMARY_HEX;
}

export function writeStoredAdminPrimary(hex: string): void {
    if (typeof window === 'undefined') return;
    const p = normalizeHexOrDefault(hex);
    window.localStorage.setItem(ADMIN_THEME_STORAGE_KEY, JSON.stringify({ primary: p }));
}

export function applyAdminThemeToDocument(primaryHex?: string): void {
    if (typeof document === 'undefined') return;
    const hex = primaryHex ?? readStoredAdminPrimary();
    const vars = buildAdminThemeCssVars(hex);
    for (const [k, v] of Object.entries(vars)) {
        document.documentElement.style.setProperty(k, v);
    }
}

/** Quita el color guardado y vuelve al violeta por defecto de plataforma. */
export function clearStoredAdminPrimary(): void {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(ADMIN_THEME_STORAGE_KEY);
    applyAdminThemeToDocument(DEFAULT_ADMIN_PRIMARY_HEX);
}

export function clearAdminThemeFromDocument(): void {
    applyAdminThemeToDocument(DEFAULT_ADMIN_PRIMARY_HEX);
}
