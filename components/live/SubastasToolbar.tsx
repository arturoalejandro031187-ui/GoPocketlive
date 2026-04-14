'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Gavel, Package, Timer, Trophy, Send, Plus, Minus, Play, Pause, RotateCcw } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';

type AuctionStatus = 'idle' | 'live' | 'paused' | 'sold';

type AuctionBid = {
  id: string;
  userId: string;
  bidderName: string;
  amount: number;
  createdAt: string;
};

type AuctionItem = {
  title: string;
  description: string;
  imageUrl: string;
  basePrice: number;
  minStep: number;
};

type AuctionState = {
  status: AuctionStatus;
  item: AuctionItem;
  currentBid: number;
  highestBidder: string | null;
  bids: AuctionBid[];
  endsAt: string | null;
};

type SubastasToolbarProps = {
  sessionId: string;
  isHost: boolean;
};

const DEFAULT_ITEM: AuctionItem = {
  title: 'Producto estrella',
  description: 'Describe aqui el articulo, beneficios, estado y detalles de entrega.',
  imageUrl: '',
  basePrice: 500,
  minStep: 50,
};

const DEFAULT_STATE: AuctionState = {
  status: 'idle',
  item: DEFAULT_ITEM,
  currentBid: 500,
  highestBidder: null,
  bids: [],
  endsAt: null,
};

function money(n: number) {
  return `$${Math.max(0, Number(n) || 0).toLocaleString('es-MX')}`;
}

function initials(name: string) {
  return (name || 'P').trim().slice(0, 2).toUpperCase();
}

