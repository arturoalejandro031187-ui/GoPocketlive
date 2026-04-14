/** Máximo 1 cambio de nombre comercial cada 30 días */
export const BUSINESS_NAME_CHANGE_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;
/** Máximo 1 cambio de @handle cada 15 días */
export const BUSINESS_HANDLE_CHANGE_COOLDOWN_MS = 15 * 24 * 60 * 60 * 1000;

export function businessCooldownAllowsChange(changedAt: string | null | undefined, cooldownMs: number): boolean {
    if (changedAt == null || String(changedAt).trim() === '') return true;
    const t = new Date(changedAt).getTime();
    if (!Number.isFinite(t)) return true;
    return Date.now() - t >= cooldownMs;
}

export function nextBusinessChangeLabel(changedAt: string, cooldownMs: number): string {
    const t = new Date(changedAt).getTime();
    if (!Number.isFinite(t)) return '';
    const when = new Date(t + cooldownMs);
    return when.toLocaleDateString('es-MX', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}
