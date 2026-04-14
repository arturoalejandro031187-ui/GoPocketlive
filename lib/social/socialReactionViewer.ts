/**
 * Identidad con la que el usuario reacciona: personal (null) o empresa (UUID).
 * Debe coincidir con `acting_business_profile_id` en GET /api/social/posts y con el body de POST /api/social/reactions.
 */
export function parseActingBusinessProfileIdFromSearchParams(searchParams: URLSearchParams): string | null {
    const raw = searchParams.get('acting_business_profile_id')?.trim() || '';
    if (!raw || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw)) {
        return null;
    }
    return raw.toLowerCase();
}

/** Fragmento de query para GET /api/social/posts (y similares) al ver el feed «como» empresa. */
export function actingBusinessQueryParam(actingBusinessProfileId: string | null | undefined): string {
    if (actingBusinessProfileId == null || String(actingBusinessProfileId).trim() === '') return '';
    const id = String(actingBusinessProfileId).trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return '';
    return `&acting_business_profile_id=${encodeURIComponent(id.toLowerCase())}`;
}

export function socialReactionMatchesViewer(
    r: { user_id?: unknown; business_profile_id?: unknown },
    viewerUserId: string | null,
    actingBusinessProfileId: string | null
): boolean {
    if (!viewerUserId || r == null || typeof r !== 'object') return false;
    if (String(r.user_id ?? '').toLowerCase() !== String(viewerUserId).toLowerCase()) return false;
    const bidRaw = r.business_profile_id;
    const bid =
        bidRaw != null && String(bidRaw).trim() !== '' ? String(bidRaw).toLowerCase() : null;
    if (actingBusinessProfileId) {
        return bid === actingBusinessProfileId;
    }
    return bid == null;
}
