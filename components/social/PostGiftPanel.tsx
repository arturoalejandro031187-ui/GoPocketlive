'use client';

import { useCallback, useEffect, useState } from 'react';
import { Gift, Loader2, X, Info } from 'lucide-react';
import { GoCoinSVG } from '@/components/gocoins/GoCoinSVG';
import { GOCOINS_POST_GIFT_PRESETS, GOCOINS_GIFT_MAX, GOCOINS_GIFT_MIN } from '@/lib/gocoins/packages';

type Props = {
  open: boolean;
  onClose: () => void;
  /** Donación vinculada al post del muro (prioritaria si existe). */
  postId?: string | null;
  /** Donación directa al vídeo del canal (sin publicar en el muro). */
  videoFileId?: string | null;
  recipientName: string;
  token: string | null;
  onSent?: () => void;
};

function parseAmount(raw: string): number | null {
  const n = Math.floor(Number(String(raw).replace(/,/g, '').trim()));
  if (!Number.isFinite(n)) return null;
  return n;
}

function isUuid(s: string | null | undefined): boolean {
  return typeof s === 'string' && /^[0-9a-f-]{36}$/i.test(s.trim());
}

export default function PostGiftPanel({
  open,
  onClose,
  postId,
  videoFileId,
  recipientName,
  token,
  onSent,
}: Props) {
  const [gocoinsBalance, setGocoinsBalance] = useState<number | null>(null);
  const [loadingBalance, setLoadingBalance] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [step, setStep] = useState<'grid' | 'confirm_gift' | 'confirm_age'>('grid');
  const [selectedAmount, setSelectedAmount] = useState<number | null>(null);
  const [customRaw, setCustomRaw] = useState('');

  const loadBalance = useCallback(async () => {
    if (!token) return;
    setLoadingBalance(true);
    setError(null);
    try {
      const res = await fetch('/api/wallet/gocoins', {
        headers: { authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo leer tu saldo');
      setGocoinsBalance(typeof data.balance === 'number' ? data.balance : Number(data.balance) || 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al cargar GoCoins');
      setGocoinsBalance(null);
    } finally {
      setLoadingBalance(false);
    }
  }, [token]);

  useEffect(() => {
    if (open) {
      setStep('grid');
      setSelectedAmount(null);
      setCustomRaw('');
      setError(null);
      void loadBalance();
    }
  }, [open, loadBalance]);
  const effectiveAmount = selectedAmount ?? parseAmount(customRaw);

  const handleCustomContinue = () => {
    const n = parseAmount(customRaw);
    if (n == null || n < GOCOINS_GIFT_MIN || n > GOCOINS_GIFT_MAX) {
      setError(`Indica una cantidad entre ${GOCOINS_GIFT_MIN} y ${GOCOINS_GIFT_MAX.toLocaleString('es-MX')} GoCoins.`);
      return;
    }
    setSelectedAmount(n);
    setStep('confirm_gift');
  };

  const sendGift = async () => {
    if (!token || effectiveAmount == null) return;
    const amount = Math.floor(effectiveAmount);
    if (amount < GOCOINS_GIFT_MIN || amount > GOCOINS_GIFT_MAX) return;
    const usePost = isUuid(postId);
    const useVideo = isUuid(videoFileId);
    if (!usePost && !useVideo) {
      setError('No hay destino para la donación.');
      return;
    }
    setSending(true);
    setError(null);
    try {
      const res = usePost
        ? await fetch('/api/social/post-gifts', {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ post_id: postId!.trim(), gocoins: amount }),
          })
        : await fetch(`/api/storage/video/${videoFileId!.trim()}/gocoin-gift`, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ gocoins: amount }),
          });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === 'INSUFFICIENT_GOCOINS') {
          setError(
            'No tienes suficientes GoCoins. Compra paquetes en la Tienda GoCoins (menú Pagos).'
          );
        } else {
          setError(data.error || 'No se pudo enviar la donación');
        }
        setStep('grid');
        void loadBalance();
        return;
      }
      if (typeof data.gocoins_balance === 'number') {
        setGocoinsBalance(data.gocoins_balance);
      }
      onSent?.();
      onClose();
    } catch {
      setError('Error de red al enviar');
      setStep('grid');
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-[10050] bg-slate-950/70 backdrop-blur-md"
        onClick={onClose}
        aria-hidden
      />
      <div
        className="fixed z-[10051] left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(100vw-1rem,400px)] max-h-[min(92vh,620px)] rounded-[24px] border border-teal-500/25 bg-white shadow-[0_25px_80px_-12px_rgba(15,118,110,0.35)] flex flex-col overflow-hidden text-slate-900 animate-in zoom-in-95 duration-200"
        role="dialog"
        aria-labelledby="post-gift-title"
      >
        {/* Cabecera estilo tienda: claro, limpio, sin stickers */}
        <div className="flex items-center justify-between gap-3 px-4 py-4 border-b border-teal-100 bg-gradient-to-r from-teal-50 to-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-teal-200/80 bg-white shadow-sm">
              <GoCoinSVG size={30} />
            </div>
            <div className="min-w-0">
              <h2 id="post-gift-title" className="text-[15px] font-bold text-slate-900 leading-tight truncate">
                {step === 'grid' || step === 'pick_qty'
                  ? 'Donar GoCoins'
                  : 'Confirmar donación'}
              </h2>
              <p className="text-[11px] text-teal-800/80 font-medium truncate">A {recipientName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mx-4 mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">{error}</div>
        )}

        <div className="flex-1 overflow-y-auto w-full bg-slate-50/80">
          {step === 'grid' && (
            <div className="p-4 space-y-4">
              <div className="flex gap-2 rounded-xl border border-teal-100 bg-teal-50/90 px-3 py-2.5 text-[11px] leading-snug text-teal-950">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-teal-700" aria-hidden />
                <p>
                  Elige una cantidad y dona GoCoins al creador (muro o canal de vídeos).
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Saldo GoCoins</p>
                <p className="text-2xl font-bold tabular-nums text-teal-700 mt-0.5">
                  {loadingBalance ? '…' : gocoinsBalance != null ? gocoinsBalance.toLocaleString('es-MX') : '—'}{' '}
                  <span className="text-sm font-semibold text-teal-600/90">GC</span>
                </p>
                <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
                  El autor recibe la misma cantidad (sin descuentos aquí). Comisiones o retenciones al pasar a PocketCash se muestran en
                  Mi monedero al liberar.
                </p>
              </div>

              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 px-0.5">Cantidades rápidas</p>
              <ul className="grid grid-cols-3 gap-2">
                {GOCOINS_POST_GIFT_PRESETS.map((n) => (
                  <li key={n}>
                    <button
                      type="button"
                      disabled={!token}
                      onClick={() => {
                        setError(null);
                        setCustomRaw('');
                        setSelectedAmount(n);
                        setStep('confirm_gift');
                      }}
                      className="w-full rounded-2xl border border-slate-200 bg-white px-3 py-3 text-center shadow-sm transition-all hover:border-teal-400 hover:bg-teal-50/50 active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <span className="block text-xs font-bold text-slate-900">{n.toLocaleString('es-MX')}</span>
                      <span className="block text-[10px] font-bold uppercase tracking-wide text-teal-700 mt-0.5">GoCoins</span>
                    </button>
                  </li>
                ))}
              </ul>

              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-3 space-y-2">
                <p className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">Otra cantidad</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="Ej. 750"
                    value={customRaw}
                    onChange={(e) => {
                      setCustomRaw(e.target.value);
                      setSelectedAmount(null);
                    }}
                    className="flex-1 min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500"
                  />
                  <button
                    type="button"
                    disabled={!token}
                    onClick={() => handleCustomContinue()}
                    className="shrink-0 rounded-xl bg-teal-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-teal-700 disabled:opacity-40"
                  >
                    Siguiente
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 'confirm_gift' && effectiveAmount != null && (
            <div className="p-6 flex flex-col items-center text-center space-y-5 bg-white">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-teal-50 border border-teal-100">
                <GoCoinSVG size={56} />
              </div>
              <div className="space-y-2">
                <h3 className="text-lg font-bold text-slate-900 px-1 leading-snug">
                  ¿Donar <span className="text-teal-700 tabular-nums">{effectiveAmount.toLocaleString('es-MX')} GoCoins</span> a{' '}
                  <span className="text-teal-900">{recipientName}</span>?
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Se descontará de tu saldo GoCoins. No se cobra PocketCash en este paso.
                </p>
              </div>
              <div className="flex flex-col w-full gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStep('confirm_age')}
                  className="w-full py-3.5 rounded-2xl bg-teal-600 text-white font-bold shadow-md hover:bg-teal-700 transition-colors"
                >
                  Continuar
                </button>
                <button
                  type="button"
                  onClick={() => setStep('grid')}
                  className="w-full py-3.5 rounded-2xl border border-slate-200 bg-white text-slate-600 font-semibold hover:bg-slate-50 transition-colors"
                >
                  Volver
                </button>
              </div>
            </div>
          )}

          {step === 'confirm_age' && effectiveAmount != null && (
            <div className="p-6 flex flex-col items-center text-center space-y-5 bg-white">
              <div className="w-14 h-14 rounded-2xl bg-teal-50 flex items-center justify-center border border-teal-100">
                <Gift className="w-7 h-7 text-teal-700" />
              </div>
              <div className="space-y-3">
                <h3 className="text-base font-bold text-slate-900 leading-relaxed">
                  Confirmo ser mayor de edad y acepto enviar esta donación de GoCoins.
                </h3>
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Total</span>
                  <span className="text-sm font-black text-teal-700 tabular-nums">
                    {effectiveAmount.toLocaleString('es-MX')} GC
                  </span>
                </div>
              </div>
              <div className="flex flex-col w-full gap-2 pt-2">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => void sendGift()}
                  className="w-full py-3.5 rounded-2xl bg-emerald-600 text-white font-bold flex items-center justify-center gap-2 shadow-md hover:bg-emerald-700 disabled:opacity-60"
                >
                  {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Acepto y donar'}
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => setStep('confirm_gift')}
                  className="w-full py-3.5 rounded-2xl border border-slate-200 bg-white text-slate-600 font-semibold disabled:opacity-50"
                >
                  Volver
                </button>
              </div>
            </div>
          )}
        </div>

        {!token && step === 'grid' && (
          <p className="text-center text-[11px] text-slate-500 px-4 py-3 bg-white border-t border-slate-100">
            Inicia sesión para donar GoCoins.
          </p>
        )}
      </div>
    </>
  );
}
