'use client';

/**
 * /live/go — Live simple para exploradores móviles (iOS Safari, Android Chrome).
 *
 * Usa getUserMedia() nativo del browser + WHIP para transmitir.
 * NO requiere LiveKit SDK, OBS ni herramientas de PC.
 * Solo cámara, micrófono, chat y regalos — igual que TikTok Live.
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { supabase, supabaseLiveBrowser } from '@/lib/supabase/client';

/** Base del sitio (ej. https://live.gopocket.com.mx). Vacío = mismo origen. */
const API = (process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/$/, '');
const LIVEKIT_HTTP = 'https://livekit.gopocket.com.mx';

/** Live genérico estilo TikTok: sin herramientas de podcast, venta, rifa, etc. */
const MOBILE_SIMPLE_EVENT_TYPE = 'streamer';

interface ChatMsg { id: string; message: string; user: string }

function isIOSSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|Chrome/.test(ua);
  return isIOS && isSafari;
}

function GiftVideoOverlay({
  src,
  onDone,
}: {
  src: string;
  onDone: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const [useCanvasKeying, setUseCanvasKeying] = useState(false);

  useEffect(() => {
    setUseCanvasKeying(isIOSSafari());
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video) return;

    const stop = () => {
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };

    const endHandler = () => {
      stop();
      onDone();
    };
    video.addEventListener('ended', endHandler);
    video.addEventListener('error', endHandler);

    // Fallback iOS Safari: chroma key de negro en canvas
    if (useCanvasKeying && canvas) {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        video.play().catch(() => {});
        return () => {
          video.removeEventListener('ended', endHandler);
          video.removeEventListener('error', endHandler);
          stop();
        };
      }

      const draw = () => {
        if (!video.videoWidth || !video.videoHeight) {
          rafRef.current = requestAnimationFrame(draw);
          return;
        }
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const d = frame.data;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i];
          const g = d[i + 1];
          const b = d[i + 2];
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const spread = max - min;
          const isNearNeutralDark = max < 3 && spread <= 1;
          // Solo quitar negro casi puro y neutro (evita lavar colores oscuros del personaje).
          if (isNearNeutralDark) {
            d[i + 3] = 0;
          }
        }
        ctx.putImageData(frame, 0, 0);
        rafRef.current = requestAnimationFrame(draw);
      };

      const start = () => {
        video.play().catch(() => {});
        rafRef.current = requestAnimationFrame(draw);
      };
      if (video.readyState >= 2) start();
      else video.addEventListener('loadeddata', start, { once: true });
    } else {
      video.play().catch(() => {});
    }

    return () => {
      video.removeEventListener('ended', endHandler);
      video.removeEventListener('error', endHandler);
      stop();
    };
  }, [src, onDone, useCanvasKeying]);

  return (
    <div style={css.giftVideoOverlay}>
      <video
        ref={videoRef}
        src={src}
        autoPlay
        muted
        playsInline
        style={useCanvasKeying ? css.giftVideoSourceHidden : css.giftVideo}
      />
      {useCanvasKeying && <canvas ref={canvasRef} style={css.giftVideoCanvas} />}
    </div>
  );
}

function getViewerId(sessionId: string): string {
  const key = `live_mobile_viewer_id_${sessionId}`;
  const createUuid = () => {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
    return `00000000-0000-4000-8000-${Date.now().toString(16).slice(-12).padStart(12, '0')}`;
  };
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const created = createUuid();
    sessionStorage.setItem(key, created);
    return created;
  } catch {
    return createUuid();
  }
}

function isGiftVideoMediaUrl(url: string): boolean {
  const path = url.split('?')[0].toLowerCase();
  return path.endsWith('.webm') || path.endsWith('.mp4') || path.endsWith('.mov') || path.endsWith('.m4v');
}

/**
 * Espera a que RTCPeerConnection termine la recolección de candidatos ICE
 * antes de enviar el SDP al endpoint WHIP, evitando el error
 * "Failed to ping without candidate pairs".
 */
