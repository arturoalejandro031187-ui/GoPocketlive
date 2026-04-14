'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import { Shield, Percent, Save, Wallet, TrendingUp, Info } from 'lucide-react';

export default function AdminMonetizacionPage() {
  const [loading, setLoading] = useState(true);
  const [bps, setBps] = useState<number>(0);
  const [postGiftFeeBps, setPostGiftFeeBps] = useState<number>(1300);
  const [postGiftIvaBps, setPostGiftIvaBps] = useState<number>(1600);
  const [treasuryUserId, setTreasuryUserId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [treasury, setTreasury] = useState<{
    treasury_user_id: string | null;
    balance: number;
    available_balance: number;
    held_balance: number;
    recent_platform_fee: { id: string; amount: number; description: string; created_at: string }[];
    message?: string;
  } | null>(null);

  const loadFee = async (token: string) => {
    const res = await fetch('/api/admin/monetization/fee', {
      headers: { authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (data?.ok) {
      setBps(Number(data.bps || 0));
      setTreasuryUserId(data.treasury_user_id || '');
      if (typeof data.post_gift_fee_bps === 'number') setPostGiftFeeBps(data.post_gift_fee_bps);
      if (typeof data.post_gift_iva_on_fee_bps === 'number') setPostGiftIvaBps(data.post_gift_iva_on_fee_bps);
    }
  };

  const loadTreasury = async (token: string) => {
    const res = await fetch('/api/admin/monetization/treasury', {
      headers: { authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (data?.ok) setTreasury(data);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;
        if (!token) return;

        await Promise.all([loadFee(token), loadTreasury(token)]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const pct = (bps / 100).toFixed(2);
  const postGiftPct = (postGiftFeeBps / 100).toFixed(2);
  const postGiftIvaPct = (postGiftIvaBps / 100).toFixed(2);

  const save = async () => {
    setSaving(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) return;

      const res = await fetch('/api/admin/monetization/fee', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({
          bps,
          treasury_user_id: treasuryUserId || null,
          post_gift_fee_bps: postGiftFeeBps,
          post_gift_iva_on_fee_bps: postGiftIvaBps,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) alert(data.error || 'No se pudo guardar');
      else {
        alert('Guardado');
        await loadTreasury(token);
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-6">Cargando…</div>;
  }

  return (
    <div className="p-6 max-w-3xl">
      <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2 mb-6">
        <Shield className="w-6 h-6 text-purple-600" /> Admin · Monetización
      </h1>

      <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-gray-900 flex items-center gap-2">
              <Percent className="w-4 h-4 text-gray-500" /> Comisión plataforma
            </p>
            <p className="text-xs text-gray-500">Basis points (bps). 1000 = 10.00%. Máximo 5000 (50%).</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-gray-500">Equivalente</p>
            <p className="text-lg font-black text-purple-700">{pct}%</p>
          </div>
        </div>

        <div className="flex gap-3 items-center">
          <input
            type="number"
            min={0}
            max={5000}
            value={bps}
            onChange={(e) => setBps(Number(e.target.value))}
            className="w-40 px-3 py-2 rounded-xl border border-gray-200"
          />
          <div className="flex-1" />
          <button
            onClick={save}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold flex items-center gap-2 disabled:opacity-60"
          >
            <Save className="w-4 h-4" /> Guardar
          </button>
        </div>

        <div className="pt-3 border-t border-gray-100 space-y-2">
          <p className="text-sm font-semibold text-gray-900">Tesorería (wallet) de la plataforma</p>
          <p className="text-xs text-gray-500">
            UUID del usuario que recibirá la comisión (debe tener fila en `wallets`). Si lo dejas vacío, no se cobrará comisión.
          </p>
          <input
            value={treasuryUserId}
            onChange={(e) => setTreasuryUserId(e.target.value)}
            placeholder="UUID (user_id)"
            className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono text-xs"
          />
        </div>
      </div>

      <div className="mt-6 bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-gray-900 flex items-center gap-2">
              <Percent className="w-4 h-4 text-pink-500" /> Regalos en publicaciones
            </p>
            <p className="text-xs text-gray-500 mt-1">
              Comisión sobre el monto del regalo (bps) e IVA sobre esa comisión (bps). La tesorería arriba recibe comisión + IVA. Sin UUID de tesorería, el autor recibe el 100%.
            </p>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-gray-500 mb-1">Comisión sobre el regalo</p>
            <div className="flex gap-2 items-center">
              <input
                type="number"
                min={0}
                max={5000}
                value={postGiftFeeBps}
                onChange={(e) => setPostGiftFeeBps(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
              <span className="text-sm font-bold text-pink-700 whitespace-nowrap">{postGiftPct}%</span>
            </div>
            <p className="text-[10px] text-gray-400 mt-1">Ej. 1300 = 13%</p>
          </div>
          <div>
            <p className="text-xs text-gray-500 mb-1">IVA sobre la comisión</p>
            <div className="flex gap-2 items-center">
              <input
                type="number"
                min={0}
                max={5000}
                value={postGiftIvaBps}
                onChange={(e) => setPostGiftIvaBps(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
              <span className="text-sm font-bold text-pink-700 whitespace-nowrap">{postGiftIvaPct}%</span>
            </div>
            <p className="text-[10px] text-gray-400 mt-1">Ej. 1600 = 16% del monto de comisión</p>
          </div>
        </div>
        <p className="text-xs text-gray-500">
          Mismo botón <strong>Guardar</strong> de arriba persiste también estos valores.
        </p>
      </div>

      {/* Resumen cuenta maestra / tesorería */}
      <div className="mt-8 bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
        <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2 mb-4">
          <Wallet className="w-5 h-5 text-purple-600" /> Resumen cuenta tesorería (PocketCash)
        </h2>
        {treasury?.message && !treasury.treasury_user_id && (
          <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-center gap-2">
            <Info className="w-4 h-4 shrink-0" /> {treasury.message}
          </p>
        )}
        {treasury?.treasury_user_id && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-4">
              <div className="bg-purple-50 rounded-xl px-4 py-3 border border-purple-100">
                <p className="text-xs font-semibold text-purple-600 uppercase tracking-wider">Balance total</p>
                <p className="text-2xl font-black text-purple-900">
                  ${(treasury.balance ?? 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })} <span className="text-sm font-normal text-gray-500">coins</span>
                </p>
              </div>
              <div className="bg-gray-50 rounded-xl px-4 py-3 border border-gray-200">
                <p className="text-xs font-semibold text-gray-600 uppercase tracking-wider">Disponible</p>
                <p className="text-xl font-bold text-gray-900">${(treasury.available_balance ?? 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</p>
              </div>
            </div>
            <p className="text-xs text-gray-500 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5" />
              Los ingresos de plataforma se concentran en este monedero: regalos en publicación (bps configurados abajo), comisión de regalos en vivo según <code className="text-xs">platform_fee_bps</code>, venta de paquetes de horas Live y, cuando aplique, suscripciones. Para el historial completo, inicia sesión con la cuenta tesorería y entra en <strong>Dashboard → Monedero</strong>.
            </p>
            {treasury.recent_platform_fee && treasury.recent_platform_fee.length > 0 && (
              <div>
                <p className="text-sm font-semibold text-gray-700 flex items-center gap-2 mb-2">
                  <TrendingUp className="w-4 h-4" /> Últimos ingresos por comisión
                </p>
                <ul className="border border-gray-200 rounded-xl divide-y divide-gray-100 max-h-64 overflow-y-auto">
                  {treasury.recent_platform_fee.map((tx) => (
                    <li key={tx.id} className="px-4 py-2 flex justify-between items-center text-sm">
                      <span className="text-gray-700 truncate">{tx.description || 'platform_fee'}</span>
                      <span className="font-bold text-green-600 shrink-0">+{tx.amount}</span>
                      <span className="text-gray-400 text-xs shrink-0">
                        {new Date(tx.created_at).toLocaleDateString('es-MX')}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

