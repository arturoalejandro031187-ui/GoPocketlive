/** Días naturales de gracia antes de borrar definitivamente canal/negocio y R2. */
export const SCHEDULED_DELETION_GRACE_DAYS = 7;

export function deletionDueDateFromNowIso(): string {
    const ms = SCHEDULED_DELETION_GRACE_DAYS * 24 * 60 * 60 * 1000;
    return new Date(Date.now() + ms).toISOString();
}
