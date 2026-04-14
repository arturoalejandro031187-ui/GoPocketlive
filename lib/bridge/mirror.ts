import { getBridgeHeaders } from './security';
import { getGoPocketMarketplaceBaseUrl } from './gopocket';

/**
 * Mirroring hacia GoPocket (marketplace). Ver `lib/bridge/gopocket.ts`.
 */

export const MirrorBridge = {
    /**
     * Notifica el inicio o actualización de una sesión live.
     * GoPocket principal creará/actualizará un registro espejo con 'external_live_id'.
     */
    publishSession: async (session: {
        id: string;
        host_id: string;
        title: string;
        cover_url?: string;
        status: string;
        event_type: string;
    }) => {
        const payload = {
            ...session,
            mirror_token: 'gopocket-live-standalone-v1' // Identificador de origen
        };

        try {
            const res = await fetch(`${getGoPocketMarketplaceBaseUrl()}/api/bridge/mirror/session`, {
                method: 'POST',
                headers: getBridgeHeaders(payload),
                body: JSON.stringify(payload),
            });

            if (!res.ok) {
                console.warn('[MirrorBridge.publishSession] GoPocket respondió con error:', res.status);
            }
            return res.ok;
        } catch (error) {
            console.error('[MirrorBridge.publishSession] Error de comunicación:', error);
            return false;
        }
    },

    /**
     * Notifica el fin de una sesión para archivar el espejo.
     */
    endSession: async (sessionId: string) => {
        const payload = { id: sessionId, status: 'ended' };
        try {
            const res = await fetch(`${getGoPocketMarketplaceBaseUrl()}/api/bridge/mirror/session-ended`, {
                method: 'POST',
                headers: getBridgeHeaders(payload),
                body: JSON.stringify(payload),
            });
            return res.ok;
        } catch (error) {
            console.error('[MirrorBridge.endSession] Error:', error);
            return false;
        }
    },

    /**
     * Sincroniza el saldo local del proyecto Live con la Realidad Central (PocketCash).
     * Esto permite que las RLS y vistas del dashboard en el Standalone sean rápidos.
     */
    syncWalletBalance: async (userId: string, newBalance: number) => {
        try {
            const { supabaseAdminLive } = await import('@/lib/supabase/multi-client');
            const liveStore = supabaseAdminLive();

            // wallets.user_id → profiles(id): debe existir fila en profiles Live
            const { error: profileErr } = await liveStore.from('profiles').upsert(
                {
                    id: userId,
                    updated_at: new Date().toISOString(),
                },
                { onConflict: 'id' }
            );
            if (profileErr) {
                console.error('[MirrorBridge.syncWalletBalance] profiles upsert:', profileErr.message);
                return false;
            }

            const { error } = await liveStore
                .from('wallets')
                .upsert({
                    user_id: userId,
                    available_balance: Math.round(newBalance),
                    balance: Math.round(newBalance),
                    updated_at: new Date().toISOString(),
                }, { onConflict: 'user_id' });

            if (error) console.error('[MirrorBridge.syncWalletBalance] Error:', error.message);
            return !error;
        } catch (err) {
            console.error('[MirrorBridge.syncWalletBalance] Error fatal:', err);
            return false;
        }
    },
};
