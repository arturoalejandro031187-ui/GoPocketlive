'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { X, Loader2, ChevronRight } from 'lucide-react';
import { GoCoinSVG } from '@/components/gocoins/GoCoinSVG';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';
import { GOCOINS_GIFT_MAX } from '@/lib/gocoins/packages';

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface GiftItem {
  id: string;
  name: string;
  emoji: string | null;
  price_coins: number;
  rarity: string | null;
  animation_key?: string | null;
  media_url?: string | null;
}

type Props = {
  open: boolean;
  onClose: () => void;
  sessionId: string;
  hostId: string;
  recipientName: string;
  token: string | null;
};

// ─── Rareza / badge ───────────────────────────────────────────────────────────

const RARITY_STYLES: Record<string, string> = {
  legendary: 'bg-amber-400/20 text-amber-300 border-amber-400/40',
  epic: 'bg-purple-400/20 text-purple-300 border-purple-400/40',
  rare: 'bg-blue-400/20 text-blue-300 border-blue-400/40',
  common: 'bg-white/10 text-white/60 border-white/20',
};

const RARITY_LABELS: Record<string, string> = {
  legendary: '★ Legendario',
  epic: '◆ Épico',
  rare: '● Raro',
  common: 'Común',
};

// ─── Animación flotante al enviar ─────────────────────────────────────────────

const MAX_LIVE_GIFT_UNITS = 999;

function maxLiveGiftUnits(unitPrice: number, balance: number | null): number {
  const u = Math.max(1, Math.floor(unitPrice));
  const cap = Math.min(MAX_LIVE_GIFT_UNITS, Math.floor(GOCOINS_GIFT_MAX / u));
  if (balance == null || !Number.isFinite(balance)) return Math.max(1, cap);
  if (balance < u) return 0;
  return Math.max(1, Math.min(cap, Math.floor(balance / u)));
}

interface GiftAnimOverlayProps {
  gift: GiftItem;
  /** Total cobrado (unidad × cantidad). */
  totalCoinsCharged?: number;
  onDone: () => void;
}

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 45000): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

function isVideoGiftUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  return /\.(webm|mp4|mov|m4v)(\?|$)/i.test(url.trim());
}

function GiftAnimOverlay({ gift, totalCoinsCharged, onDone }: GiftAnimOverlayProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const timer = setTimeout(onDone, 4200);
    return () => clearTimeout(timer);
  }, [onDone]);

  // Prioridad: media_url si es video real (webm/mp4...), luego animation_key si ya es URL de video.
  // Ojo: animation_key suele ser solo un slug (ej: "zorro-dj"), no una URL reproducible.
  const videoSrc = isVideoGiftUrl(gift.media_url)
    ? gift.media_url
    : (isVideoGiftUrl(gift.animation_key) ? gift.animation_key : null);

  return (
    <div className="pointer-events-none fixed inset-0 z-[200] flex items-center justify-center">
      {videoSrc ? (
        <video
          ref={videoRef}
          src={videoSrc}
          autoPlay
          muted
          playsInline
          className="w-64 h-64 object-contain drop-shadow-2xl"
          style={{ background: 'transparent', mixBlendMode: 'screen' }}
          onEnded={onDone}
        />
      ) : gift.media_url ? (
        <img
          src={gift.media_url}
          alt={gift.name}
          className="w-64 h-64 object-contain drop-shadow-2xl animate-bounce"
        />
      ) : (
        <span className="text-9xl animate-bounce">{gift.emoji || '🎁'}</span>
      )}
      <div className="absolute bottom-24 left-0 right-0 flex justify-center">
        <div className="bg-black/70 backdrop-blur-sm rounded-2xl px-6 py-3 text-center">
          <p className="text-white font-black text-lg">{gift.name}</p>
          <p className="text-pink-400 font-bold text-sm">
            {(totalCoinsCharged ?? gift.price_coins).toLocaleString('es-MX')} GoCoins
          </p>
        </div>
      </div>
    </div>
  );
}

// ─── Panel principal ──────────────────────────────────────────────────────────

