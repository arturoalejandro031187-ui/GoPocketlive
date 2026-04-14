'use client';

import { useEffect } from 'react';
import { supabase } from '@/lib/supabase/client';

/** Heartbeat vía API (service_role escribe dm_user_presence). */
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
        return () => clearInterval(t);
    }, [enabled, intervalMs]);
}
