/** Perfil adjunto a mensajes de GET /api/chat (usuarios y negocio). */
export type LiveChatProfile = {
    id?: string;
    full_name?: string | null;
    nickname?: string | null;
    avatar_url?: string | null;
    store_logo_url?: string | null;
    is_business?: boolean;
} | null | undefined;

export function liveChatDisplayName(
    profile: LiveChatProfile,
    opts?: { anonymous?: string }
): string {
    const n = profile?.nickname?.trim() || profile?.full_name?.trim();
    return n || opts?.anonymous || 'Anónimo';
}

/** URL de imagen para avatar (negocio: logo de tienda). */
export function liveChatAvatarSrc(profile: LiveChatProfile): string | null {
    const u = profile?.store_logo_url || profile?.avatar_url;
    const s = typeof u === 'string' ? u.trim() : '';
    return s.length > 0 ? s : null;
}
