'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import { Loader2, Bell, Mail, Smartphone } from 'lucide-react';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';

function isIOSLike(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function isStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false;
  const mq = window.matchMedia?.('(display-mode: standalone)');
  if (mq?.matches) return true;
  return (window.navigator as { standalone?: boolean }).standalone === true;
}

/** Web Push usable in this tab (iOS solo en app instalada a inicio, iOS 16.4+). */
function webPushAvailableInThisContext(): boolean {
  if (typeof window === 'undefined') return false;
  if (!window.isSecureContext) return false;
  if (!('serviceWorker' in navigator)) return false;
  if (!('PushManager' in window)) return false;
  if (isIOSLike() && !isStandalonePWA()) return false;
  return true;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function NotificationChannelSettings() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(true);
  const [emailEnabled, setEmailEnabled] = useState(true);
  const [pushBusy, setPushBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const fetchWithTimeout = async (input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 45000): Promise<Response> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(input, { ...init, signal: controller.signal });
    } finally {
      window.clearTimeout(timer);
    }
  };

  const pushEnvOk = useMemo(() => webPushAvailableInThisContext(), []);
  const iosHint = useMemo(() => isIOSLike() && !isStandalonePWA(), []);

  const load = useCallback(async () => {
    setLoading(true);
    setMsg(null);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) {
        setLoading(false);
        return;
      }
      const res = await fetchWithTimeout('/api/notifications/channel-settings', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setPushEnabled(json.push_enabled !== false);
        setEmailEnabled(json.email_enabled !== false);
      }
    } catch {
      logClientUiIssue({ eventType: 'ui_notification_channels_load_error' });
      setMsg('No se pudieron cargar las preferencias en este momento.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const saveChannels = async (nextPush: boolean, nextEmail: boolean) => {
    setSaving(true);
    setMsg(null);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) return;
      const res = await fetchWithTimeout('/api/notifications/channel-settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ push_enabled: nextPush, email_enabled: nextEmail }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setMsg((j as { error?: string }).error || 'No se pudo guardar');
        return;
      }
      setPushEnabled(nextPush);
      setEmailEnabled(nextEmail);
    } catch {
      logClientUiIssue({ eventType: 'ui_notification_channels_save_error' });
      setMsg('No se pudieron guardar los cambios.');
    } finally {
      setSaving(false);
    }
  };

  const activatePush = async () => {
    setPushBusy(true);
    setMsg(null);
    try {
      if (!webPushAvailableInThisContext()) {
        if (iosHint) {
          setMsg(
            'En iPhone, el push solo funciona si añades GoPocket a la pantalla de inicio (Compartir → Añadir a inicio) y abres el sitio desde ese icono. Requiere iOS 16.4 o posterior. En Safari “normal” no está disponible.'
          );
        } else {
          setMsg(
            'Este navegador o pestaña no puede usar notificaciones push (HTTPS, permisos y soporte del sistema). Los avisos dentro de la app y el correo siguen disponibles.'
          );
        }
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setMsg('Permiso de notificaciones denegado.');
        return;
      }

      await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      const reg = await navigator.serviceWorker.ready;

      const keyRes = await fetchWithTimeout('/api/notifications/vapid-public-key');
      const keyJson = await keyRes.json();
      if (!keyJson.publicKey) {
        setMsg('Push no está configurado en el servidor (VAPID).');
        return;
      }

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyJson.publicKey),
      });

      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) return;

      const json = sub.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        setMsg('Suscripción inválida.');
        return;
      }

      const save = await fetchWithTimeout('/api/notifications/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
          device_label: navigator.userAgent?.slice(0, 120),
        }),
      });
      if (!save.ok) {
        const err = await save.json().catch(() => ({}));
        setMsg((err as { error?: string }).error || 'No se pudo guardar la suscripción');
        return;
      }
      await saveChannels(true, emailEnabled);
      setMsg('Notificaciones push activadas.');
    } catch (e) {
      logClientUiIssue({ eventType: 'ui_notification_push_activate_error' });
      setMsg(e instanceof Error ? e.message : 'Error al activar push');
    } finally {
      setPushBusy(false);
    }
  };

  const deactivatePush = async () => {
    setPushBusy(true);
    setMsg(null);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) return;

      const reg = await navigator.serviceWorker.getRegistration('/');
      if (reg) {
        const sub = await reg.pushManager.getSubscription();
        const endpoint = sub?.endpoint;
        if (sub) await sub.unsubscribe();
        await fetchWithTimeout('/api/notifications/push/unsubscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ endpoint: endpoint || undefined }),
        });
      } else {
        await fetchWithTimeout('/api/notifications/push/unsubscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({}),
        });
      }
      await saveChannels(false, emailEnabled);
      setMsg('Push desactivado en esta cuenta.');
    } catch (e) {
      logClientUiIssue({ eventType: 'ui_notification_push_deactivate_error' });
      setMsg(e instanceof Error ? e.message : 'Error al desactivar');
    } finally {
      setPushBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
      </div>
    );
  }

  return (
    <div className="max-w-lg space-y-6 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
      <div>
        <h2 className="text-lg font-bold text-gray-900">Canales de aviso</h2>
        <p className="mt-1 text-xs text-gray-500">
          Las notificaciones dentro de la app siguen activas. Aquí controlas push y correo.
        </p>
      </div>

      {!pushEnvOk && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <p className="flex items-start gap-2 font-semibold">
            <Smartphone className="mt-0.5 h-4 w-4 shrink-0" />
            Push no disponible en esta vista
          </p>
          <p className="mt-2 leading-relaxed text-amber-900/90">
            {iosHint ? (
              <>
                En <strong>iPhone</strong>, Apple solo permite Web Push cuando abres el sitio como{' '}
                <strong>app en la pantalla de inicio</strong> (no dentro de Safari con barra de direcciones). En
                Safari normal verás este aviso aunque tu cuenta tenga “push” activado en servidor: aquí no se puede
                suscribir el dispositivo. Usa <strong>Compartir → Añadir a inicio</strong>, abre GoPocket desde el icono
                y vuelve a esta pantalla (iOS 16.4+).
              </>
            ) : (
              <>
                Tu navegador no expone notificaciones push en este contexto (por ejemplo HTTP, modo restringido o
                navegador sin Push). Los avisos <strong>dentro de la app</strong> y el <strong>correo</strong> siguen
                funcionando si los activas abajo.
              </>
            )}
          </p>
        </div>
      )}

      {msg && (
        <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">{msg}</div>
      )}

      <div className="flex items-center justify-between gap-4 border-b border-gray-100 pb-4">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 shrink-0 text-pink-600" />
            <span className="text-sm font-medium text-gray-800">Push en este dispositivo</span>
          </div>
          {!pushEnvOk && (
            <p className="pl-7 text-[11px] leading-snug text-gray-500">
              Preferencia en cuenta: {pushEnabled ? 'activada' : 'desactivada'} — no aplica en este navegador hasta que
              el entorno soporte push.
            </p>
          )}
        </div>
        <label
          className={`inline-flex shrink-0 items-center gap-2 ${pushEnvOk ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
        >
          <input
            type="checkbox"
            checked={pushEnabled}
            disabled={saving || pushBusy || !pushEnvOk}
            onChange={(e) => void saveChannels(e.target.checked, emailEnabled)}
            className="h-4 w-4 rounded border-gray-300"
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pushBusy || !pushEnvOk}
          onClick={() => void activatePush()}
          className="rounded-xl bg-pink-600 px-4 py-2 text-sm font-semibold text-white hover:bg-pink-700 disabled:opacity-50"
        >
          {pushBusy ? 'Procesando…' : 'Activar notificaciones (permiso + dispositivo)'}
        </button>
        <button
          type="button"
          disabled={pushBusy}
          onClick={() => void deactivatePush()}
          className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          Desactivar push
        </button>
      </div>

      <div className="flex items-center justify-between gap-4 pt-2">
        <div className="flex items-center gap-2">
          <Mail className="h-5 w-5 text-gray-600" />
          <span className="text-sm font-medium text-gray-800">Correo (Resend)</span>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={emailEnabled}
            disabled={saving}
            onChange={(e) => void saveChannels(pushEnabled, e.target.checked)}
            className="h-4 w-4 rounded border-gray-300"
          />
        </label>
      </div>
    </div>
  );
}
