'use client';

import { useEffect } from 'react';
import { supabase } from '@/lib/supabase/client';

/** Heartbeat vía API (actualiza `dm_user_presence.last_active_at` para que otros vean “en línea”). */
export function useDmPresenceHeartbeat(enabled: boolean, intervalMs = 45000) {
    useEffect(() => {
        if (!enabled) return;

        const ping = async () => {
            const { data } = await supabase.auth.getSession();
            const tok = data.session?.access_token;
            if (!tok) return;
            try {
                await fetch('/api/dm/presence', {
                    method: 'POST',
                    headers: { authorization: `Bearer ${tok}` },
                });
            } catch {
                /* noop */
            }
        };

        void ping();
        const t = setInterval(() => void ping(), intervalMs);

        const pingIfVisible = () => {
            if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
                void ping();
            }
        };
        document.addEventListener('visibilitychange', pingIfVisible);
        window.addEventListener('focus', pingIfVisible);

        return () => {
            clearInterval(t);
            document.removeEventListener('visibilitychange', pingIfVisible);
            window.removeEventListener('focus', pingIfVisible);
        };
    }, [enabled, intervalMs]);
}
