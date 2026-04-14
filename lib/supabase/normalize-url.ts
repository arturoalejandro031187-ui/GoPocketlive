/** Normaliza URL de Supabase para build/runtime (webpack solo inlinea acceso estático a env). */
export function normalizeSupabaseUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const upgraded = trimmed.replace(/^http:\/\//i, 'https://');
  if (/^https?:\/\//i.test(upgraded)) return upgraded;
  if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(upgraded)) return `https://${upgraded}`;
  return upgraded;
}
