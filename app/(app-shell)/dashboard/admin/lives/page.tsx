'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import { loadAdminLivesOverviewAction } from './actions';
import {
  AlertTriangle,
  Calendar,
  Clock3,
  Radio,
  RefreshCw,
  Server,
  Users,
} from 'lucide-react';

type AdminLiveRow = {
  id: string;
  host_name: string;
  title: string | null;
  status: string | null;
  event_type: string | null;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
  duration_mins: number;
};

type OverviewResponse = {
  stats: {
    live_now: number;
    scheduled: number;
    ended: number;
    mins_today: number;
    mins_month: number;
    avg_ended_mins: number;
    lives_today: number;
  };
  capacity: {
    server: string;
    safe_simultaneous: number;
    safe_lives_per_day: number;
    viewers_per_live: string;
  };
  sessions: AdminLiveRow[];
};

const STATUS_LABEL: Record<string, string> = {
  live: 'Activo',
  scheduled: 'Programado',
  ended: 'Terminado',
  draft: 'Borrador',
};

export default function AdminLivesPage() {
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [tab, setTab] = useState<'all' | 'live' | 'ended'>('all');
  const [error, setError] = useState<string | null>(null);
  const [ending, setEnding] = useState<string | null>(null);

  const forceEnd = async (sessionId: string) => {
    if (!confirm('¿Terminar forzosamente este live?')) return;
    setEnding(sessionId);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) {
        setError('Sesión no disponible. Vuelve a iniciar sesión e inténtalo de nuevo.');
        return;
      }
      const res = await fetch('/api', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ session_id: sessionId, action: 'end' }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'No se pudo terminar el live');
      void load(); // Recargar datos
    } catch (e: any) {
      setError(e.message);
    } finally {
      setEnding(null);
    }
  };

  const load = async () => {
    setError(null);

    // 1) Preferir Server Action: sesión por cookies SSR, sin enviar JWT a /api.
    const serverTry = await loadAdminLivesOverviewAction();
    if ('ok' in serverTry && serverTry.ok) {
      setIsAdmin(true);
      setData(serverTry.data);
      setLoading(false);
      return;
    }

    if (serverTry.error === 'not_admin') {
      setIsAdmin(false);
      setLoading(false);
      return;
    }

    // 2) Fallback: sesión solo en localStorage (flujo implicit) → Bearer hacia GET legacy.
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      setIsAdmin(false);
      setLoading(false);
      if (serverTry.error === 'no_session') {
        setError('Inicia sesión de nuevo para ver el panel admin.');
      }
      return;
    }

    const { data: userData } = await supabase.auth.getUser();
    const uid = userData.user?.id;
    if (!uid) {
      setIsAdmin(false);
      setLoading(false);
      return;
    }

    const { data: adminRow } = await supabase
      .from('admin_users')
      .select('user_id')
      .eq('user_id', uid)
      .maybeSingle();

    if (!adminRow) {
      setIsAdmin(false);
      setLoading(false);
      return;
    }

    setIsAdmin(true);
    const res = await fetch('/api/admin/lives/overview', {
      headers: { authorization: `Bearer ${token}` },
    });
    const payload = (await res.json()) as OverviewResponse | { error: string };
    if (!res.ok || 'error' in payload) {
      const apiErr = typeof (payload as { error?: string }).error === 'string'
        ? (payload as { error: string }).error
        : '';
      setError(
        apiErr
          ? `No se pudo cargar el panel de lives. Detalle: ${apiErr}`
          : 'No se pudo cargar el panel de lives.',
      );
      setLoading(false);
      return;
    }

    setData(payload);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const sessions = useMemo(() => {
    const rows = data?.sessions || [];
    if (tab === 'live') return rows.filter((r) => r.status === 'live');
    if (tab === 'ended') return rows.filter((r) => r.status === 'ended');
    return rows;
  }, [data?.sessions, tab]);

  if (loading) return <div className="p-6">Cargando panel admin de lives...</div>;
  if (!isAdmin) return <div className="p-6 text-red-600 font-semibold">Acceso denegado (admin requerido).</div>;

  return (
    <div className="p-6 max-w-6xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Admin · Lives</h1>
        <button
          onClick={() => void load()}
          className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          <RefreshCw className="w-4 h-4" /> Actualizar
        </button>
      </div>

      <p className="text-sm text-gray-500">Monitoreo de transmisiones en vivo (panel interno de GoPocket Live).</p>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatCard label="En vivo ahora" value={data?.stats.live_now ?? 0} tone="red" />
        <StatCard label="Programados" value={data?.stats.scheduled ?? 0} tone="amber" />
        <StatCard label="Terminados" value={data?.stats.ended ?? 0} tone="gray" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <MiniCard icon={<Clock3 className="w-4 h-4" />} label="Min transmitidos hoy" value={`${data?.stats.mins_today ?? 0}m`} />
        <MiniCard icon={<Calendar className="w-4 h-4" />} label="Min transmitidos mes" value={`${data?.stats.mins_month ?? 0}m`} />
        <MiniCard icon={<Radio className="w-4 h-4" />} label="Duración promedio" value={`${data?.stats.avg_ended_mins ?? 0}m`} />
        <MiniCard icon={<Users className="w-4 h-4" />} label="Lives hoy" value={`${data?.stats.lives_today ?? 0}`} />
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-4">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-bold text-gray-900 inline-flex items-center gap-2">
            <Server className="w-4 h-4" /> Capacidad del servidor ({data?.capacity.server ?? 'N/A'})
          </h2>
          <span className="text-xs font-semibold text-green-700 bg-green-50 border border-green-200 rounded-full px-2 py-0.5">Normal</span>
        </div>
        <div className="grid grid-cols-3 gap-3 text-center text-sm text-gray-700">
          <div className="rounded-xl border border-gray-100 p-3">
            <p className="text-lg font-black">{data?.capacity.safe_simultaneous ?? 0}</p>
            <p className="text-xs text-gray-500">simultáneos seguros</p>
          </div>
          <div className="rounded-xl border border-gray-100 p-3">
            <p className="text-lg font-black">{data?.capacity.safe_lives_per_day ?? 0}</p>
            <p className="text-xs text-gray-500">lives/día seguros</p>
          </div>
          <div className="rounded-xl border border-gray-100 p-3">
            <p className="text-lg font-black">∞</p>
            <p className="text-xs text-gray-500">viewers por live</p>
          </div>
        </div>
      </div>

      <div className="flex gap-2">
        <button onClick={() => setTab('all')} className={`px-3 py-1.5 rounded-full text-xs font-bold ${tab === 'all' ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600'}`}>Todos</button>
        <button onClick={() => setTab('live')} className={`px-3 py-1.5 rounded-full text-xs font-bold ${tab === 'live' ? 'bg-red-600 text-white' : 'bg-gray-100 text-gray-600'}`}>Activos</button>
        <button onClick={() => setTab('ended')} className={`px-3 py-1.5 rounded-full text-xs font-bold ${tab === 'ended' ? 'bg-gray-700 text-white' : 'bg-gray-100 text-gray-600'}`}>Terminados</button>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white divide-y divide-gray-100">
        {sessions.length === 0 ? (
          <div className="p-6 text-sm text-gray-500">No hay sesiones para mostrar.</div>
        ) : (
          sessions.map((s) => (
            <div key={s.id} className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-gray-900 truncate">{s.host_name}</p>
                <p className="text-xs text-gray-600 truncate">{s.title || 'Sin título'} · {s.event_type || 'sin_tipo'}</p>
              </div>
              <div className="text-right shrink-0">
                <span className="text-xs rounded-full px-2 py-0.5 border border-gray-200 text-gray-700">
                  {STATUS_LABEL[s.status || ''] || s.status || 'N/A'}
                </span>
                <p className="text-xs text-gray-500 mt-1 mb-2">Duración: {s.duration_mins}m</p>

                {s.status === 'live' && (
                  <button
                    onClick={() => void forceEnd(s.id)}
                    disabled={ending === s.id}
                    className="shrink-0 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-3 py-1.5 transition-colors disabled:opacity-50"
                  >
                    {ending === s.id ? '⏳ Terminando…' : '⛔ Forzar Fin'}
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 inline-flex items-center gap-2">
        <AlertTriangle className="w-4 h-4" />
        Panel duplicado en GoPocket Live. El panel original de GoPocket no fue modificado.
      </div>
    </div>
  );
}

function StatCard({ label, value, tone }: { label: string; value: number; tone: 'red' | 'amber' | 'gray' }) {
  const toneClass =
    tone === 'red'
      ? 'bg-red-50 border-red-100 text-red-700'
      : tone === 'amber'
      ? 'bg-amber-50 border-amber-100 text-amber-700'
      : 'bg-gray-50 border-gray-100 text-gray-700';

  return (
    <div className={`rounded-2xl border p-4 ${toneClass}`}>
      <p className="text-2xl font-black">{value}</p>
      <p className="text-xs font-semibold">{label}</p>
    </div>
  );
}

function MiniCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <p className="text-xs text-gray-500 inline-flex items-center gap-1">{icon} {label}</p>
      <p className="text-xl font-black text-gray-900 mt-1">{value}</p>
    </div>
  );
}