export default function LiveGiftPanel({
  open,
  onClose,
  sessionId,
  hostId,
  recipientName,
  token,
}: Props) {
  const [catalog, setCatalog] = useState<GiftItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const [loadingBalance, setLoadingBalance] = useState(false);
  const [selected, setSelected] = useState<GiftItem | null>(null);
  const [giftQty, setGiftQty] = useState(1);
  const [step, setStep] = useState<'grid' | 'confirm' | 'age'>('grid');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentAnim, setSentAnim] = useState<{ gift: GiftItem; totalCoins: number } | null>(null);

  // ── Cargar catálogo ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!open || catalog.length > 0) return;
    setLoadingCatalog(true);
    fetchWithTimeout('/api/live/gift-catalog?compact=1')
      .then((r) => r.json())
      .then((d) => { if (d.gifts) setCatalog(d.gifts); })
      .catch(() => {
        logClientUiIssue({ eventType: 'ui_live_gift_catalog_error' });
      })
      .finally(() => setLoadingCatalog(false));
  }, [open, catalog.length]);

  // ── Cargar saldo ─────────────────────────────────────────────────────────
  const loadBalance = useCallback(async () => {
    if (!token) return;
    setLoadingBalance(true);
    try {
      const res = await fetchWithTimeout('/api/wallet/gocoins', {
        headers: { authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setBalance(typeof data.balance === 'number' ? data.balance : 0);
    } catch {
      logClientUiIssue({ eventType: 'ui_live_gift_balance_error' });
      setBalance(null);
    } finally {
      setLoadingBalance(false);
    }
  }, [token]);

  useEffect(() => {
    if (open) {
      setStep('grid');
      setSelected(null);
      setGiftQty(1);
      setError(null);
      void loadBalance();
    }
  }, [open, loadBalance]);

  useEffect(() => {
    if (!open || !selected) return;
    if (step !== 'confirm' && step !== 'age') return;
    const maxU = maxLiveGiftUnits(selected.price_coins, balance);
    setGiftQty((prev) => {
      if (maxU < 1) return Math.max(1, prev);
      return Math.min(Math.max(1, prev), maxU);
    });
  }, [open, selected, balance, step]);

  // ── Enviar regalo ─────────────────────────────────────────────────────────
  const sendGift = async () => {
    if (!token || !selected) return;
    const unit = Math.max(1, Math.floor(selected.price_coins));
    const maxU = maxLiveGiftUnits(unit, balance);
    if (maxU < 1 || giftQty < 1 || giftQty > maxU) {
      setError('Cantidad inválida o saldo insuficiente');
      return;
    }
    const total = unit * giftQty;
    setSending(true);
    setError(null);
    try {
      const res = await fetchWithTimeout('/api/live/gifts', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          session_id: sessionId,
          host_id: hostId,
          is_gift: true,
          gocoins: total,
          amount: total,
          gift_id: selected.id,
          quantity: giftQty,
        }),
      });
      const text = await res.text();
      let data: Record<string, any> = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = {};
      }
      if (!res.ok) {
        setError(data.error || 'No se pudo enviar el regalo');
        setStep('grid');
        return;
      }
      setSentAnim({ gift: selected, totalCoins: total });
      onClose();
    } catch {
      logClientUiIssue({ eventType: 'ui_live_gift_send_error' });
      setError('Error de red');
      setStep('grid');
    } finally {
      setSending(false);
    }
  };

  const liveGiftUnit = selected ? Math.max(1, Math.floor(selected.price_coins)) : 0;
  const liveGiftMaxUnits = liveGiftUnit > 0 ? maxLiveGiftUnits(liveGiftUnit, balance) : 0;
  const liveGiftLineTotal = liveGiftUnit * giftQty;
  const liveGiftQtyOk = liveGiftMaxUnits >= 1 && giftQty >= 1 && giftQty <= liveGiftMaxUnits;

  if (sentAnim) {
    return (
      <GiftAnimOverlay
        gift={sentAnim.gift}
        totalCoinsCharged={sentAnim.totalCoins}
        onDone={() => setSentAnim(null)}
      />
    );
  }

  if (!open) return null;

  return (
    <>
      <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="fixed z-[101] left-0 right-0 bottom-0 bg-[#0f0f0f] rounded-t-[28px] flex flex-col max-h-[85vh] md:left-1/2 md:right-auto md:-translate-x-1/2 md:w-[min(980px,calc(100vw-24px))] md:bottom-3 md:rounded-[28px]">

        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-white/10 shrink-0">
          <div>
            <h2 className="text-white font-black text-lg">Enviar regalo</h2>
            <p className="text-xs text-pink-400 font-bold uppercase tracking-wider">A {recipientName}</p>
          </div>
          <button onClick={onClose} className="w-9 h-9 bg-white/10 rounded-full flex items-center justify-center text-white/70">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Saldo */}
        <div className="mx-4 my-3 bg-gradient-to-r from-teal-900/60 to-teal-800/40 border border-teal-600/30 rounded-2xl px-4 py-3 flex items-center justify-between shrink-0">
          <div>
            <p className="text-[10px] font-black text-teal-400 uppercase tracking-widest">Tu saldo</p>
            <p className="text-white font-black text-xl mt-0.5">
              {loadingBalance ? '...' : (balance?.toLocaleString('es-MX') ?? '—')}
              <span className="text-sm ml-1 text-teal-400">GC</span>
            </p>
          </div>
          <GoCoinSVG size={36} />
        </div>

        {error && (
          <div className="mx-4 mb-2 p-3 bg-red-900/40 border border-red-500/40 rounded-xl text-xs text-red-300 font-bold shrink-0">
            {error}
          </div>
        )}

        {/* Contenido por step */}
        <div className="flex-1 overflow-y-auto px-3 pb-8">

          {step === 'grid' && (
            <>
              {loadingCatalog ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-8 h-8 text-pink-400 animate-spin" />
                </div>
              ) : catalog.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-white/40">
                  <span className="text-5xl mb-3">🎁</span>
                  <p className="text-sm font-bold">Catálogo no disponible</p>
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-2 pt-2">
                  {catalog.map((gift) => {
                    const rarityKey = (gift.rarity || 'common').toLowerCase();
                    const rarityStyle = RARITY_STYLES[rarityKey] || RARITY_STYLES.common;
                    const canAfford = balance == null || balance >= gift.price_coins;

                    return (
                      <button
                        key={gift.id}
                        onClick={() => {
                          setSelected(gift);
                          setGiftQty(1);
                          setStep('confirm');
                        }}
                        disabled={!canAfford}
                        className={`relative flex flex-col items-center rounded-2xl border overflow-hidden transition-all active:scale-95 ${
                          canAfford
                            ? 'bg-white/5 border-white/15 hover:border-pink-500/60 hover:bg-pink-900/20'
                            : 'bg-white/3 border-white/8 opacity-40'
                        }`}
                      >
                        <div className="w-full px-2 pt-2 pb-2 text-center">
                          <div className="text-2xl leading-none mb-1">{gift.emoji || '🎁'}</div>
                          <p className="text-white text-[10px] font-bold leading-tight truncate">{gift.name}</p>
                          <p className="text-pink-400 text-[11px] font-black mt-0.5">{gift.price_coins.toLocaleString('es-MX')} GC</p>
                        </div>
                        {rarityKey !== 'common' && (
                          <span className={`absolute top-1 left-1 text-[8px] font-black px-1.5 py-0.5 rounded-full border ${rarityStyle}`}>
                            {RARITY_LABELS[rarityKey] || rarityKey}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {step === 'confirm' && selected && (
            <div className="flex flex-col items-center py-6 text-center">
              <div className="w-28 h-28 mb-4 relative flex items-center justify-center rounded-3xl bg-white/5 border border-white/10">
                <span className="text-6xl">{selected.emoji || '🎁'}</span>
              </div>
              <h3 className="text-white font-black text-xl mb-1">{selected.name}</h3>
              <p className="text-white/50 text-xs mb-3 px-4">
                {liveGiftUnit.toLocaleString('es-MX')} GoCoins / unidad
              </p>
              <div className="flex items-center justify-center gap-4 mb-4">
                <button
                  type="button"
                  disabled={giftQty <= 1}
                  onClick={() => setGiftQty((q) => Math.max(1, q - 1))}
                  className="h-11 w-11 rounded-2xl border border-white/20 bg-white/10 text-lg font-bold text-white hover:bg-white/15 disabled:opacity-40"
                  aria-label="Menos una unidad"
                >
                  −
                </button>
                <div className="min-w-[3.5rem]">
                  <p className="text-2xl font-black tabular-nums text-white">{giftQty}</p>
                  <p className="text-[9px] text-white/40 font-bold uppercase">uds.</p>
                </div>
                <button
                  type="button"
                  disabled={!liveGiftQtyOk || giftQty >= liveGiftMaxUnits}
                  onClick={() => setGiftQty((q) => Math.min(liveGiftMaxUnits, q + 1))}
                  className="h-11 w-11 rounded-2xl border border-white/20 bg-white/10 text-lg font-bold text-white hover:bg-white/15 disabled:opacity-40"
                  aria-label="Más una unidad"
                >
                  +
                </button>
              </div>
              <p className="text-pink-400 font-black text-lg mb-1">
                Total {liveGiftLineTotal.toLocaleString('es-MX')} GoCoins
              </p>
              {liveGiftMaxUnits >= 1 && (
                <p className="text-white/35 text-[10px] mb-2">
                  Máx. {liveGiftMaxUnits.toLocaleString('es-MX')} con tu saldo
                </p>
              )}
              {liveGiftMaxUnits < 1 && (
                <p className="text-amber-400/90 text-xs mb-2 px-4">Saldo insuficiente para este regalo.</p>
              )}
              <p className="text-white/40 text-xs mb-8 px-4">Esta acción es inmediata y apoya directamente al creador.</p>
              <button
                type="button"
                disabled={!liveGiftQtyOk}
                onClick={() => setStep('age')}
                className="w-full py-4 bg-gradient-to-r from-pink-600 to-rose-500 text-white rounded-2xl font-black text-lg shadow-lg shadow-pink-900/40 active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:pointer-events-none"
              >
                Enviar regalo <ChevronRight className="w-5 h-5" />
              </button>
              <button type="button" onClick={() => setStep('grid')} className="mt-4 text-white/40 font-bold text-sm">
                Volver al catálogo
              </button>
            </div>
          )}

          {step === 'age' && selected && (
            <div className="flex flex-col items-center text-center py-6">
              <span className="text-5xl mb-4">🔞</span>
              <h3 className="text-white font-black text-lg mb-3 leading-tight px-4">
                Confirmo ser mayor de edad y acepto enviar esta donación.
              </h3>
              <p className="text-white/40 text-xs mb-8 px-4">
                Enviarás{' '}
                <span className="text-pink-400 font-bold">
                  {liveGiftLineTotal.toLocaleString('es-MX')} GoCoins
                </span>{' '}
                {giftQty > 1 ? (
                  <span className="text-white/35">
                    ({giftQty}× {liveGiftUnit.toLocaleString('es-MX')} GC){' '}
                  </span>
                ) : null}
                a {recipientName}
              </p>
              <button
                disabled={sending}
                onClick={sendGift}
                className="w-full py-4 bg-gradient-to-r from-emerald-600 to-green-500 text-white rounded-2xl font-black text-lg shadow-lg shadow-emerald-900/40 flex items-center justify-center gap-3 active:scale-95 transition-all disabled:opacity-50"
              >
                {sending ? <Loader2 className="animate-spin w-6 h-6" /> : '✓ Acepto y regalo'}
              </button>
              <button disabled={sending} onClick={() => setStep('confirm')} className="mt-4 text-white/40 font-bold text-sm">
                Volver
              </button>
            </div>
          )}

        </div>
      </div>
    </>
  );
}
