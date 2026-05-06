'use client';

import { useEffect, useLayoutEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import { supabaseLive } from '@/lib/supabase/multi-client';
import type { PlatformAdminNavGate } from '@/components/admin/adminNavConfig';

export type { PlatformAdminNavGate };

/**
 * Perfil admin en Live, administrador global o permisos de empleado (`live_staff_menu_permissions`).
 */
export function usePlatformAdminMenuAccess(userId: string | null | undefined) {
    const [loading, setLoading] = useState(() => Boolean(userId));
    const [gate, setGate] = useState<PlatformAdminNavGate | null>(null);

    /** Antes del paint: evita un frame con userId ya definido pero loading false (carrera con guards cliente). */
    useLayoutEffect(() => {
        if (!userId) {
            setLoading(false);
            setGate(null);
            return;
        }
        setLoading(true);
    }, [userId]);

    useEffect(() => {
        if (!userId) {
            return;
        }
        let cancelled = false;
        (async () => {
            const [{ data: prof }, { data: adminRow }] = await Promise.all([
                supabaseLive.from('profiles').select('is_admin').eq('id', userId).maybeSingle(),
                supabaseLive.from('admin_users').select('user_id').eq('user_id', userId).maybeSingle(),
            ]);
            const legacy = Boolean((prof as { is_admin?: boolean } | null)?.is_admin || adminRow?.user_id);

            const { data: sess } = await supabase.auth.getSession();
            const tok = sess.session?.access_token;
            let isGlobalAdmin = false;
            let staffMenuKeys: string[] = [];
            let canManageStaff = false;
            if (tok) {
                try {
                    const r = await fetch('/api/admin/my-menu-access', {
                        headers: { authorization: `Bearer ${tok}` },
                    });
                    if (r.ok) {
                        const j = (await r.json()) as {
                            isGlobalAdmin?: boolean;
                            staffMenuKeys?: string[];
                            canManageStaff?: boolean;
                        };
                        isGlobalAdmin = Boolean(j.isGlobalAdmin);
                        staffMenuKeys = Array.isArray(j.staffMenuKeys) ? j.staffMenuKeys : [];
                        canManageStaff = Boolean(j.canManageStaff);
                    }
                } catch {
                    /* noop */
                }
            }

            const hasFullPlatformAdmin = legacy || isGlobalAdmin;

            if (!cancelled) {
                setGate({ hasFullPlatformAdmin, staffMenuKeys, canManageStaff, isGlobalAdmin });
                setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [userId]);

    const showAdminBlock = Boolean(gate && (gate.hasFullPlatformAdmin || gate.staffMenuKeys.length > 0));

    return { loading, gate, showAdminBlock };
}

/**
 * @deprecated Preferir `usePlatformAdminMenuAccess` cuando haga falta filtrar el menú.
 * True si el usuario debe ver el bloque “Admin” en el shell.
 */
export function useIsLiveAppAdmin(userId: string | null | undefined): boolean {
    return usePlatformAdminMenuAccess(userId).showAdminBlock;
}
