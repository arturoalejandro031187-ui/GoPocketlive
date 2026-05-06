const ID_RE = /^[a-zA-Z0-9_-]{11}$/;

function normalizeHost(hostname: string): string {
  return hostname.replace(/^www\./i, '').toLowerCase();
}

/** Igual que `lib/utils/youtube.ts` del sitio: watch, youtu.be, shorts, live, m. */
export function extractYouTubeId(raw: string): string | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  if (ID_RE.test(s)) return s;

  let u: URL;
  try {
    u = new URL(s.includes('://') ? s : `https://${s}`);
  } catch {
    return null;
  }

  const host = normalizeHost(u.hostname);

  if (host === 'youtu.be') {
    const id = u.pathname.split('/').filter(Boolean)[0];
    return id && ID_RE.test(id) ? id : null;
  }

  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
    const v = u.searchParams.get('v');
    if (v && ID_RE.test(v)) return v;

    const parts = u.pathname.split('/').filter(Boolean);
    for (const seg of ['embed', 'v', 'shorts', 'live'] as const) {
      const i = parts.indexOf(seg);
      if (i >= 0 && parts[i + 1] && ID_RE.test(parts[i + 1])) {
        return parts[i + 1];
      }
    }
  }

  return null;
}

export function extractYouTubeIdsFromBody(body: string | null | undefined): string[] {
  const t = String(body ?? '');
  const urls = t.match(/https?:\/\/[^\s<>"']+/g) || [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const url of urls) {
    const id = extractYouTubeId(url);
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}