export function SubastasToolbar({ sessionId, isHost }: SubastasToolbarProps) {
  const [tab, setTab] = useState<'articulo' | 'pujas' | 'control'>('articulo');
  const [state, setState] = useState<AuctionState>(DEFAULT_STATE);
  const [myName, setMyName] = useState('Espectador');
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [myBid, setMyBid] = useState('');
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const channelRef = useRef<any>(null);

  const publishState = useCallback((next: AuctionState) => {
    channelRef.current?.send({
      type: 'broadcast',
      event: 'auction:state',
      payload: next,
    });
  }, []);

  const applyState = useCallback((next: AuctionState) => {
    const sanitized: AuctionState = {
      ...next,
      item: {
        ...DEFAULT_ITEM,
        ...(next.item || {}),
        basePrice: Math.max(1, Number(next.item?.basePrice) || DEFAULT_ITEM.basePrice),
        minStep: Math.max(1, Number(next.item?.minStep) || DEFAULT_ITEM.minStep),
      },
      currentBid: Math.max(0, Number(next.currentBid) || 0),
      bids: Array.isArray(next.bids) ? next.bids.slice(0, 100) : [],
    };
    setState(sanitized);
  }, []);

  const minNextBid = useMemo(() => {
    const fromCurrent = state.currentBid > 0 ? state.currentBid + state.item.minStep : state.item.basePrice;
    return Math.max(fromCurrent, state.item.basePrice);
  }, [state.currentBid, state.item.basePrice, state.item.minStep]);

  const isAuctionActive = state.status === 'live' || state.status === 'paused';
  const imageUrls = useMemo(
    () =>
      (state.item.imageUrl || '')
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8),
    [state.item.imageUrl],
  );
  const activeImage = imageUrls[activeImageIdx] || imageUrls[0] || '';
  const topBidders = useMemo(() => {
    const bestByUser = new Map<string, AuctionBid>();
    for (const b of state.bids) {
      const prev = bestByUser.get(b.userId);
      if (!prev || b.amount > prev.amount) bestByUser.set(b.userId, b);
    }
    return [...bestByUser.values()].sort((a, b) => b.amount - a.amount).slice(0, 6);
  }, [state.bids]);

  useEffect(() => {
    if (activeImageIdx >= imageUrls.length) setActiveImageIdx(0);
  }, [activeImageIdx, imageUrls.length]);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const user = data.session?.user;
      setMyUserId(user?.id ?? null);
      const meta: any = user?.user_metadata || {};
      setMyName(meta.full_name || meta.nickname || user?.email?.split('@')[0] || 'Espectador');
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!sessionId) return;
    const channel = supabase.channel(`subastas_sync:${sessionId}`, {
      config: { broadcast: { self: true } },
    });
    channelRef.current = channel;

    channel
      .on('broadcast', { event: 'auction:state' }, (msg: any) => {
        if (msg?.payload) applyState(msg.payload as AuctionState);
      })
      .on('broadcast', { event: 'auction:bid' }, (msg: any) => {
        const bid = msg?.payload as AuctionBid | undefined;
        if (!bid || !isHost) return;
        setState((prev) => {
          if (prev.status !== 'live') return prev;
          const amount = Math.floor(Number(bid.amount) || 0);
          const needed = Math.max(prev.item.basePrice, prev.currentBid + prev.item.minStep);
          if (amount < needed) return prev;
          const next: AuctionState = {
            ...prev,
            currentBid: amount,
            highestBidder: bid.bidderName || 'Pujador',
            bids: [{ ...bid, amount }, ...prev.bids].slice(0, 100),
          };
          publishState(next);
          return next;
        });
      })
      .on('broadcast', { event: 'auction:request' }, () => {
        if (isHost) publishState(state);
      })
      .subscribe((status: string) => {
        if (status === 'SUBSCRIBED') {
          if (isHost) publishState(state);
          else channel.send({ type: 'broadcast', event: 'auction:request', payload: {} });
        }
      });

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [sessionId, isHost, applyState, publishState, state]);

  useEffect(() => {
    if (!state.endsAt || state.status === 'sold' || state.status === 'idle') {
      setTimeLeft(0);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.floor((new Date(state.endsAt!).getTime() - Date.now()) / 1000));
      setTimeLeft(left);
      if (left <= 0 && isHost && state.status === 'live') {
        setState((prev) => {
          const next: AuctionState = { ...prev, status: 'paused' };
          publishState(next);
          return next;
        });
      }
    };
    tick();
    const i = setInterval(tick, 1000);
    return () => clearInterval(i);
  }, [state.endsAt, state.status, isHost, publishState]);

  const startAuction = () => {
    if (!isHost) return;
    setState((prev) => {
      const initial = Math.max(prev.item.basePrice, prev.currentBid || prev.item.basePrice);
      const next: AuctionState = {
        ...prev,
        status: 'live',
        currentBid: initial,
        highestBidder: null,
        bids: [],
        endsAt: new Date(Date.now() + 60_000).toISOString(),
      };
      publishState(next);
      return next;
    });
  };

  const pauseAuction = () => {
    if (!isHost) return;
    setState((prev) => {
      const next: AuctionState = { ...prev, status: prev.status === 'paused' ? 'live' : 'paused' };
      publishState(next);
      return next;
    });
  };

  const extendAuction = (secs: number) => {
    if (!isHost || !isAuctionActive) return;
    setState((prev) => {
      const currentEnd = prev.endsAt ? new Date(prev.endsAt).getTime() : Date.now();
      const next: AuctionState = { ...prev, endsAt: new Date(currentEnd + secs * 1000).toISOString() };
      publishState(next);
      return next;
    });
  };

  const finishSold = () => {
    if (!isHost) return;
    setState((prev) => {
      const next: AuctionState = { ...prev, status: 'sold' };
      publishState(next);
      return next;
    });
  };

  const resetAuction = () => {
    if (!isHost) return;
    const next: AuctionState = {
      ...DEFAULT_STATE,
      item: { ...state.item },
      currentBid: state.item.basePrice,
    };
    setState(next);
    publishState(next);
  };

  const sendBid = () => {
    const amount = Math.floor(Number(myBid) || 0);
    if (!myUserId || amount < minNextBid || state.status !== 'live') return;
    const bid: AuctionBid = {
      id: `bid-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      userId: myUserId,
      bidderName: myName,
      amount,
      createdAt: new Date().toISOString(),
    };
    channelRef.current?.send({ type: 'broadcast', event: 'auction:bid', payload: bid });
    setMyBid('');
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="mx-3 mt-3 mb-2 rounded-2xl border border-orange-500/30 bg-gradient-to-r from-orange-700/25 to-amber-600/20 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Gavel className="w-4 h-4 text-orange-300 shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-widest text-orange-200">Subastas Live</p>
              <p className="text-[10px] text-orange-100/70 truncate">{state.item.title || 'Articulo sin titulo'}</p>
            </div>
          </div>
          <span className={`text-[10px] font-black px-2 py-1 rounded-full border ${
            state.status === 'live'
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
              : state.status === 'sold'
                ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                : 'bg-white/10 text-white/70 border-white/20'
          }`}>
            {state.status === 'live' ? 'EN VIVO' : state.status === 'paused' ? 'PAUSADA' : state.status === 'sold' ? 'VENDIDO' : 'LISTA'}
          </span>
        </div>
      </div>

      <div className="mx-3 mb-2 rounded-xl border border-white/10 bg-white/5 p-2">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-black/30 p-2">
            <p className="text-[9px] uppercase tracking-widest text-gray-400">Puja actual</p>
            <p className="text-sm font-black text-emerald-300">{money(state.currentBid)}</p>
          </div>
          <div className="rounded-lg bg-black/30 p-2">
            <p className="text-[9px] uppercase tracking-widest text-gray-400">Min. siguiente</p>
            <p className="text-sm font-black text-white">{money(minNextBid)}</p>
          </div>
          <div className="rounded-lg bg-black/30 p-2">
            <p className="text-[9px] uppercase tracking-widest text-gray-400">Tiempo</p>
            <p className="text-sm font-black text-orange-300">{`${Math.floor(timeLeft / 60)}:${String(timeLeft % 60).padStart(2, '0')}`}</p>
          </div>
        </div>
      </div>

      <div className="mx-3 mb-2 rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-[#0d1117] to-[#131a22] p-2.5">
        <div className="rounded-xl overflow-hidden border border-white/10 bg-black/40">
          {activeImage ? (
            <img src={activeImage} alt={state.item.title} className="w-full h-40 object-cover" />
          ) : (
            <div className="w-full h-40 flex items-center justify-center text-gray-500 text-xs">Sube fotos del producto para atraer pujas</div>
          )}
        </div>
        {imageUrls.length > 1 && (
          <div className="mt-2 flex gap-1.5 overflow-x-auto">
            {imageUrls.map((url, idx) => (
              <button
                key={`${url}-${idx}`}
                onClick={() => setActiveImageIdx(idx)}
                className={`h-12 w-12 rounded-lg overflow-hidden border shrink-0 ${idx === activeImageIdx ? 'border-emerald-400' : 'border-white/15'}`}
                title={`Foto ${idx + 1}`}
              >
                <img src={url} alt="" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}
        <div className="mt-2 rounded-xl border border-white/10 bg-black/30 p-2.5">
          <p className="text-[10px] uppercase tracking-widest text-emerald-300 font-black">Articulo en venta</p>
          <p className="text-sm font-black text-white mt-1">{state.item.title || 'Articulo sin titulo'}</p>
          <p className="text-[11px] text-gray-300 mt-1 line-clamp-2">{state.item.description}</p>
        </div>
        <div className="mt-2 rounded-xl border border-white/10 bg-black/30 p-2.5">
          <p className="text-[10px] uppercase tracking-widest text-indigo-300 font-black mb-1.5">Pujadores en vivo</p>
          <div className="space-y-1.5">
            {topBidders.length === 0 && <p className="text-[11px] text-gray-500">Aun no hay pujadores registrados.</p>}
            {topBidders.map((b, idx) => (
              <div key={b.id} className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 px-2 py-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-6 h-6 rounded-full bg-indigo-600/40 border border-indigo-400/40 text-[10px] text-white font-black flex items-center justify-center shrink-0">
                    {initials(b.bidderName)}
                  </div>
                  <p className="text-[11px] text-white font-bold truncate">{b.bidderName}</p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-black text-emerald-300">{money(b.amount)}</p>
                  <p className="text-[9px] text-amber-300">{idx === 0 ? 'Lider' : `#${idx + 1}`}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mx-3 mb-2 flex overflow-x-auto border-b border-white/10">
        {[
          { id: 'articulo', label: 'Articulo', icon: Package },
          { id: 'pujas', label: 'Pujas', icon: Trophy },
          { id: 'control', label: 'Control', icon: Timer },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === (t.id as typeof tab);
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3 py-2 text-[10px] font-black uppercase tracking-wider border-b-2 flex items-center gap-1.5 ${
                active ? 'text-orange-300 border-orange-400' : 'text-gray-500 border-transparent hover:text-gray-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-3 live-scroll space-y-3">
        {tab === 'articulo' && (
          <div className="space-y-2">
            <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
              {state.item.imageUrl ? (
                <img src={state.item.imageUrl} alt={state.item.title} className="w-full h-36 object-cover rounded-lg border border-white/10" />
              ) : (
                <div className="w-full h-36 rounded-lg border border-dashed border-white/15 bg-black/30 flex items-center justify-center text-gray-500 text-xs">
                  Sin imagen del articulo
                </div>
              )}
              <h3 className="text-sm font-black text-white">{state.item.title}</h3>
              <p className="text-[11px] text-gray-300 leading-relaxed">Pega tus fotos del producto, separadas por comas o saltos de linea para verlas en galeria.</p>
            </div>
            {isHost && (
              <div className="rounded-xl border border-white/10 bg-black/30 p-3 space-y-2">
                <input
                  value={state.item.title}
                  onChange={(e) => setState((p) => ({ ...p, item: { ...p.item, title: e.target.value } }))}
                  placeholder="Titulo del articulo"
                  className="w-full rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-white"
                />
                <textarea
                  value={state.item.description}
                  onChange={(e) => setState((p) => ({ ...p, item: { ...p.item, description: e.target.value } }))}
                  placeholder="Descripcion del articulo"
                  rows={3}
                  className="w-full rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-white resize-none"
                />
                <textarea
                  value={state.item.imageUrl}
                  onChange={(e) => setState((p) => ({ ...p, item: { ...p.item, imageUrl: e.target.value } }))}
                  placeholder="URLs imagen del articulo (separar por comas o saltos de linea)"
                  rows={2}
                  className="w-full rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-white resize-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    value={state.item.basePrice}
                    onChange={(e) => setState((p) => ({ ...p, item: { ...p.item, basePrice: Math.max(1, Number(e.target.value) || 1) } }))}
                    className="w-full rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-white"
                    placeholder="Precio base"
                  />
                  <input
                    type="number"
                    value={state.item.minStep}
                    onChange={(e) => setState((p) => ({ ...p, item: { ...p.item, minStep: Math.max(1, Number(e.target.value) || 1) } }))}
                    className="w-full rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-white"
                    placeholder="Incremento minimo"
                  />
                </div>
                <button
                  onClick={() => {
                    const next = {
                      ...state,
                      currentBid: Math.max(state.currentBid, state.item.basePrice),
                    };
                    setState(next);
                    publishState(next);
                  }}
                  className="w-full rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 py-2 text-xs font-black text-white"
                >
                  Publicar articulo en vivo
                </button>
              </div>
            )}
          </div>
        )}

        {tab === 'pujas' && (
          <div className="space-y-2">
            {!isHost && (
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 space-y-2">
                <p className="text-[11px] font-bold text-emerald-300">Haz tu puja en tiempo real</p>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={minNextBid}
                    value={myBid}
                    onChange={(e) => setMyBid(e.target.value)}
                    placeholder={`Minimo ${money(minNextBid)}`}
                    className="flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-xs text-white"
                  />
                  <button
                    onClick={sendBid}
                    disabled={state.status !== 'live' || !myUserId}
                    className="rounded-lg bg-emerald-600 px-3 py-2 text-white disabled:opacity-50"
                    title={myUserId ? 'Enviar puja' : 'Inicia sesion para pujar'}
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
            <div className="rounded-xl border border-white/10 bg-black/30 p-2 space-y-2">
              {state.bids.length === 0 && <p className="text-xs text-gray-500 text-center py-4">Aun no hay pujas registradas</p>}
              {state.bids.map((b, idx) => (
                <div key={b.id} className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 px-2.5 py-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{b.bidderName}</p>
                    <p className="text-[10px] text-gray-500">{new Date(b.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-black text-emerald-300">{money(b.amount)}</p>
                    {idx === 0 && <p className="text-[9px] font-black text-amber-300 uppercase">Lider</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'control' && (
          <div className="space-y-2">
            {isHost ? (
              <div className="rounded-xl border border-white/10 bg-black/30 p-3 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={startAuction} className="rounded-lg bg-emerald-600 py-2 text-[11px] font-black text-white flex items-center justify-center gap-1.5">
                    <Play className="w-3.5 h-3.5" /> Iniciar
                  </button>
                  <button onClick={pauseAuction} className="rounded-lg bg-amber-600 py-2 text-[11px] font-black text-white flex items-center justify-center gap-1.5">
                    <Pause className="w-3.5 h-3.5" /> {state.status === 'paused' ? 'Reanudar' : 'Pausar'}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => extendAuction(30)} className="rounded-lg bg-indigo-600 py-2 text-[11px] font-black text-white flex items-center justify-center gap-1.5">
                    <Plus className="w-3.5 h-3.5" /> +30s
                  </button>
                  <button onClick={() => extendAuction(-10)} className="rounded-lg bg-slate-700 py-2 text-[11px] font-black text-white flex items-center justify-center gap-1.5">
                    <Minus className="w-3.5 h-3.5" /> -10s
                  </button>
                </div>
                <button onClick={finishSold} className="w-full rounded-lg bg-gradient-to-r from-amber-500 to-yellow-500 py-2 text-[11px] font-black text-black">
                  Marcar como vendido
                </button>
                <button onClick={resetAuction} className="w-full rounded-lg border border-white/20 bg-white/5 py-2 text-[11px] font-black text-white flex items-center justify-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5" /> Reiniciar subasta
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-white/10 bg-black/30 p-3 space-y-1">
                <p className="text-xs text-gray-300">Sigue la subasta en vivo y sube tu puja para liderar.</p>
                <p className="text-xs text-gray-500">Lider actual: <span className="text-white font-bold">{state.highestBidder || 'Sin lider'}</span></p>
                <p className="text-xs text-gray-500">Puja actual: <span className="text-emerald-300 font-black">{money(state.currentBid)}</span></p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
