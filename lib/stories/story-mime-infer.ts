const EXT_TO_VIDEO: Record<string, string> = {
    '.mp4': 'video/mp4',
    '.m4v': 'video/mp4',
    '.mov': 'video/quicktime',
    '.webm': 'video/webm',
    '.3gp': 'video/3gpp',
    '.3gpp': 'video/3gpp',
};

const EXT_TO_IMAGE: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.heic': 'image/heic',
    '.heif': 'image/heif',
};

/**
 * Móviles a veces envían type vacío o application/octet-stream; inferir por extensión.
 */
export function inferStoryMimeType(file: { type: string; name: string }): string {
    const t = (file.type || '').trim();
    if (t && t !== 'application/octet-stream') return t;
    const lower = (file.name || '').toLowerCase();
    const dot = lower.lastIndexOf('.');
    const ext = dot >= 0 ? lower.slice(dot) : '';
    return EXT_TO_VIDEO[ext] || EXT_TO_IMAGE[ext] || t;
}
