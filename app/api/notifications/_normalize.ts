/** Normaliza filas de `notifications` (esquema puede variar entre entornos). */
export function normalizeNotificationRow(raw: Record<string, unknown>) {
  // Solo cuenta como leído si el flag es explícitamente true (null/undefined → no leído, para badge y paneles)
  const isRead = raw.is_read === true || raw.read === true;

  const body =
    (typeof raw.body === 'string' && raw.body) ||
    (typeof raw.message === 'string' && raw.message) ||
    null;

  const link_to =
    (typeof raw.link_to === 'string' && raw.link_to) ||
    (typeof raw.link === 'string' && raw.link) ||
    null;

  const kind =
    (typeof raw.kind === 'string' && raw.kind) ||
    (typeof raw.type === 'string' && raw.type) ||
    null;

  let dataObj: Record<string, unknown> = {};
  const rawData = raw.data;
  if (rawData && typeof rawData === 'object' && !Array.isArray(rawData)) {
    dataObj = rawData as Record<string, unknown>;
  } else if (typeof rawData === 'string' && rawData.trim()) {
    try {
      const parsed = JSON.parse(rawData) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) dataObj = parsed as Record<string, unknown>;
    } catch {
      /* vacío */
    }
  }

  return {
    id: String(raw.id),
    title: (typeof raw.title === 'string' && raw.title) || null,
    body,
    type: (typeof raw.type === 'string' && raw.type) || kind,
    kind,
    link_to,
    data: dataObj,
    is_read: isRead,
    created_at: (typeof raw.created_at === 'string' && raw.created_at) || null,
  };
}