async function waitForIceGatheringComplete(
  pc: RTCPeerConnection,
  timeoutMs = 4000,
): Promise<void> {
  if (pc.iceGatheringState === 'complete') return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      pc.removeEventListener('icegatheringstatechange', onChange);
      resolve();
    }, timeoutMs);
    const onChange = () => {
      if (pc.iceGatheringState === 'complete') {
        clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', onChange);
        resolve();
      }
    };
    pc.addEventListener('icegatheringstatechange', onChange);
  });
}

/**
 * Elimina candidatos ICE IPv6 del SDP antes de enviarlo al ingress.
 * El servidor Hetzner no tiene rutas IPv6 funcionales desde Docker,
 * por lo que candidatos IPv6 provocan "sendto: network is unreachable"
 * y colapsan la negociacion ICE. Solo dejamos IPv4 (typ host/srflx).
 */
function filterSdpIpv6(sdp: string): string {
  return sdp
    .split('\n')
    .filter(line => {
      if (!line.startsWith('a=candidate:')) return true;
      // Descartar candidatos con direcciones IPv6 (contienen ":")
      const parts = line.split(' ');
      const addr = parts[4] ?? '';
      return !addr.includes(':');
    })
    .join('\n');
}

async function postWhipOffer(
  whipUrl: string,
  livekitToken: string,
  appAuthToken: string,
  offerSdp: string,
) {
  const resp = await fetch(`${API}/api/live/whip-proxy`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${appAuthToken}`,
    },
    body: JSON.stringify({
      url: whipUrl,
      sdp: offerSdp,
      livekit_token: livekitToken,
    }),
  });
  const payload = await resp.json().catch(() => ({} as any));
  if (resp.ok && payload?.ok && typeof payload?.sdp === 'string') {
    return { ok: true as const, sdp: payload.sdp, urlTried: whipUrl };
  }
  return {
    ok: false as const,
    status: Number(payload?.status ?? resp.status ?? 0),
    detail: typeof payload?.detail === 'string' ? payload.detail : 'Error en proxy WHIP',
  };
}

export default function MobileLivePage() {
  const router = useRouter();

  // ── Auth ────────────────────────────────────────────────────────────────────
  const [token, setToken]     = useState<string | null>(null);
  const [userId, setUserId]   = useState<string | null>(null);
  useEffect(() => {
    // Redirigir a PC Studio si no es móvil
    const ua = navigator.userAgent;
    const isMobile = /iPhone|iPad|iPod|Android/i.test(ua);
    if (!isMobile) {
        router.replace('/live/preview?event_type=venta_live');
        return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setToken(data.session?.access_token ?? null);
      setUserId(data.session?.user?.id ?? null);
    });
  }, [router]);

  // ── Setup state ─────────────────────────────────────────────────────────────
  const [step, setStep]           = useState<'setup' | 'live'>('setup');
  const [title, setTitle]         = useState('');
  const [sessionId, setSessionId] = useState<string | null>(null);

  // ── Live state ──────────────────────────────────────────────────────────────
  const [status, setStatus]       = useState<'connecting' | 'live' | 'error'>('connecting');
  const [isMuted, setIsMuted]     = useState(false);
  const [isCamOff, setIsCamOff]   = useState(false);
  const [viewers, setViewers]     = useState(0);
  const [seconds, setSeconds]     = useState(0);
  const [messages, setMessages]   = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [giftVideoQueue, setGiftVideoQueue] = useState<{ id: string; src: string }[]>([]);
  const [setupCameraReady, setSetupCameraReady] = useState(false);
  const [setupCameraError, setSetupCameraError] = useState<string | null>(null);

  const videoRef   = useRef<HTMLVideoElement>(null);
  const setupVideoRef = useRef<HTMLVideoElement>(null);
  const streamRef  = useRef<MediaStream | null>(null);
  const pcRef      = useRef<RTCPeerConnection | null>(null);
  const timerRef   = useRef<ReturnType<typeof setInterval> | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const startingRef = useRef(false); // evita doble llamada a startLive
  const seenGiftEventIdsRef = useRef<Set<string>>(new Set());
  const seenGiftVideoIdsRef = useRef<Set<string>>(new Set());

  // ── Timer ───────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (status === 'live') {
      timerRef.current = setInterval(() => setSeconds(s => s + 1), 1000);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [status]);

  const fmt = (s: number) => {
    const m = Math.floor(s / 60);
    return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };

  // ── Preview de cámara en setup (se enciende desde la primera pantalla) ─────
  useEffect(() => {
    if (!userId || step !== 'setup') return;
    let cancelled = false;

    const ensurePreview = async () => {
      try {
        if (!streamRef.current) {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: true,
          });
          if (cancelled) {
            stream.getTracks().forEach(t => t.stop());
            return;
          }
          streamRef.current = stream;
        }

        if (setupVideoRef.current) {
          setupVideoRef.current.srcObject = streamRef.current;
          setupVideoRef.current.muted = true;
          void setupVideoRef.current.play().catch(() => {});
        }
        setSetupCameraReady(true);
        setSetupCameraError(null);
      } catch (e: any) {
        if (cancelled) return;
        setSetupCameraReady(false);
        setSetupCameraError(e?.message || 'No se pudo activar la camara');
      }
    };

    void ensurePreview();
    return () => { cancelled = true; };
  }, [userId, step]);

  // ── Create session + connect WHIP ────────────────────────────────────────────
  const startLive = async () => {
    if (!title.trim() || !token) return;
    if (startingRef.current) return; // bloquear doble tap
    startingRef.current = true;

    // 1. Crear sesión (mismo contrato que /live/preview → POST /api)
    const res = await fetch(`${API}/api`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        title: title.trim(),
        event_type: MOBILE_SIMPLE_EVENT_TYPE,
        broadcast_mode: 'browser',
        access_type: 'public',
        product_ids: [],
      }),
    });
    const data = await res.json();
    const sid = data?.session?.id as string | undefined;
    if (!res.ok || !sid) {
      alert(data?.error || 'Error al crear el live');
      return;
    }
    setSessionId(sid);
    setStep('live');

    // 2. Obtener token WHIP del host
    let whipToken = token;
    let whipUrl = '';
    try {
      const tr = await fetch(`${API}/api/live/whip-token?session_id=${encodeURIComponent(sid)}&role=host`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const td = await tr.json();
      if (td.token) whipToken = td.token;
      if (typeof td?.whip_url === 'string' && td.whip_url.trim()) {
        whipUrl = td.whip_url.trim();
      } else if (typeof td?.stream_key === 'string' && td.stream_key.trim()) {
        whipUrl = `${LIVEKIT_HTTP}/whip/${td.stream_key.trim()}`;
      }
    } catch (e) {
      console.error('[LiveGo] Error obteniendo whip-token', e);
      startingRef.current = false;
      alert('Error al conectar con el servidor. Intenta de nuevo.');
      return;
    }
    if (!whipUrl) {
      startingRef.current = false;
      alert('No se pudo obtener la URL de transmisión. Intenta de nuevo.');
      return;
    }

    // 3. Reutilizar cámara/micrófono ya abiertos en setup (o abrir si faltan)
    try {
      const stream = streamRef.current ?? await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true,
      });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.muted = true; }

      // 4. WHIP via RTCPeerConnection nativo del browser
      const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
      pcRef.current = pc;
      stream.getTracks().forEach(t => pc.addTrack(t, stream));

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const ua = navigator.userAgent;
      const isMobile = /iPhone|iPad|iPod|Android/i.test(ua);
      if (!isMobile) {
        router.replace('/live/preview?event_type=venta_live');
        return;
      }

      // Esperar a que ICE gathering termine ANTES de enviar el offer al WHIP.
      // Sin esto, el SDP sale sin candidatos y el Ingress no puede
      // formar pares ICE → "Failed to ping without candidate pairs".
      await waitForIceGatheringComplete(pc, 4000);

      // Filtrar candidatos IPv6: el ingress no tiene ruta IPv6 desde Docker.
      // Solo enviamos candidatos IPv4 para que ICE tenga exito.
      const rawSdp = pc.localDescription?.sdp || offer.sdp || '';
      const finalSdp = filterSdpIpv6(rawSdp);
      const candidateCount = (finalSdp.match(/^a=candidate:/gm) || []).length;
      console.log(`[LiveGo] SDP candidates IPv4: ${candidateCount} (IPv6 filtrados)`);

      // PASO 5: POST al endpoint WHIP
      let whipResult: Awaited<ReturnType<typeof postWhipOffer>>;
      try {
        whipResult = await postWhipOffer(whipUrl, whipToken, token, finalSdp);
      } catch (fetchErr: any) {
        const msg = fetchErr instanceof Error ? fetchErr.message : String(fetchErr);
        setStatus('error');
        alert(
          `Error de red al enviar SDP (fetch failed).\n` +
          `ICE candidates en SDP: ${candidateCount}\n` +
          `URL: ${whipUrl.slice(0, 80)}\n` +
          `Error: ${msg.slice(0, 150)}`
        );
        return;
      }

      if (whipResult.ok) {
        const answerSdp = whipResult.sdp;
        await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
        setStatus('live');

        // Arrancar egress HLS en background para que el feed del muro
        // muestre el video en vivo (no negro). No bloqueante.
        setTimeout(() => {
          fetch(`${API}/api/egress/start`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ session_id: sid, auto: true }),
          }).catch(() => { /* silencioso: el live no depende del egress */ });
        }, 5000); // Esperar 5s para que LiveKit tenga el track activo
      } else {
        console.warn('[LiveGo] WHIP error', whipResult.status, whipResult.detail);
        setStatus('error');
        const detail = (whipResult.detail || '').toString().slice(0, 220);
        alert(
          `WHIP respondió ${whipResult.status || 'error'}.\n` +
          `ICE candidates: ${candidateCount}\n` +
          (detail ? `Detalle: ${detail}` : 'Sin detalle.')
        );
        await fetch(`${API}/api/live`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ session_id: sid, action: 'end' }),
        }).catch(() => {});
      }
    } catch (err) {
      console.error('[LiveGo] error', err);
      setStatus('error');
      const msg = err instanceof Error ? err.message : String(err || 'desconocido');
      alert(`Error en camara/microfono o WebRTC:\n${msg.slice(0, 220)}`);
    } finally {
      startingRef.current = false;
    }
  };

  // ── Polling chat + viewers (APIs propias — evitan fallo del cliente Supabase separado) ───
  useEffect(() => {
    if (!sessionId) return;
    let gone = false;
    const seenMsgIds = new Set<string>();

    const pollChat = async () => {
      if (gone) return;
      try {
        const r = await fetch(
          `${API}/api/live/chat?session_id=${encodeURIComponent(sessionId)}&limit=50&_ts=${Date.now()}`,
          { cache: 'no-store' },
        );
        const d = await r.json();
        if (!gone && Array.isArray(d.messages)) {
          const newMsgs = (d.messages as any[]).filter(m => !seenMsgIds.has(m.id));
          if (newMsgs.length) {
            newMsgs.forEach(m => seenMsgIds.add(m.id));
            setMessages(prev => {
              const merged = [...prev];
              for (const m of newMsgs) {
                if (!merged.find(x => x.id === m.id))
                  merged.push({ id: m.id, message: m.message, user: m.profiles?.nickname || m.profiles?.full_name || 'Usuario' });
              }
              return merged.slice(-50);
            });
            setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
          }
        }
      } catch { /* noop */ }
    };

    const pollViewers = async () => {
      if (gone) return;
      try {
        const r = await fetch(`${API}/api/viewers?session_id=${encodeURIComponent(sessionId)}`);
        const d = await r.json();
        if (!gone && typeof d.viewer_count === 'number') setViewers(d.viewer_count);
      } catch { /* noop */ }
    };

    const pollGifts = async () => {
      if (gone) return;
      try {
        const res = await fetch(`${API}/api/live/gifts?session_id=${encodeURIComponent(sessionId)}`, { cache: 'no-store' });
        const data = await res.json().catch(() => ({} as any));
        if (!data?.ok || !Array.isArray(data.gifts)) return;
        for (const g of data.gifts as Array<{ id?: string; user?: string; gift?: string; emoji?: string; mediaUrl?: string | null }>) {
          const gid = String(g?.id || '').trim();
          if (!gid || seenGiftEventIdsRef.current.has(gid)) continue;
          seenGiftEventIdsRef.current.add(gid);
          setMessages(prev => [...prev.slice(-49), { id: `gift-${gid}`, message: `${g?.emoji || '🎁'} ${g?.gift || 'Regalo'}`, user: g?.user || 'Alguien' }]);
          const media = typeof g?.mediaUrl === 'string' ? g.mediaUrl : '';
          if (media && isGiftVideoMediaUrl(media) && !seenGiftVideoIdsRef.current.has(gid)) {
            seenGiftVideoIdsRef.current.add(gid);
            setGiftVideoQueue(prev => [...prev, { id: gid, src: media }]);
          }
          setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
        }
      } catch { /* noop */ }
    };

    void pollChat();
    void pollViewers();
    void pollGifts();
    const chatId = setInterval(pollChat, 3000);
    const viewerId = setInterval(pollViewers, 3000);
    const giftId = setInterval(pollGifts, 2500);
    return () => { gone = true; clearInterval(chatId); clearInterval(viewerId); clearInterval(giftId); };
  }, [sessionId]);

  // ── Tracking robusto de vistas (host incluido) ──────────────────────────────
  useEffect(() => {
    if (!sessionId) return;
    let stopped = false;
    const viewerId = getViewerId(sessionId);

    const postViewerAction = async (action: 'join' | 'heartbeat' | 'leave') => {
      try {
        const res = await fetch(`${API}/api/viewers`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            session_id: sessionId,
            action,
            viewer_id: viewerId,
          }),
        });
        const data = await res.json().catch(() => ({} as { viewer_count?: number }));
        if (!stopped && typeof data.viewer_count === 'number') setViewers(data.viewer_count);
      } catch {
        // noop
      }
    };

    const sendLeaveBeacon = () => {
      const payload = JSON.stringify({ session_id: sessionId, action: 'leave', viewer_id: viewerId });
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const blob = new Blob([payload], { type: 'application/json' });
        navigator.sendBeacon(`${API}/api/viewers`, blob);
        return;
      }
      void postViewerAction('leave');
    };

    void postViewerAction('join');
    void postViewerAction('heartbeat');
    const heartbeatId = setInterval(() => { void postViewerAction('heartbeat'); }, 25_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void postViewerAction('heartbeat');
    };
    const onPageHide = () => sendLeaveBeacon();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      stopped = true;
      clearInterval(heartbeatId);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      sendLeaveBeacon();
    };
  }, [sessionId]);

  // ── Controles ────────────────────────────────────────────────────────────────
  const toggleMute = () => {
    streamRef.current?.getAudioTracks().forEach(t => { t.enabled = isMuted; });
    setIsMuted(v => !v);
  };
  const toggleCam = () => {
    streamRef.current?.getVideoTracks().forEach(t => { t.enabled = isCamOff; });
    setIsCamOff(v => !v);
  };

  const endLive = async () => {
    if (!confirm('¿Terminar el live?')) return;
    streamRef.current?.getTracks().forEach(t => t.stop());
    pcRef.current?.close();
    if (sessionId && token) {
      await fetch(`${API}/api/live`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ session_id: sessionId, action: 'end' }),
      }).catch(() => {});
    }
    router.push('/');
  };

  const sendChat = useCallback(async () => {
    const msg = chatInput.trim();
    if (!msg || !sessionId || !token) return;
    setChatInput('');
    const res = await fetch(`${API}/api/live/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ session_id: sessionId, message: msg }),
    }).catch(() => null);
    if (!res || !res.ok) {
      alert('No se pudo enviar el mensaje al chat');
    }
  }, [chatInput, sessionId, token]);

  // ── NO LOGUEADO ──────────────────────────────────────────────────────────────
  if (!userId) return (
    <div style={css.center}>
      <div style={{ fontSize: 48 }}>🔴</div>
      <p style={css.bigText}>Inicia sesión para hacer un live</p>
      <a href="/login" style={css.pinkBtn}>Iniciar sesión</a>
    </div>
  );

  // ── SETUP ────────────────────────────────────────────────────────────────────
  if (step === 'setup') return (
    <div style={css.setupWrap}>
      <div style={css.setupHeader}>
        <button onClick={() => router.back()} style={css.backBtn}>←</button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={css.redDot} />
          <span style={css.setupTitle}>En vivo</span>
        </div>
      </div>

      {/* Preview cámara (activa desde setup) */}
      <div style={css.camPrev}>
        <video ref={setupVideoRef} autoPlay playsInline muted style={{ ...css.setupVideo, opacity: setupCameraReady ? 1 : 0 }} />
        {!setupCameraReady && (
          <div style={css.camOverlayTextWrap}>
            <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1.8">
              <path d="M23 7l-7 5 7 5V7z" />
              <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
            </svg>
            <p style={{ color: 'rgba(255,255,255,0.45)', fontSize: 12, marginTop: 8, textAlign: 'center', padding: '0 20px', lineHeight: 1.45 }}>
              Activando camara y microfono...
            </p>
          </div>
        )}
      </div>

      <div style={css.formWrap}>
        <label style={css.label}>Título</label>
        <input
          style={css.input}
          value={title}
          onChange={e => setTitle(e.target.value)}
          placeholder="Ej: Charlando con ustedes ✨"
          maxLength={80}
        />
        <p style={css.hint}>
          Live sencillo: quien te ve puede escribir en el chat y enviarte regalos.
        </p>
        {setupCameraError && (
          <p style={css.errorHint}>
            No se pudo abrir la camara: {setupCameraError}
          </p>
        )}

        <button
          onClick={startLive}
          disabled={title.trim().length < 3 || !setupCameraReady}
          style={{ ...css.startBtn, ...((title.trim().length < 3 || !setupCameraReady) ? css.startBtnDisabled : {}) }}
        >
          <span style={css.startDot} />
          Iniciar Live ahora
        </button>
      </div>
    </div>
  );

  // ── LIVE ─────────────────────────────────────────────────────────────────────
  return (
    <div style={css.liveWrap}>
      <video ref={videoRef} autoPlay playsInline style={css.video} />
      <div style={css.videoOverlay} />

      {/* Top bar */}
      <div style={css.topBar}>
        {status === 'live' ? (
          <>
            <div style={css.liveBadge}><span style={css.liveDot2} />EN VIVO</div>
            <div style={css.timerBadge}>{fmt(seconds)}</div>
          </>
        ) : (
          <div style={css.connectingBadge}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ marginRight: 5, opacity: 0.7 }}><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            Conectando…
          </div>
        )}
        <div style={{ flex: 1 }} />
        {/* Viewers */}
        <div style={css.viewersBadge}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: 4 }}><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
          {viewers}
        </div>
        <button onClick={endLive} style={css.endBtn} title="Terminar live">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>

      {/* Chat flotante estilo TikTok */}
      <div style={css.chatArea}>
        {messages.slice(-14).map(m => (
          <div key={m.id} style={css.chatRow}>
            <span style={css.chatUser}>{m.user}</span>
            <span style={css.chatText}> {m.message}</span>
          </div>
        ))}
        <div ref={chatEndRef} />
      </div>

      {giftVideoQueue[0] && (
        <GiftVideoOverlay
          src={giftVideoQueue[0].src}
          onDone={() => setGiftVideoQueue(prev => prev.slice(1))}
        />
      )}

      {/* Barra de controles */}
      <div style={css.controls}>
        {/* Mic */}
        <button onClick={toggleMute} style={{ ...css.ctrlBtn, ...(isMuted ? css.ctrlBtnRed : {}) }} title={isMuted ? 'Activar micro' : 'Silenciar'}>
          {isMuted ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="1" y1="1" x2="23" y2="23"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"/><path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
          )}
        </button>
        {/* Cam */}
        <button onClick={toggleCam} style={{ ...css.ctrlBtn, ...(isCamOff ? css.ctrlBtnRed : {}) }} title={isCamOff ? 'Activar cámara' : 'Apagar cámara'}>
          {isCamOff ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="1" y1="1" x2="23" y2="23"/><path d="M21 21H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3m3-3h6l2 3h2a2 2 0 0 1 2 2v9.34"/><circle cx="12" cy="13" r="3" strokeDasharray="3 3"/></svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>
          )}
        </button>
        {/* Input chat */}
        <div style={css.chatInputWrap}>
          <input
            style={css.chatInput}
            value={chatInput}
            onChange={e => setChatInput(e.target.value)}
            placeholder="Escribe al chat…"
            onKeyDown={e => e.key === 'Enter' && sendChat()}
          />
          {chatInput.trim() && (
            <button onClick={sendChat} style={css.sendBtn}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Estilos ────────────────────────────────────────────────────────────────────
const css: Record<string, React.CSSProperties> = {
  center: { minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, backgroundColor: '#0a0a0f', color: '#fff', padding: 24 },
  bigText: { fontSize: 16, fontWeight: 700, textAlign: 'center' },
  pinkBtn: { backgroundColor: '#e91e63', color: '#fff', borderRadius: 14, padding: '12px 28px', fontWeight: 800, fontSize: 15, textDecoration: 'none' },

  setupWrap: { minHeight: '100dvh', backgroundColor: '#fff', display: 'flex', flexDirection: 'column' },
  setupHeader: { display: 'flex', alignItems: 'center', gap: 12, padding: '16px 20px', borderBottom: '1px solid #f0f0f0' },
  backBtn: { background: '#f3f4f6', border: 'none', borderRadius: 20, width: 36, height: 36, fontSize: 18, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  redDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#ef4444' },
  setupTitle: { fontSize: 17, fontWeight: 800, color: '#111' },
  camPrev: { position: 'relative' as const, backgroundColor: '#111827', aspectRatio: '16/9', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  setupVideo: { position: 'absolute' as const, inset: 0, width: '100%', height: '100%', objectFit: 'cover' as const, transform: 'scaleX(-1)', transition: 'opacity .2s ease' },
  camOverlayTextWrap: { position: 'relative' as const, zIndex: 2, display: 'flex', flexDirection: 'column' as const, alignItems: 'center', justifyContent: 'center' },
  formWrap: { padding: '20px 20px 40px' },
  label: { fontSize: 10, fontWeight: 800, color: '#6b7280', textTransform: 'uppercase' as const, letterSpacing: 1, display: 'block', marginBottom: 8 },
  input: { width: '100%', border: '1.5px solid #e5e7eb', borderRadius: 14, padding: '13px 16px', fontSize: 15, fontWeight: 600, color: '#111', outline: 'none', boxSizing: 'border-box' as const, marginBottom: 4 },
  hint: { fontSize: 12, color: '#6b7280', lineHeight: 1.45, marginTop: 10, marginBottom: 20 },
  errorHint: { fontSize: 12, color: '#b91c1c', lineHeight: 1.4, marginTop: -8, marginBottom: 16, fontWeight: 600 },
  startBtn: { width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#ef4444', color: '#fff', border: 'none', borderRadius: 18, padding: '18px 0', fontSize: 16, fontWeight: 900, cursor: 'pointer' },
  startBtnDisabled: { backgroundColor: '#d1d5db', cursor: 'not-allowed' },
  startDot: { display: 'inline-block', width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff' },

  // Live
  liveWrap: { position: 'fixed' as const, inset: 0, backgroundColor: '#000', display: 'flex', flexDirection: 'column' as const },
  video: { position: 'absolute' as const, inset: 0, width: '100%', height: '100%', objectFit: 'cover' as const, transform: 'scaleX(-1)' },
  videoOverlay: { position: 'absolute' as const, inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, transparent 45%, rgba(0,0,0,0.25) 100%)', pointerEvents: 'none' as const },
  topBar: { position: 'relative' as const, zIndex: 10, display: 'flex', alignItems: 'center', gap: 8, padding: '52px 14px 10px' },
  liveBadge: { display: 'flex', alignItems: 'center', gap: 5, backgroundColor: '#ef4444', borderRadius: 20, padding: '5px 12px', color: '#fff', fontSize: 11, fontWeight: 900, letterSpacing: 1, boxShadow: '0 2px 8px rgba(239,68,68,0.5)' },
  liveDot2: { display: 'inline-block', width: 7, height: 7, borderRadius: '50%', backgroundColor: '#fff', boxShadow: '0 0 4px #fff' },
  timerBadge: { backgroundColor: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)', borderRadius: 20, padding: '5px 12px', color: '#fff', fontSize: 12, fontWeight: 700, fontVariant: 'tabular-nums' as const },
  connectingBadge: { display: 'flex', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)', borderRadius: 20, padding: '5px 12px', color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: 600 },
  viewersBadge: { display: 'flex', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)', borderRadius: 20, padding: '5px 12px', color: '#fff', fontSize: 12, fontWeight: 700 },
  endBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(239,68,68,0.85)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 8px rgba(0,0,0,0.4)' },

  // Chat flotante TikTok
  chatArea: { position: 'absolute' as const, bottom: 90, left: 12, right: 64, zIndex: 10, maxHeight: 220, overflowY: 'auto' as const, display: 'flex', flexDirection: 'column' as const, gap: 4 },
  chatRow: { display: 'flex', flexWrap: 'wrap' as const, alignItems: 'baseline', gap: 3, background: 'rgba(0,0,0,0.35)', backdropFilter: 'blur(4px)', borderRadius: 10, padding: '4px 9px', width: 'fit-content', maxWidth: '100%' },
  chatUser: { fontSize: 11, fontWeight: 800, color: '#f9a8d4', flexShrink: 0 },
  chatText: { fontSize: 11, color: '#fff', lineHeight: 1.4 },

  // Barra controles
  controls: { position: 'absolute' as const, bottom: 0, left: 0, right: 0, zIndex: 20, display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px 30px', backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(10px)' },
  ctrlBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', cursor: 'pointer', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background .15s' },
  ctrlBtnRed: { backgroundColor: 'rgba(239,68,68,0.4)', borderColor: 'rgba(239,68,68,0.6)' },
  chatInputWrap: { flex: 1, display: 'flex', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 24, padding: '10px 14px', border: '1px solid rgba(255,255,255,0.15)' },
  chatInput: { flex: 1, background: 'none', border: 'none', color: '#fff', fontSize: 13, fontWeight: 500, outline: 'none' },
  sendBtn: { background: '#e91e63', border: 'none', borderRadius: 16, width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', cursor: 'pointer', flexShrink: 0 },
  giftVideoOverlay: { position: 'fixed' as const, inset: 0, zIndex: 60, pointerEvents: 'none' as const, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  giftVideo: { maxHeight: '88vh', width: 'auto', maxWidth: 'min(95vw, 520px)', objectFit: 'contain' as const, filter: 'drop-shadow(0 12px 30px rgba(0,0,0,0.45))', mixBlendMode: 'screen', backgroundColor: 'transparent' },
  giftVideoSourceHidden: { position: 'absolute' as const, width: 1, height: 1, opacity: 0, pointerEvents: 'none' as const },
  giftVideoCanvas: { maxHeight: '88vh', width: 'auto', maxWidth: 'min(95vw, 520px)', objectFit: 'contain' as const, filter: 'drop-shadow(0 12px 30px rgba(0,0,0,0.45))', backgroundColor: 'transparent' },
};
