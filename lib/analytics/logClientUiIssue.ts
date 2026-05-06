'use client';

type UiIssuePayload = {
    eventType: string;
    pagePath?: string;
    details?: string;
};

/**
 * Telemetría best-effort de fallos de UI en cliente.
 * Nunca debe romper el flujo principal ni bloquear interacción.
 */
export function logClientUiIssue(payload: UiIssuePayload) {
    if (typeof window === 'undefined') return;
    const pagePath = payload.pagePath || window.location.pathname || '/';
    const pageUrl = window.location.href || '';
    const details = (payload.details || '').slice(0, 180);
    const body = JSON.stringify({
        event_type: payload.eventType || 'ui_issue',
        page_path: pagePath,
        page_url: pageUrl,
        referrer_url: document.referrer || '',
        session_id: '',
        details,
    });
    try {
        if (navigator.sendBeacon) {
            navigator.sendBeacon('/api/analytics/page-event', new Blob([body], { type: 'application/json' }));
            return;
        }
    } catch {
        /* noop */
    }
    void fetch('/api/analytics/page-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
    }).catch(() => {
        /* noop */
    });
}
