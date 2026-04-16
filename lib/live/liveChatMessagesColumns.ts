/**
 * Paridad de esquema: moderación (ocultar / soft delete) añade columnas opcionales.
 * Si PostgREST devuelve error de schema cache, reintentar sin esas columnas.
 */
export const LIVE_CHAT_SELECT_WITH_MODERATION =
    'id, session_id, user_id, message, content, metadata, created_at, business_profile_id, is_hidden, deleted_at';

export const LIVE_CHAT_SELECT_BASE =
    'id, session_id, user_id, message, content, metadata, created_at, business_profile_id';

export function isMissingChatModerationColumnsError(message: string | undefined): boolean {
    const m = message || '';
    return (
        /is_hidden|deleted_at/i.test(m) &&
        (/schema cache/i.test(m) || /Could not find the/i.test(m) || /does not exist/i.test(m))
    );
}
