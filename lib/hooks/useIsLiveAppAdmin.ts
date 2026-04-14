'use client';

import { useEffect, useState } from 'react';
import { supabaseLive } from '@/lib/supabase/multi-client';

/**
 * Misma lógica que AppShell y requireAdminForLiveData (vista cliente):
 * admin si profiles.is_admin en Live o fila en admin_users (Live).
 */
export function useIsLiveAppAdmin(userId: string | null | undefined): boolean {
    const [admin, setAdmin] = useState(false);

    useEffect(() => {
        if (!userId) {
            setAdmin(false);
            return;
        }
        let cancelled = false;
        (async () => {
            const [{ data: prof }, { data: adminRow }] = await Promise.all([
                supabaseLive.from('profiles').select('is_admin').eq('id', userId).maybeSingle(),
                supabaseLive.from('admin_users').select('user_id').eq('user_id', userId).maybeSingle(),
            ]);
            if (!cancelled) {
                setAdmin(Boolean((prof as { is_admin?: boolean } | null)?.is_admin || adminRow?.user_id));
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [userId]);

    return admin;
}
