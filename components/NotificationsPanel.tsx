'use client';

import Link from 'next/link';
import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase/client';
import { getNotificationLink } from '@/lib/notifications/getNotificationLink';
import { notificationAvatarAbsoluteUrl } from '@/lib/notifications/notificationAvatarUrl';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';

// Este componente muestra las notificaciones en el dashboard principal
// Aparece después de las tarjetas de "Operaciones recientes" y "Documentos Subidos"

type Notification = {
  id: string;
  title?: string | null;
  body?: string | null;
  type?: string | null;
  is_read?: boolean | null;
  created_at?: string | null;
  data?: any;
  kind?: string | null;
};

function formatDateTime(input: string | null | undefined) {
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

export function NotificationsPanel() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [deletingAll, setDeletingAll] = useState(false);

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

  const loadNotifications = useCallback(async (uid: string) => {
    try {
      setIsLoading(true);
      setError(null);

      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) {
        setError('No hay sesión activa');
        return;
      }

      const res = await fetchWithTimeout(`/api/notifications/list?limit=20&_t=${Date.now()}`, {
        method: 'GET',
        headers: { authorization: `Bearer ${token}` },
        cache: 'no-store',
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || 'No se pudieron cargar las notificaciones');
      }

      const rows = (json?.rows ?? []) as Notification[];

      // Todas las no leídas (marketplace + social + sistema); el panel es resumen del dashboard
      const relevant = rows
        .filter((n) => n.is_read === false)
        .slice(0, 10);

      setNotifications(relevant);
    } catch (err) {
      // console.error('[NotificationsPanel] Error:', err);
      logClientUiIssue({ eventType: 'ui_notifications_panel_load_error' });
      setError(err instanceof Error ? err.message : 'Error al cargar notificaciones');
    } finally {
      setIsLoading(false);
    }
  }, [fetchWithTimeout]);

  useEffect(() => {
    const boot = async () => {
      try {
        const { data: userData } = await supabase.auth.getUser();
        if (userData.user) {
          const uid = userData.user.id;
          setUserId(uid);
          // console.log('[NotificationsPanel] Iniciando carga de notificaciones para usuario:', uid);
          await loadNotifications(uid);
        } else {
          // console.warn('[NotificationsPanel] No hay usuario autenticado');
        }
      } catch (err) {
        // console.error('[NotificationsPanel] Boot error:', err);
      }
    };

    void boot();
  }, [loadNotifications]);

  useEffect(() => {
    if (!userId) return;

    // Suscripción a cambios en tiempo real
    const channel = supabase
      .channel(`notifications-panel-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void loadNotifications(userId);
        }
      )
      .subscribe();

    // Polling cada 10 segundos como respaldo
    const interval = setInterval(() => {
      void loadNotifications(userId);
    }, 10000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [userId, loadNotifications]);

  useEffect(() => {
    const onUpdated = (e: Event) => {
      const d = (e as CustomEvent)?.detail;
      if (d?.source === 'notifications-panel') return;
      if (userId) void loadNotifications(userId);
    };
    window.addEventListener('notifications-updated', onUpdated);
    return () => window.removeEventListener('notifications-updated', onUpdated);
  }, [userId, loadNotifications]);

  const handleNotificationClick = async (notification: Notification) => {
    const link = getNotificationLink(notification);

    // Marcar como leída (no eliminar, solo marcar como leída)
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (token) {
        // Actualización optimista: remover de la lista inmediatamente
        setNotifications((prev) => prev.filter((n) => n.id !== notification.id));
        
        // Marcar como leída en el servidor (no esperar respuesta para mejor UX)
        fetchWithTimeout('/api/notifications/mark-read', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
          body: JSON.stringify({ ids: [notification.id] }),
        }).catch((err) => {
          logClientUiIssue({ eventType: 'ui_notifications_mark_read_error' });
          // console.error('[NotificationsPanel] Error al marcar como leída:', err);
          // Si falla, recargar las notificaciones para restaurar el estado
          if (userId) {
            void loadNotifications(userId);
          }
        });
      }
    } catch (err) {
      console.error('[NotificationsPanel] Error al marcar como leída:', err);
    }

    // Redirigir
    if (link) {
      window.location.href = link;
    }
  };

  const getNotificationIcon = (notification: Notification) => {
    const kind = String((notification?.data?.kind ?? notification?.type ?? notification?.kind) ?? '').trim().toLowerCase();
    
    if (kind === 'new_sale' || kind === 'sale_paid') {
      return '💰';
    }
    if (kind === 'payment_approved' || kind === 'order_completed') {
      return '✅';
    }
    if (kind === 'payment_rejected') {
      return '⚠️';
    }
    if (kind === 'order_shipped') {
      return '📦';
    }
    if (
      kind === 'listing_question' ||
      kind === 'listing_answer' ||
      kind === 'gomart_listing_question' ||
      kind === 'gomart_listing_answer'
    ) {
      return '💬';
    }
    if (kind === 'support_message' || kind === 'support_reply') {
      return '🆘';
    }
    return '🔔';
  };

  const getNotificationColor = (notification: Notification) => {
    const kind = String((notification?.data?.kind ?? notification?.type ?? notification?.kind) ?? '').trim().toLowerCase();
    
    if (kind === 'new_sale' || kind === 'sale_paid') {
      return 'bg-green-50 border-green-200 hover:bg-green-100';
    }
    if (kind === 'payment_approved' || kind === 'order_completed') {
      return 'bg-blue-50 border-blue-200 hover:bg-blue-100';
    }
    if (kind === 'payment_rejected') {
      return 'bg-red-50 border-red-200 hover:bg-red-100';
    }
    if (kind === 'order_shipped') {
      return 'bg-purple-50 border-purple-200 hover:bg-purple-100';
    }
    return 'bg-pink-50 border-pink-200 hover:bg-pink-100';
  };

  const deleteOne = async (id: string) => {
    const { data: sess } = await supabase.auth.getSession();
    const token = sess.session?.access_token;
    if (!token) return;
    const res = await fetchWithTimeout('/api/notifications/delete', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ ids: [id] }),
    });
    if (!res.ok) {
      logClientUiIssue({ eventType: 'ui_notifications_delete_one_error' });
      return;
    }
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    window.dispatchEvent(
      new CustomEvent('notifications-updated', { detail: { deleted: true, deletedIds: [id], source: 'notifications-panel' } }),
    );
  };

  const deleteAllUnread = async () => {
    const { data: sess } = await supabase.auth.getSession();
    const token = sess.session?.access_token;
    if (!token) return;
    setDeletingAll(true);
    try {
      const res = await fetchWithTimeout('/api/notifications/delete', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ all: true }),
      });
      if (!res.ok) {
        logClientUiIssue({ eventType: 'ui_notifications_delete_all_error' });
        return;
      }
      setNotifications([]);
      window.dispatchEvent(
        new CustomEvent('notifications-updated', { detail: { deleted: true, all: true, source: 'notifications-panel' } }),
      );
    } finally {
      setDeletingAll(false);
    }
  };

  if (isLoading) {
    return (
      <section className="mt-6 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5 sm:p-8">
        <div className="text-sm text-gray-600">Cargando notificaciones...</div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="mt-6 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5 sm:p-8">
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
      </section>
    );
  }

  // Mostrar siempre el panel, incluso si no hay notificaciones (para que el usuario sepa dónde aparecerán)
  // if (notifications.length === 0) {
  //   return null; // No mostrar nada si no hay notificaciones
  // }

  return (
    <section className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5 sm:p-8 border-2 border-brand-pink/20">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <span className="text-2xl">🔔</span>
            Notificaciones Recientes
          </h2>
          <p className="mt-1 text-sm text-gray-600">Tus compras, ventas y mensajes importantes aparecerán aquí</p>
        </div>
        {notifications.length > 0 && (
          <span className="rounded-full bg-brand-pink px-3 py-1 text-xs font-bold text-white">
            {notifications.length} nueva{notifications.length > 1 ? 's' : ''}
          </span>
        )}
        {notifications.length > 0 && (
          <button
            type="button"
            onClick={() => void deleteAllUnread()}
            disabled={deletingAll}
            className="ml-3 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-red-700 shadow-sm ring-1 ring-red-200 hover:bg-red-50 disabled:opacity-60"
          >
            {deletingAll ? 'Eliminando…' : 'Borrar todas'}
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-gray-50 px-4 py-6 text-center">
          <div className="text-sm text-gray-600">No tienes notificaciones nuevas</div>
          <div className="mt-1 text-xs text-gray-500">Las notificaciones de compras, ventas y mensajes aparecerán aquí</div>
          <div className="mt-3 text-xs text-gray-400">
            💡 Abre la consola del navegador (F12) para ver logs de depuración
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {notifications.map((notification) => {
          const link = getNotificationLink(notification);
          const icon = getNotificationIcon(notification);
          const hasLink = !!link;
          const rawAv = typeof notification.data?.actor_avatar === 'string' ? notification.data.actor_avatar : '';
          const actorAvatar = rawAv ? notificationAvatarAbsoluteUrl(rawAv) : null;
          let actorName = typeof notification.data?.actor_name === 'string' ? notification.data.actor_name.trim() : '';
          const titleFull = (notification.title || '').trim();
          if (!actorName && titleFull) {
            const m = titleFull.match(/^(.+?)\s+(reaccionó|comentó|respondió|comenzó)\b/);
            if (m) actorName = m[1].trim();
          }
          const actorInitial = ((actorName || titleFull || 'U')[0] || 'U').toUpperCase();
          const titleRest =
            actorName && titleFull.startsWith(actorName) ? titleFull.slice(actorName.length).trim() : actorName ? titleFull : '';

          return (
            <button
              key={notification.id}
              type="button"
              onClick={() => handleNotificationClick(notification)}
              className="group flex w-full items-start gap-3 rounded-2xl border border-gray-100 bg-white px-4 py-3 text-left shadow-sm transition-all hover:bg-gray-50 hover:shadow-md active:scale-[0.99]"
            >
              {/* Avatar or fallback icon */}
              <div className="relative shrink-0 mt-0.5">
                {actorAvatar ? (
                  <img
                    src={actorAvatar}
                    alt=""
                    className="h-10 w-10 rounded-full object-cover ring-2 ring-gray-100"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-pink-100 to-pink-200 text-sm font-bold text-pink-600 ring-2 ring-pink-100">
                    {actorInitial}
                  </div>
                )}
                {/* Kind badge overlay */}
                <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-xs shadow-sm ring-1 ring-gray-100">
                  {icon}
                </span>
              </div>

              {/* Content */}
              <div className="min-w-0 flex-1">
                <p className="text-[13px] leading-snug text-gray-800">
                  {actorName ? (
                    <>
                      <strong className="font-bold text-gray-900">{actorName}</strong>
                      {titleRest ? (
                        <>
                          {' '}
                          <span className="text-gray-600">{titleRest}</span>
                        </>
                      ) : null}
                    </>
                  ) : (
                    <strong className="font-bold text-gray-900">
                      {titleFull || 'Notificación'}
                    </strong>
                  )}
                </p>
                {notification.body && (
                  <p className="mt-0.5 text-xs text-gray-500 line-clamp-2 italic">
                    "{notification.body}"
                  </p>
                )}
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="text-[11px] font-medium text-pink-500">
                    {formatDateTime(notification.created_at)}
                  </span>
                  {hasLink && (
                    <span className="text-[11px] font-semibold text-pink-500 group-hover:underline">
                      Ver →
                    </span>
                  )}
                </div>
              </div>

              {/* Unread dot */}
              <div className="shrink-0 mt-2">
                <span className="block h-2.5 w-2.5 rounded-full bg-pink-500 ring-2 ring-pink-100" />
              </div>
            </button>
          );
        })}
        </div>
      )}
    </section>
  );
}
