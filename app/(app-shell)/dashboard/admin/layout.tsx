'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import { usePlatformAdminMenuAccess } from '@/lib/hooks/useIsLiveAppAdmin';
import { isPathAllowedForAdminGate } from '@/components/admin/adminNavConfig';

export default function AdminDashboardLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const [userId, setUserId] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            const { data } = await supabase.auth.getUser();
            if (!cancelled) setUserId(data.user?.id ?? null);
        })();
        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange((_e, session) => {
            setUserId(session?.user?.id ?? null);
        });
        return () => {
            cancelled = true;
            subscription.unsubscribe();
        };
    }, []);

    const { gate, showAdminBlock } = usePlatformAdminMenuAccess(userId);

    useEffect(() => {
        if (!pathname?.startsWith('/dashboard/admin')) return;
        if (!userId) return;
        // Importante: no decidir hasta tener `gate`. Si solo comprobamos `loading`, hay un frame donde
        // `userId` ya existe, `loading` sigue false y `gate` es null → showAdminBlock false y te expulsa a /dashboard.
        if (gate === null) return;
        if (!showAdminBlock) {
            router.replace('/dashboard');
            return;
        }
        if (!isPathAllowedForAdminGate(pathname, gate)) {
            router.replace('/dashboard/admin');
        }
    }, [pathname, router, showAdminBlock, userId, gate]);

    return <>{children}</>;
}
