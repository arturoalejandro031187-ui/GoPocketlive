/**
 * Claves que no deben exponerse en la vista pública de perfil (API / página).
 * Auth puede tenerlas; el resolver las quita antes de devolver JSON al cliente.
 */
const STRIP_FROM_PUBLIC_PROFILE = new Set([
    'email',
    'clabe',
    'rfc',
    'bank_name',
    'bank_holder_name',
    'address_street',
    'address_number',
    'address_neighborhood',
    'address_references',
    'address_cross_streets',
    'ine_front_url',
    'ine_back_url',
    'profile_verified_at',
    'profile_verified_by',
    'content_creator_badge_at',
    'content_creator_badge_by',
    'creator_application_status',
    'creator_application_submitted_at',
    'creator_application_admin_note',
]);

/**
 * Copia superficial de una fila `profiles` de Auth lista para perfil público.
 */
export function sanitizeProfileRowForPublicApi(row: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
    if (!row || typeof row !== 'object') return null;
    const o: Record<string, unknown> = { ...row };
    for (const k of STRIP_FROM_PUBLIC_PROFILE) {
        delete o[k];
    }
    return o;
}
