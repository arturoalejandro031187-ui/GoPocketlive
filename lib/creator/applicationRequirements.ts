import { hasValidRfcShape } from '@/lib/creator/taxRates';

export type ProfileLike = {
    first_name?: string | null;
    last_name?: string | null;
    nickname?: string | null;
    birth_date?: string | null;
    phone?: string | null;
    bio?: string | null;
    bank_name?: string | null;
    clabe?: string | null;
    bank_holder_name?: string | null;
    rfc?: string | null;
    address_street?: string | null;
    address_number?: string | null;
    address_city?: string | null;
    address_state?: string | null;
    ine_front_url?: string | null;
    ine_back_url?: string | null;
    creator_contract_url?: string | null;
    creator_application_status?: string | null;
};

function ageFromBirthDate(iso: string | null | undefined): number | null {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    const t = new Date();
    let age = t.getFullYear() - d.getFullYear();
    const m = t.getMonth() - d.getMonth();
    if (m < 0 || (m === 0 && t.getDate() < d.getDate())) age--;
    return age;
}

export function isAdultFromBirthDate(birth_date: string | null | undefined): boolean {
    const a = ageFromBirthDate(birth_date);
    return a !== null && a >= 18;
}

function norm(s: string | null | undefined) {
    return String(s || '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');
}

/**
 * Solo cuenta como INE subida por la app una URL de nuestra subida (`.../ine/...` en R2).
 * Evita marcar ✓ si en `ine_*` quedó otra cosa (avatar, portada, enlace suelto, "http...", etc.).
 */
export function isStoredIneImageUrl(raw: string | null | undefined): boolean {
    const s = String(raw || '').trim();
    if (!s) return false;
    try {
        const u = new URL(s);
        if (!/^https?:$/i.test(u.protocol)) return false;
        const path = u.pathname.replace(/\/+/g, '/').toLowerCase();
        return path.includes('/ine/');
    } catch {
        return false;
    }
}

/**
 * Compara titular bancario con nombre del perfil (flexible).
 */
export function bankHolderMatchesProfile(p: ProfileLike): boolean {
    const holder = norm(p.bank_holder_name);
    if (!holder) return false;
    const full = norm([p.first_name, p.last_name].filter(Boolean).join(' '));
    const fn = norm(p.first_name);
    const ln = norm(p.last_name);
    if (full && (holder === full || holder.includes(full) || full.includes(holder))) return true;
    if (fn && ln && holder.includes(fn) && holder.includes(ln)) return true;
    return false;
}

export type RequirementCheck = { ok: boolean; label: string };

export function evaluateCreatorRequirements(p: ProfileLike): { checks: RequirementCheck[]; allOk: boolean } {
    const checks: RequirementCheck[] = [
        {
            ok: isAdultFromBirthDate(p.birth_date),
            label: 'Ser mayor de edad (18+) — fecha de nacimiento registrada',
        },
        {
            ok: isStoredIneImageUrl(p.ine_front_url),
            label: 'INE (frente) subida desde este formulario',
        },
        {
            ok: isStoredIneImageUrl(p.ine_back_url),
            label: 'INE (reverso) subida desde este formulario',
        },
        {
            ok: Boolean((p.bank_name || '').trim() && (p.clabe || '').trim().replace(/\D/g, '').length >= 18),
            label: 'Datos bancarios: banco y CLABE (18 dígitos)',
        },
        {
            ok: bankHolderMatchesProfile(p),
            label: 'Titular de la cuenta coincide con tu nombre en el perfil (como en el INE)',
        },
        {
            ok: Boolean((p.first_name || '').trim() && (p.last_name || '').trim() && (p.nickname || '').trim()),
            label: 'Nombre, apellidos y apodo completos',
        },
        {
            ok: Boolean((p.phone || '').trim()),
            label: 'Teléfono de contacto',
        },
        {
            ok: Boolean((p.bio || '').trim().length >= 10),
            label: 'Biografía breve (mín. 10 caracteres)',
        },
        {
            ok: Boolean(
                (p.address_street || '').trim() &&
                    (p.address_number || '').trim() &&
                    (p.address_city || '').trim() &&
                    (p.address_state || '').trim()
            ),
            label: 'Dirección: calle, número, ciudad y estado',
        },
        {
            ok: Boolean((p.creator_contract_url || '').trim()),
            label: 'Contrato de Prestación de Servicios firmado (PDF) subido',
        },
    ];

    return { checks, allOk: checks.every((c) => c.ok) };
}

export function canSubmitCreatorApplication(
    p: ProfileLike,
    status: string | null | undefined
): { ok: boolean; reason?: string } {
    const st = (status || 'none').toLowerCase();
    if (st === 'pending') return { ok: false, reason: 'Ya tienes una solicitud en revisión.' };
    if (st === 'approved') return { ok: false, reason: 'Ya eres creador verificado por la plataforma.' };
    const { allOk, checks } = evaluateCreatorRequirements(p);
    if (!allOk) {
        const missing = checks.filter((c) => !c.ok).map((c) => c.label);
        return { ok: false, reason: `Faltan requisitos: ${missing.slice(0, 3).join('; ')}${missing.length > 3 ? '…' : ''}` };
    }
    return { ok: true };
}
