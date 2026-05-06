'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';

function getSessionId(): string {
    if (typeof window === 'undefined') return '';
    const key = 'gp_analytics_sid';
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const generated = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(key, generated);
    return generated;
}

export function TrafficTracker() {
    const pathname = usePathname();
    const params = useSearchParams();
    const [token, setToken] = useState<string | null>(null);
    const lastEventKey = useRef('');
    const url = useMemo(() => {
        const qs = params?.toString() || '';
        return qs ? `${pathname}?${qs}` : pathname;
    }, [pathname, params]);

    useEffect(() => {
        let cancelled = false;
        void supabase.auth.getSession().then(({ data }) => {
            if (!cancelled) setToken(data.session?.access_token || null);
        });
        const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
            setToken(session?.access_token || null);
        });
        return () => {
            cancelled = true;
            sub.subscription.unsubscribe();
        };
    }, []);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        if (!pathname) return;
        const eventKey = `${pathname}|${params?.toString() || ''}`;
        if (eventKey === lastEventKey.current) return;
        lastEventKey.current = eventKey;

        const payload = {
            event_type: 'page_view',
            page_path: pathname,
            page_url: window.location.href,
            referrer_url: document.referrer || null,
            session_id: getSessionId(),
        };

        void fetch('/api/analytics/page-event', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(token ? { authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify(payload),
            keepalive: true,
        }).catch(() => {});
    }, [pathname, params, token, url]);

    return null;
}
