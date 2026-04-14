import type { SupabaseClient } from '@supabase/supabase-js';

export const NICKNAME_MIN = 3;
export const NICKNAME_MAX = 32;
export const NAME_FIELD_MAX = 80;
export const FULL_NAME_MAX = 200;

/** Tiempo mínimo entre dos cambios de apodo distintos (ms). */
export const NICKNAME_CHANGE_COOLDOWN_MS = 15 * 24 * 60 * 60 * 1000;

const RESERVED_NICKS = new Set(
    ['admin', 'administrator', 'gopocket', 'gopocketlive', 'support', 'soporte', 'system', 'root', 'null', 'undefined', 'usuario', 'user', 'official', 'staff', 'moderador', 'mod']
);

/** Cadena trivial tipo "aaaaaaa…" (spam / prueba) */
export function isTrivialRepeatedString(s: string, minLen = 8): boolean {
    const t = s.trim();
    if (t.length < minLen) return false;
    const lower = t.toLowerCase();
    const first = lower[0];
    let same = 0;
    for (const ch of lower) {
        if (ch === first) same++;
    }
    return same / lower.length >= 0.88;
}

/** Nickname canónico en BD: sin @, minúsculas, solo a-z 0-9 _ */
export function normalizeNicknameForStorage(raw: string): string {
    let s = (raw || '').trim().replace(/^@+/g, '').toLowerCase();
    s = s.replace(/[^a-z0-9_]/g, '');
    return s.slice(0, NICKNAME_MAX);
}

export function validateNicknameFormat(normalized: string): { ok: true } | { ok: false; error: string } {
    if (!normalized) {
        return { ok: false, error: 'El apodo no puede estar vacío.' };
    }
    if (normalized.length < NICKNAME_MIN) {
        return { ok: false, error: `El apodo debe tener al menos ${NICKNAME_MIN} caracteres.` };
    }
    if (normalized.length > NICKNAME_MAX) {
        return { ok: false, error: `El apodo no puede superar ${NICKNAME_MAX} caracteres.` };
    }
    if (RESERVED_NICKS.has(normalized)) {
        return { ok: false, error: 'Ese apodo está reservado. Elige otro.' };
    }
    if (isTrivialRepeatedString(normalized, 6)) {
        return { ok: false, error: 'El apodo no puede ser casi todo el mismo carácter.' };
    }
    return { ok: true };
}

export function sanitizePersonName(raw: unknown, max = NAME_FIELD_MAX): string {
    if (raw == null) return '';
    return String(raw)
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, max);
}

export function validatePersonNamePart(value: string, label: string): { ok: true; value: string } | { ok: false; error: string } {
    const v = sanitizePersonName(value, NAME_FIELD_MAX);
    if (v.length > 0 && isTrivialRepeatedString(v, 12)) {
        return { ok: false, error: `${label} no puede ser texto trivial repetido.` };
    }
    return { ok: true, value: v };
}

/** true = libre para este usuario (no lo usa otro perfil) */
export async function isNicknameAvailable(
    admin: SupabaseClient,
    candidate: string,
    userId: string
): Promise<boolean> {
    const { data: a } = await admin.from('profiles').select('id').ilike('nickname', candidate).neq('id', userId).maybeSingle();
    if (a) return false;
    const { data: b } = await admin.from('profiles').select('id').ilike('nickname', `@${candidate}`).neq('id', userId).maybeSingle();
    return !b;
}
