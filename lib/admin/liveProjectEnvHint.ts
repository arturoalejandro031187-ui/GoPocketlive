/**
 * Host del proyecto Supabase al que apunta `supabaseAdminLive()` en el servidor (sin secretos).
 * Sirve para que el admin ejecute el SQL en el dashboard correcto.
 */
export function liveProjectEnvHint(): { live_supabase_host: string | null; live_config_mode: 'separate' | 'mono' } {
    const main = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const liveExplicit = (process.env.SUPABASE_URL_LIVE || process.env.NEXT_PUBLIC_SUPABASE_URL_LIVE || '').trim();
    const url = liveExplicit || main;
    const separate = Boolean(liveExplicit && main && liveExplicit !== main);
    if (!url) {
        return { live_supabase_host: null, live_config_mode: separate ? 'separate' : 'mono' };
    }
    try {
        const host = new URL(url).hostname;
        return { live_supabase_host: host || null, live_config_mode: separate ? 'separate' : 'mono' };
    } catch {
        return { live_supabase_host: null, live_config_mode: separate ? 'separate' : 'mono' };
    }
}
