/**
 * Nombres que no deben mostrarse como “nombre real” en perfil público ni bloquear
 * el merge de filas (p. ej. default de ensure-profile o placeholders).
 */
const TRIVIAL_PUBLIC_NAME = new Set(
    [
        'usuario',
        'usuaria',
        'user',
        'users',
        'usuário',
        'sin nombre',
        'sin nombre aún',
        'sinnombre',
        'anonymous',
        'anonimo',
        'anónimo',
        'n/a',
        'na',
        'noname',
        'no name',
        'desconocido',
        'unknown',
        'invitado',
        'guest',
        'test',
        'testing',
        'xxx',
        '—',
        '-',
    ].map((s) => s.toLowerCase())
);

export function isTrivialPublicDisplayName(raw: unknown): boolean {
    if (raw == null) return true;
    const s = String(raw).trim().toLowerCase().replace(/\s+/g, ' ');
    if (!s) return true;
    if (TRIVIAL_PUBLIC_NAME.has(s)) return true;
    return false;
}

/** Una sola palabra todo minúsculas tipo usuario de red; no la usamos como “nombre legal” en cabecera. */
function isHandleLikeSingleToken(s: string): boolean {
    const t = s.trim();
    if (!t || t.includes(' ')) return false;
    if (t.length < 4) return false;
    if (t !== t.toLowerCase()) return false;
    return /^[a-z0-9._-]+$/.test(t);
}

/**
 * Título del perfil: prioridad nombre y apellido(s) — columnas o full_name con varias palabras;
 * no sustituir por un handle duplicado del nickname. Último recurso: @ / apodo o “Usuario”.
 */
export function publicProfileHeadlineName(p: {
    first_name?: string | null;
    last_name?: string | null;
    full_name?: string | null;
    nickname?: string | null;
} | null | undefined): string {
    if (!p) return 'Usuario';
    const fn = String(p.first_name || '').trim();
    const ln = String(p.last_name || '').trim();
    const rawFull = String(p.full_name || '').trim();
    const fromFull = isTrivialPublicDisplayName(rawFull) ? '' : rawFull;
    const fullWords = fromFull ? fromFull.split(/\s+/).filter(Boolean) : [];

    const nick = String(p.nickname || '')
        .replace(/^@+/g, '')
        .trim();
    const nickNorm = nick.toLowerCase();

    // 1) Nombre y apellido en columnas (o más de un nombre/apellido si vienen en first/last)
    if (fn && ln) return `${fn} ${ln}`;

    // 2) full_name con al menos dos palabras → nombre(s) y apellido(s) en un solo campo
    if (fullWords.length >= 2) return fromFull;

    // 3) Solo un nombre o solo apellido en columnas
    if (fn || ln) return fn || ln;

    // 4) full_name una sola palabra: usar si no es el mismo handle que el nick ni parece usuario tipo red
    if (fromFull && fullWords.length === 1) {
        const w = fullWords[0];
        const wNorm = w.toLowerCase();
        if (wNorm !== nickNorm && !isHandleLikeSingleToken(w)) return w;
    }

    if (nick) return nick;
    return 'Usuario';
}
