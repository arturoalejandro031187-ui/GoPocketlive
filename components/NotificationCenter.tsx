'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { supabase } from '@/lib/supabase/client';
import { getNotificationLink } from '@/lib/notifications/getNotificationLink';
import { notificationAvatarAbsoluteUrl } from '@/lib/notifications/notificationAvatarUrl';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';

export type NotificationRow = {
  id: string;
  title?: string | null;
  body?: string | null;
  type?: string | null;
  kind?: string | null;
  link_to?: string | null;
  data?: Record<string, unknown> | null;
  is_read?: boolean | null;
  created_at?: string | null;
};

function formatTime(input: string | null | undefined) {
  if (!input) return '';
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffMins < 1) return 'Ahora';
  if (diffMins < 60) return `Hace ${diffMins} min`;
  if (diffHours < 24) return `Hace ${diffHours} h`;
  if (diffDays < 7) return diffDays === 1 ? 'Hace 1 día' : `Hace ${diffDays} días`;
  return d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
}

function kind(row: NotificationRow) {
  const fromData = String((row?.data as Record<string, unknown> | null)?.kind ?? '').trim().toLowerCase();
  if (fromData) return fromData;
  const rowKind = String(row?.kind ?? '').trim().toLowerCase();
  if (rowKind) return rowKind;
  const typ = String(row?.type ?? '').trim().toLowerCase();
  if (typ && typ !== 'notification') return typ;
  return typ;
}

function icon(k: string) {
  if (['admin_new_registration'].includes(k)) return '🆕';
  if (['new_sale', 'sale_paid'].includes(k)) return '💰';
  if (['payment_approved', 'order_completed'].includes(k)) return '✅';
  if (k === 'payment_rejected') return '⚠️';
  if (['order_shipped', 'order_message', 'order_status'].includes(k)) return '📦';
  if (['listing_question', 'listing_answer', 'gomart_listing_question', 'gomart_listing_answer'].includes(k))
    return '💬';
  if (['support_message', 'support_reply', 'support_new_message'].includes(k)) return '🆘';
  if (['auction_won', 'auction_ended', 'outbid', 'bid_received', 'bid_placed'].includes(k)) return '🔨';
  if (['social_follow'].includes(k)) return '👤';
  if (['social_post_like', 'social_comment_like'].includes(k)) return '❤️';
  if (['community_join_request'].includes(k)) return '🏘️';
  if (['social_post_comment', 'social_thread_activity'].includes(k)) return '💬';
  if (['dm_new_message'].includes(k)) return '✉️';
  if (['gift_received', 'gifts_ready_withdraw'].includes(k)) return '🎁';
  if (['live_started', 'live_notification'].includes(k)) return '🔴';
  if (['wallet_gocoins_success'].includes(k)) return '🪙';
  if (['ads_campaign_published', 'ads_campaign_engagement', 'ads_campaign_ended'].includes(k)) return '📣';
  return '🔔';
}

function styleByType(k: string) {
  if (['admin_new_registration'].includes(k)) return 'bg-indigo-50 border-indigo-200 hover:bg-indigo-100 text-indigo-900';
  if (['new_sale', 'sale_paid'].includes(k)) return 'bg-green-50 border-green-200 hover:bg-green-100 text-green-900';
  if (['payment_approved', 'order_completed'].includes(k)) return 'bg-blue-50 border-blue-200 hover:bg-blue-100 text-blue-900';
  if (k === 'payment_rejected') return 'bg-red-50 border-red-200 hover:bg-red-100 text-red-900';
  if (['order_shipped', 'order_message', 'order_status'].includes(k)) return 'bg-purple-50 border-purple-200 hover:bg-purple-100 text-purple-900';
  if (['community_join_request'].includes(k))
    return 'bg-violet-50 border-violet-200 hover:bg-violet-100 text-violet-900';
  if (['listing_question', 'listing_answer', 'gomart_listing_question', 'gomart_listing_answer'].includes(k))
    return 'bg-pink-50 border-pink-200 hover:bg-pink-100 text-pink-900';
  if (['auction_won', 'auction_ended', 'outbid', 'bid_received', 'bid_placed'].includes(k)) return 'bg-amber-50 border-amber-200 hover:bg-amber-100 text-amber-900';
  return 'bg-gray-50 border-gray-200 hover:bg-gray-100 text-gray-900';
}

type Props = {
  /** Ocultar en ciertas rutas (ej. /admin) */
  hide?: boolean;
  /** Si el padre ya tiene userId (ej. AccountTopMenu), pasarlo para mostrar la campanita de inmediato */
  userId?: string | null;
  /** Si hay un perfil de negocio activo, mostrar sus notificaciones independientes */
  businessProfileId?: string | null;
  /** Panel del desplegable: en barra lateral estrecha suele ir mejor `left` */
  dropdownAlign?: 'left' | 'right';
  /** Clases extra en el botón campana (p. ej. fondo en header móvil) */
  triggerClassName?: string;
};

