/**
 * Las claves anon y service_role de Supabase son JWT (3 segmentos separados por puntos).
 * Errores típicos en Vercel: comillas alrededor del valor, salto de línea, o copia truncada.
 */
export function sanitizeSupabaseServiceRoleKey(raw: string | undefined, label: string): string {
    if (!raw || typeof raw !== 'string') return '';
    let s = raw.trim();
    if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
        s = s.slice(1, -1).trim();
    }
    if (s.startsWith('sb_')) {
        // Formato moderno de Supabase (ej: sb_secret_xyz) no usa puntos.
        return s;
    }

    const parts = s.split('.');
    if (s.length > 0 && parts.length !== 3) {
        throw new Error(
            `${label}: la clave service_role no tiene formato JWT válido ni el formato nuevo (sb_xyz). ` +
                'Revisa en Vercel que SUPABASE_SERVICE_ROLE_KEY (o *_LIVE) esté completa, sin comillas extra ni cortes al pegar.'
        );
    }
    return s;
}
