/**
 * Identidad activa «comentar como canal» (creator_channels).
 * Se activa al visitar la página pública de tu propio canal; se limpia al cambiar
 * de perfil personal/empresa en el switcher lateral.
 */
export const GP_ACTIVE_CREATOR_CHANNEL_KEY = 'gp_active_creator_channel_v1';

export type ActingCreatorChannel = {
    id: string;
    /** Perfil dueño — URL `/canal/[owner_id]` */
    owner_id: string;
    display_name: string | null;
    avatar_url: string | null;
    slug?: string | null;
};

function readLs(key: string): string | null {
    if (typeof window === 'undefined') return null;
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

function writeLs(key: string, value: string | null) {
    if (typeof window === 'undefined') return;
    try {
        if (value == null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
    } catch {
        /* ignore */
    }
}

export function readActingCreatorChannel(): ActingCreatorChannel | null {
    const raw = readLs(GP_ACTIVE_CREATOR_CHANNEL_KEY);
    if (!raw) return null;
    try {
        const j = JSON.parse(raw) as Record<string, unknown>;
        const id = typeof j.id === 'string' ? j.id.trim() : '';
        const owner_id = typeof j.owner_id === 'string' ? j.owner_id.trim() : '';
        if (!id || !owner_id) return null;
        return {
            id,
            owner_id,
            display_name: typeof j.display_name === 'string' ? j.display_name : null,
            avatar_url: typeof j.avatar_url === 'string' ? j.avatar_url : null,
            slug: typeof j.slug === 'string' ? j.slug : null,
        };
    } catch {
        return null;
    }
}

export function setActingCreatorChannel(ch: ActingCreatorChannel | null) {
    if (!ch) {
        writeLs(GP_ACTIVE_CREATOR_CHANNEL_KEY, null);
    } else {
        writeLs(
            GP_ACTIVE_CREATOR_CHANNEL_KEY,
            JSON.stringify({
                id: ch.id,
                owner_id: ch.owner_id,
                display_name: ch.display_name,
                avatar_url: ch.avatar_url,
                slug: ch.slug ?? null,
            }),
        );
    }
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('gp-channel-acting-change'));
    }
}

export function clearActingCreatorChannel() {
    setActingCreatorChannel(null);
}
