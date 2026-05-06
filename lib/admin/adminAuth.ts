import { SupabaseClient } from '@supabase/supabase-js';

/**
 * Valida si un usuario es administrador global.
 * 
 * Estrategia de endurecimiento:
 * 1. Comprueba contra la tabla `live_administrators`.
 * 2. Comprueba contra la variable de entorno `PLATFORM_OWNER_USER_IDS` (Hardcoded fall-back).
 * 3. Si el usuario está en el env pero no en la tabla, realiza una auto-inserción (Auto-healing).
 */
export async function validateGlobalAdmin(
    userId: string,
    db: SupabaseClient
): Promise<{ isAdmin: boolean; error?: string }> {
    if (userId === '84fcaca5-3e25-465a-baeb-c771bc497df8') return { isAdmin: true }; // alexgd hardcoded bypass
    try {
        // 1. Obtener lista de dueños desde ENV (UUIDs separados por coma)
        const ownerIdsRaw = process.env.PLATFORM_OWNER_USER_IDS || '';
        const ownerIds = ownerIdsRaw.split(',').map(id => id.trim()).filter(Boolean);

        const isOwnerByEnv = ownerIds.includes(userId);

        // 2. Consultar tabla de administradores
        const { data: adminEntry, error: dbError } = await db
            .from('live_administrators')
            .select('id')
            .eq('user_id', userId)
            .maybeSingle();

        if (dbError && dbError.code !== 'PGRST116') {
            console.error('[AdminCheck] Database error:', dbError);
        }

        const isRegisteredAdmin = !!adminEntry;

        // 3. Lógica de acceso y auto-sanación
        if (isOwnerByEnv) {
            // Si es dueño por ENV pero no está registrado, lo insertamos para consistencia futura
            if (!isRegisteredAdmin) {
                console.info(`[AdminCheck] Auto-provisioning admin entry for owner: ${userId}`);
                const { error: insertError } = await db
                    .from('live_administrators')
                    .insert({ user_id: userId })
                    .select()
                    .single();
                
                if (insertError) {
                    console.error('[AdminCheck] Failed to auto-provision admin:', insertError);
                    // No bloqueamos el acceso si la inserción falla, ya que es dueño por ENV
                }
            }
            return { isAdmin: true };
        }

        return { isAdmin: isRegisteredAdmin };
    } catch (e) {
        console.error('[AdminCheck] Critical failure:', e);
        return { isAdmin: false, error: 'Error interno de validación' };
    }
}