export function NotificationCenter({
  hide = false,
  userId: userIdProp,
  businessProfileId,
  dropdownAlign = 'right',
  triggerClassName = '',
}: Props) {
  const panelTitleId = useId();
  const [open, setOpen] = useState(false);
  const [userIdLocal, setUserIdLocal] = useState<string | null>(null);
  const userId = userIdProp ?? userIdLocal;
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  /** Panel en document.body (fixed): evita overflow:hidden del sidebar / stacking contexts. */
  const [panelPos, setPanelPos] = useState<{ top: number; left: number; width: number } | null>(null);

  const fetchWithTimeout = useCallback(
    async (input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 30000): Promise<Response> => {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await fetch(input, { ...init, signal: controller.signal });
      } finally {
        window.clearTimeout(timer);
      }
    },
    [],
  );

  const measurePanelPosition = useCallback(() => {
    const trigger = wrapperRef.current;
    if (!trigger || typeof window === 'undefined') return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const width = Math.min(384, Math.max(280, vw - 16));
    const gap = 8;
    let left: number;
    if (dropdownAlign === 'left') {
      left = rect.left;
      left = Math.min(left, vw - width - 8);
      left = Math.max(8, left);
    } else {
      left = rect.right - width;
      left = Math.max(8, left);
      left = Math.min(left, vw - width - 8);
    }
    const top = rect.bottom + gap;
    setPanelPos({ top: Math.max(8, top), left, width });
  }, [dropdownAlign]);

  const load = useCallback(async (uid: string) => {
    try {
      setLoading(true);
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) {
        setRows([]);
        setUnreadCount(0);
        return;
      }
        const endpoint = businessProfileId 
          ? `/api/business-profiles/${businessProfileId}/notifications?limit=30&_t=${Date.now()}`
          : `/api/notifications/list?limit=30&_t=${Date.now()}`;

      const res = await fetchWithTimeout(endpoint, {
        headers: { authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setRows([]);
        setUnreadCount(0);
        return;
      }
      const list = (json?.rows ?? []) as NotificationRow[];
      // Solo contar explícitamente false como no leído — null/undefined = ya leído
      const unreadInList = list.filter((r) => r.is_read === false);
      const apiCount = Number(json?.unread_count ?? 0);
      setRows(list);
      setUnreadCount(Math.max(unreadInList.length, apiCount));
    } catch {
      setRows([]);
      setUnreadCount(0);
    } finally {
      setLoading(false);
    }
  }, [businessProfileId, fetchWithTimeout]);

  useEffect(() => {
    if (userIdProp) {
      setLoading(true);
      void load(userIdProp);
      return;
    }
    const boot = async () => {
      try {
        const { data } = await supabase.auth.getUser();
        const uid = data.user?.id ?? null;
        setUserIdLocal(uid ?? null);
        if (uid) {
          void load(uid);
        } else {
          setRows([]);
          setUnreadCount(0);
          setLoading(false);
        }
      } catch {
        setLoading(false);
      }
    };
    void boot();
  }, [load, userIdProp]);

  // Realtime subscription with error handling and logging
  useEffect(() => {
    if (!userId) return;

    // Log for debugging
    // console.log(`[NotificationCenter] Subscribing to notifications for user ${userId}`);

    const table = businessProfileId ? 'business_notifications' : 'notifications';
    const filter = businessProfileId ? `business_profile_id=eq.${businessProfileId}` : `user_id=eq.${userId}`;

    const ch = supabase
      .channel(`notification-center-${businessProfileId || userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: table,
          filter: filter
        },
        (payload) => {
          // Pequeño delay para dar tiempo a que la BD replique o procese cambios
          setTimeout(() => void load(userId!), 1000);
        }
      )
      .subscribe();

    // Polling fallback every 15s
    const t = setInterval(() => void load(userId), 15000);

    return () => {
      // console.log('[NotificationCenter] Cleaning up subscription');
      supabase.removeChannel(ch);
      clearInterval(t);
    };
  }, [userId, load, businessProfileId]);

  useEffect(() => {
    if (!userId) return;
    const onUpdated = (e: Event) => {
      const d = (e as CustomEvent)?.detail;
      if (d?.source === 'notification-center') return;
      void load(userId);
    };
    window.addEventListener('notifications-updated', onUpdated);
    return () => window.removeEventListener('notifications-updated', onUpdated);
  }, [userId, load]);

  useLayoutEffect(() => {
    if (!open) {
      setPanelPos(null);
      return;
    }
    measurePanelPosition();
  }, [open, measurePanelPosition]);

  useEffect(() => {
    if (!open) return;
    const onScrollOrResize = () => measurePanelPosition();
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open, measurePanelPosition]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    const onBlur = (e: MouseEvent) => {
      const t = e.target as Node;
      if (wrapperRef.current?.contains(t)) return;
      if (panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    window.addEventListener('mousedown', onBlur);
    return () => window.removeEventListener('mousedown', onBlur);
  }, []);

  const markRead = useCallback(async (ids: string[]): Promise<boolean> => {
    if (!ids.length) return false;
    const { data: sess } = await supabase.auth.getSession();
    const token = sess.session?.access_token;
    if (!token) return false;
    const endpoint = businessProfileId 
      ? `/api/business-profiles/${businessProfileId}/notifications/mark-read`
      : '/api/notifications/mark-read';

    const res = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ ids }),
    });
    if (!res.ok) return false;

    // Update local state: mark as read but keep in list (unless we want to remove them)
    // User requested "borrar", so we will implement a delete function separately, 
    // but for mark read we just update visual state.
    setRows((prev) => prev.map((r) => ids.includes(r.id) ? { ...r, is_read: true } : r));
    setUnreadCount((c) => Math.max(0, c - ids.length));
    window.dispatchEvent(new CustomEvent('notifications-updated', { detail: { markedRead: true, ids, source: 'notification-center' } }));
    return true;
  }, [businessProfileId, fetchWithTimeout]);

  // New function to DELETE notifications
  const deleteNotification = useCallback(async (id: string) => {
    const { data: sess } = await supabase.auth.getSession();
    const token = sess.session?.access_token;
    if (!token) return;

    // Optimistic update (sin depender de cierres obsoletos)
    setRows((prev) => {
      const target = prev.find((r) => r.id === id);
      if (target?.is_read === false) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      return prev.filter((r) => r.id !== id);
    });

    try {
      const endpoint = businessProfileId 
        ? `/api/business-profiles/${businessProfileId}/notifications/delete`
        : '/api/notifications/delete';

      const res = await fetchWithTimeout(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ ids: [id] }),
      });
      if (!res.ok) throw new Error('Failed to delete');
    } catch (e) {
      logClientUiIssue({ eventType: 'ui_notification_delete_error', details: businessProfileId ? 'business' : 'user' });
      if (userId) void load(userId);
    }
  }, [userId, load, fetchWithTimeout, businessProfileId]);

  const markAllRead = useCallback(async (): Promise<boolean> => {
    const { data: sess } = await supabase.auth.getSession();
    const token = sess.session?.access_token;
    if (!token) return false;
    // Delete all notifications so the list clears visually
    const allIds = rows.map(r => r.id).filter(Boolean);
    if (allIds.length === 0) return false;
    // Optimistic update: clear the list immediately
    setRows([]);
    setUnreadCount(0);
    window.dispatchEvent(new CustomEvent('notifications-updated', { detail: { markedRead: true, all: true, source: 'notification-center' } }));
    try {
      const endpoint = businessProfileId
        ? `/api/business-profiles/${businessProfileId}/notifications/delete`
        : '/api/notifications/delete';
      const res = await fetchWithTimeout(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ ids: allIds }),
      });
      if (!res.ok) throw new Error('delete failed');
    } catch {
      logClientUiIssue({ eventType: 'ui_notification_delete_all_error', details: businessProfileId ? 'business' : 'user' });
      // If delete fails, reload from server
      if (userId) void load(userId);
    }
    return true;
  }, [userId, load, rows, fetchWithTimeout, businessProfileId]);

  if (hide) return null;

  return (
    <div className="relative" ref={wrapperRef}>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        aria-label="Notificaciones"
        onClick={() => setOpen(!open)}
        className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-gray-500 shadow-sm ring-1 ring-black/5 transition-colors hover:bg-gray-50 hover:text-[var(--admin-p)] ${triggerClassName}`.trim()}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--admin-p)] text-[10px] font-bold text-white ring-2 ring-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open &&
        panelPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <button
              type="button"
              className="fixed inset-0 z-[10040] cursor-default bg-black/25 md:bg-black/15"
              aria-label="Cerrar notificaciones"
              onClick={() => setOpen(false)}
            />
            <div
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={panelTitleId}
              className="fixed z-[10050] flex max-h-[min(32rem,calc(100dvh-1.5rem))] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/10"
              style={{
                top: panelPos.top,
                left: panelPos.left,
                width: panelPos.width,
              }}
            >
          <div className="flex shrink-0 items-center justify-between border-b border-gray-100 bg-gray-50/50 px-4 py-3">
            <h3 id={panelTitleId} className="text-sm font-semibold text-gray-900">
              Notificaciones
            </h3>
            {rows.length > 0 && (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="text-xs font-medium adm-text hover:opacity-90"
              >
                Marcar leídas
              </button>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
            {loading && rows.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-gray-400">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-gray-300 border-t-[var(--admin-p)]" />
              </div>
            ) : rows.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <div className="mb-2 text-2xl">🔕</div>
                <p className="text-sm text-gray-500">Sin notificaciones</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-50">
                {rows.map((row) => {
                  const k = kind(row);
                  const ic = icon(k);
                  const link = getNotificationLink(row) || '#';
                  const hasLink = link && link !== '#';
                  const data = (row.data as Record<string, unknown> | null) || {};
                  const rawAvatar = typeof data.actor_avatar === 'string' ? data.actor_avatar : '';
                  const actorAvatar = rawAvatar ? notificationAvatarAbsoluteUrl(rawAvatar) : '';
                  let actorName = typeof data.actor_name === 'string' ? data.actor_name.trim() : '';
                  const titleFull = (row.title || '').trim();
                  if (!actorName && titleFull) {
                    const m = titleFull.match(/^(.+?)\s+(reaccionó|comentó|respondió|comenzó)\b/);
                    if (m) actorName = m[1].trim();
                  }
                  const actorInitial = ((actorName || titleFull || 'U')[0] || 'U').toUpperCase();
                  const titleRest =
                    actorName && titleFull.startsWith(actorName)
                      ? titleFull.slice(actorName.length).trim()
                      : actorName
                        ? titleFull
                        : '';

                  return (
                    <div
                      key={row.id}
                      className={`group relative flex gap-3 px-4 py-3 transition-colors ${row.is_read ? 'bg-white hover:bg-gray-50' : 'bg-pink-50/40 hover:bg-pink-50/70'}`}
                    >
                      <Link
                        href={hasLink ? link : '#'}
                        onClick={(e) => {
                          if (!hasLink) e.preventDefault();
                          if (!row.is_read) markRead([row.id]);
                          setOpen(false);
                        }}
                        className="flex min-w-0 flex-1 gap-3 text-left"
                      >
                        <div className="relative shrink-0 mt-0.5">
                          {actorAvatar ? (
                            <img
                              src={actorAvatar}
                              alt=""
                              className="h-11 w-11 rounded-full object-cover ring-2 ring-gray-100"
                              loading="lazy"
                            />
                          ) : (
                            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-pink-100 to-pink-200 text-base font-bold text-pink-600 ring-2 ring-pink-100">
                              {actorInitial}
                            </div>
                          )}
                          <span className="pointer-events-none absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-xs shadow-sm ring-1 ring-gray-100">
                            {ic}
                          </span>
                          {!row.is_read && (
                            <span className="pointer-events-none absolute -left-0.5 -top-0.5 h-3 w-3 rounded-full bg-pink-500 ring-2 ring-white" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1 overflow-hidden">
                          <p className={`text-[13px] leading-snug ${row.is_read ? 'text-gray-600' : 'text-gray-800'}`}>
                            {actorName ? (
                              <>
                                <strong className={`font-bold ${row.is_read ? 'text-gray-700' : 'text-gray-900'}`}>
                                  {actorName}
                                </strong>
                                {titleRest ? (
                                  <>
                                    {' '}
                                    <span>{titleRest}</span>
                                  </>
                                ) : null}
                              </>
                            ) : (
                              <strong className={`font-bold ${row.is_read ? 'text-gray-700' : 'text-gray-900'}`}>
                                {titleFull || 'Nueva notificación'}
                              </strong>
                            )}
                          </p>
                          {row.body && !/^Toca para ver\b/i.test(String(row.body)) && (
                            <p className="mt-0.5 text-xs text-gray-500 line-clamp-2 italic">
                              &ldquo;{row.body}&rdquo;
                            </p>
                          )}
                          <div className="mt-1 flex items-center gap-2">
                            <span className={`text-[11px] font-medium ${row.is_read ? 'text-gray-400' : 'text-pink-500'}`}>
                              {formatTime(row.created_at)}
                            </span>
                            {hasLink && (
                              <span className="text-[11px] font-semibold text-pink-500 group-hover:underline">
                                Abrir publicación →
                              </span>
                            )}
                          </div>
                        </div>
                      </Link>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          deleteNotification(row.id);
                        }}
                        className="absolute right-2 top-2 z-10 hidden group-hover:flex h-6 w-6 items-center justify-center rounded-full bg-white text-gray-400 shadow-sm ring-1 ring-gray-200 hover:text-red-600 hover:ring-red-200"
                        title="Eliminar notificación"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M18 6L6 18M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="shrink-0 border-t border-gray-100 bg-gray-50 p-2 text-center">
            <Link href="/dashboard/notificaciones" onClick={() => setOpen(false)} className="text-xs font-medium text-gray-500 hover:text-gray-900">
              Ver todas
            </Link>
          </div>
            </div>
          </>,
          document.body
        )}
    </div>
  );
}
