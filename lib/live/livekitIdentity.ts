const UUID_CORE = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

/**
 * Identidad LiveKit del host en `/api/live/token`.
 * Debe coincidir con el JWT del anfitrión para que `publishData({ destinationIdentities })` llegue.
 */
export function liveKitHostIdentityForRoom(hostUserId: string, roomSessionId: string): string {
    const shortRoom = roomSessionId.slice(-8);
    return `${hostUserId}-${shortRoom}`;
}

/**
 * Obtiene el UUID de perfil desde identidades LiveKit (`viewer-…`, host con sufijo de sala, `cam2-…`).
 */
export function extractProfileUserIdFromLiveKitIdentity(identity: string | undefined | null): string | null {
    if (!identity || typeof identity !== 'string') return null;

    const standalone = new RegExp(`^(${UUID_CORE})$`, 'i');
    const m0 = identity.match(standalone);
    if (m0) return m0[1].toLowerCase();

    if (identity.startsWith('viewer-')) {
        const m = identity.slice('viewer-'.length).match(new RegExp(`^(${UUID_CORE})-`, 'i'));
        if (m) return m[1].toLowerCase();
    }

    const hostOrSuffix = identity.match(new RegExp(`^(${UUID_CORE})-`, 'i'));
    if (hostOrSuffix) return hostOrSuffix[1].toLowerCase();

    if (identity.startsWith('cam2-')) {
        const m = identity.slice('cam2-'.length).match(new RegExp(`^(${UUID_CORE})-`, 'i'));
        if (m) return m[1].toLowerCase();
    }

    return null;
}
