const KEY = 'gp_community_recent_v1';
const MAX = 12;

export type RecentCommunity = { id: string; name: string; cover_url: string | null; at: number };

function read(): RecentCommunity[] {
    if (typeof window === 'undefined') return [];
    try {
        const raw = localStorage.getItem(KEY);
        if (!raw) return [];
        const arr = JSON.parse(raw) as RecentCommunity[];
        return Array.isArray(arr) ? arr : [];
    } catch {
        return [];
    }
}

function write(list: RecentCommunity[]) {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
    } catch {
        /* noop */
    }
}

/** Registrar visita al abrir una comunidad (todas las cuentas). */
export function recordCommunityVisit(c: { id: string; name: string; cover_url?: string | null }) {
    const list = read().filter((x) => x.id !== c.id);
    list.unshift({
        id: c.id,
        name: c.name,
        cover_url: c.cover_url ?? null,
        at: Date.now(),
    });
    write(list);
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('gp_community_visit'));
    }
}

export function getRecentCommunities(): RecentCommunity[] {
    return read()
        .sort((a, b) => b.at - a.at)
        .slice(0, MAX);
}
