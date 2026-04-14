export function dmSenderLabel(sender: {
    full_name?: string | null;
    nickname?: string | null;
} | null | undefined): string {
    if (!sender) return 'Usuario';
    const n = sender.full_name?.trim() || sender.nickname?.replace(/^@/, '').trim();
    return n || 'Usuario';
}

export function formatDmTime(iso: string | null | undefined): string {
    if (!iso) return '';
    const d = new Date(iso);
    const now = new Date();
    const sameDay =
        d.getDate() === now.getDate() &&
        d.getMonth() === now.getMonth() &&
        d.getFullYear() === now.getFullYear();
    if (sameDay) {
        return d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
    }
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const isYest =
        d.getDate() === yesterday.getDate() &&
        d.getMonth() === yesterday.getMonth() &&
        d.getFullYear() === yesterday.getFullYear();
    if (isYest) return 'Ayer';
    return d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
}
