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
import { supabase } from '@/lib/supabase/client';

/** Base del sitio (ej. https://live.gopocket.com.mx). Vacío = mismo origen. */
const API = (process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/$/, '');
const LIVEKIT_HTTP = 'https://livekit.gopocket.com.mx';

/** Live genérico estilo TikTok: sin herramientas de podcast, venta, rifa, etc. */
const MOBILE_SIMPLE_EVENT_TYPE = 'streamer';

interface ChatMsg { id: string; message: string; user: string }

async function postWhipOffer(
  whipUrl: string,
  token: string,
  offerSdp: string,
) {
  const resp = await fetch(whipUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/sdp', Authorization: `Bearer ${token}` },
    body: offerSdp,
  });
  if (resp.ok) {
    return { ok: true as const, sdp: await resp.text(), urlTried: whipUrl };
  }
  const lastText = await resp.text().catch(() => '');
  return { ok: false as const, status: resp.status, detail: lastText };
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
  const [setupCameraReady, setSetupCameraReady] = useState(false);
  const [setupCameraError, setSetupCameraError] = useState<string | null>(null);

  const videoRef   = useRef<HTMLVideoElement>(null);
  const setupVideoRef = useRef<HTMLVideoElement>(null);
  const streamRef  = useRef<MediaStream | null>(null);
  const pcRef      = useRef<RTCPeerConnection | null>(null);
  const timerRef   = useRef<ReturnType<typeof setInterval> | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const startingRef = useRef(false); // evita doble llamada a startLive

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

      const whipResult = await postWhipOffer(
        whipUrl,
        whipToken,
        offer.sdp || '',
      );
      if (whipResult.ok) {
        const answerSdp = whipResult.sdp;
        await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
        setStatus('live');
      } else {
        console.warn('[LiveGo] WHIP error', whipResult.status, whipResult.detail);
        setStatus('error');
        const detail = (whipResult.detail || '').toString().slice(0, 220);
        alert(
          `No se pudo iniciar la transmision en vivo (WHIP ${whipResult.status || 'error'}).\n` +
          (detail ? `Detalle: ${detail}` : 'Sin detalle del servidor.')
        );
        await fetch(`${API}/api/live`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ session_id: sid, action: 'end' }),
        }).catch(() => {});
      }
    } catch (err) {
      console.error('[LiveGo] getUserMedia/WHIP error', err);
      setStatus('error');
      const msg = err instanceof Error ? err.message : String(err || 'error desconocido');
      alert(
        'No se pudo iniciar la transmision.\n' +
        `Detalle tecnico: ${msg.slice(0, 220)}`
      );
    } finally {
      startingRef.current = false;
    }
  };

  // ── Suscripciones Supabase ───────────────────────────────────────────────────
  useEffect(() => {
    if (!sessionId) return;
    let gone = false;

    const ch = supabase.channel(`go-host-${sessionId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'live_sessions', filter: `id=eq.${sessionId}` },
        (p: any) => { if (!gone) setViewers(p.new.viewer_count || 0); })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'live_chat_messages', filter: `session_id=eq.${sessionId}` },
        async (p: any) => {
          if (gone) return;
          const { data } = await supabase.from('live_chat_messages')
            .select('id,message,user_id,profiles(full_name,nickname)').eq('id', p.new.id).single();
          if (!gone && data) {
            const m = data as any;
            setMessages(prev => [...prev.slice(-49), {
              id: m.id, message: m.message,
              user: m.profiles?.nickname || m.profiles?.full_name || 'Usuario',
            }]);
            setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
          }
        })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'live_gift_events', filter: `session_id=eq.${sessionId}` },
        async (p: any) => {
          if (gone) return;
          const ev = p.new as { id?: string; status?: string; gift_id?: string; sender_id?: string };
          if (!ev?.id || ev.status !== 'ok') return;
          const [{ data: gift }, { data: prof }] = await Promise.all([
            supabase.from('gift_catalog').select('emoji,name').eq('id', ev.gift_id).maybeSingle(),
            supabase.from('profiles').select('nickname,full_name').eq('id', ev.sender_id).maybeSingle(),
          ]);
          if (gone) return;
          const nick = prof?.nickname || prof?.full_name || 'Alguien';
          const em = gift?.emoji || '🎁';
          const nm = gift?.name || 'Regalo';
          setMessages(prev => [...prev.slice(-49), {
            id: `gift-${ev.id}`,
            message: `${em} ${nm}`,
            user: nick,
          }]);
          setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
        })
      .subscribe();

    return () => { gone = true; void supabase.removeChannel(ch); };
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
    if (!msg || !sessionId) return;
    setChatInput('');
    await supabase.from('live_chat_messages').insert({ session_id: sessionId, message: msg });
  }, [chatInput, sessionId]);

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
            <span style={{ fontSize: 40, opacity: 0.3 }}>📷</span>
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
      {/* Video preview */}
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
          <div style={css.connectingBadge}>⏳ Conectando…</div>
        )}
        <div style={{ flex: 1 }} />
        <div style={css.viewersBadge}>👁 {viewers}</div>
        <button onClick={endLive} style={css.endBtn}>✕</button>
      </div>

      {/* Chat flotante */}
      <div style={css.chatArea}>
        {messages.slice(-12).map(m => (
          <div key={m.id} style={css.chatMsg}>
            <span style={css.chatUser}>{m.user}: </span>
            <span style={css.chatText}>{m.message}</span>
          </div>
        ))}
        <div ref={chatEndRef} />
      </div>

      {/* Controles */}
      <div style={css.controls}>
        <button onClick={toggleMute} style={{ ...css.ctrlBtn, ...(isMuted ? css.ctrlBtnRed : {}) }}>
          {isMuted ? '🔇' : '🎤'}
        </button>
        <button onClick={toggleCam} style={{ ...css.ctrlBtn, ...(isCamOff ? css.ctrlBtnRed : {}) }}>
          {isCamOff ? '📵' : '📷'}
        </button>
        <div style={css.chatInputWrap}>
          <input
            style={css.chatInput}
            value={chatInput}
            onChange={e => setChatInput(e.target.value)}
            placeholder="Escribe al chat…"
            onKeyDown={e => e.key === 'Enter' && sendChat()}
          />
          {chatInput.trim() && (
            <button onClick={sendChat} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 18 }}>
              ➤
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Estilos inline (sin dependencias CSS externas) ───────────────────────────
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

  liveWrap: { position: 'fixed' as const, inset: 0, backgroundColor: '#000', display: 'flex', flexDirection: 'column' as const },
  video: { position: 'absolute' as const, inset: 0, width: '100%', height: '100%', objectFit: 'cover' as const, transform: 'scaleX(-1)' },
  videoOverlay: { position: 'absolute' as const, inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.8) 0%, transparent 40%, rgba(0,0,0,0.3) 100%)' },
  topBar: { position: 'relative' as const, zIndex: 10, display: 'flex', alignItems: 'center', gap: 8, padding: '52px 12px 12px' },
  liveBadge: { display: 'flex', alignItems: 'center', gap: 5, backgroundColor: '#ef4444', borderRadius: 8, padding: '4px 10px', color: '#fff', fontSize: 11, fontWeight: 900, letterSpacing: 1 },
  liveDot2: { display: 'inline-block', width: 7, height: 7, borderRadius: '50%', backgroundColor: '#fff' },
  timerBadge: { backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 8, padding: '4px 8px', color: '#fff', fontSize: 12, fontWeight: 700, fontVariant: 'tabular-nums' as const },
  connectingBadge: { backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 8, padding: '4px 10px', color: '#fff', fontSize: 12, fontWeight: 600 },
  viewersBadge: { backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 8, padding: '4px 8px', color: '#fff', fontSize: 12, fontWeight: 700 },
  endBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(239,68,68,0.8)', border: 'none', color: '#fff', fontSize: 16, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  chatArea: { position: 'absolute' as const, bottom: 80, left: 12, right: 60, zIndex: 10, maxHeight: 200, overflowY: 'auto' as const },
  chatMsg: { display: 'flex', flexWrap: 'wrap' as const, marginBottom: 3 },
  chatUser: { fontSize: 11, fontWeight: 800, color: '#e879f9' },
  chatText: { fontSize: 11, color: '#fff' },
  controls: { position: 'absolute' as const, bottom: 0, left: 0, right: 0, zIndex: 10, display: 'flex', alignItems: 'center', gap: 8, padding: '12px 12px 28px', backgroundColor: 'rgba(0,0,0,0.6)' },
  ctrlBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.15)', border: 'none', fontSize: 20, cursor: 'pointer', flexShrink: 0 },
  ctrlBtnRed: { backgroundColor: 'rgba(239,68,68,0.3)' },
  chatInputWrap: { flex: 1, display: 'flex', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 22, padding: '9px 14px' },
  chatInput: { flex: 1, background: 'none', border: 'none', color: '#fff', fontSize: 13, outline: 'none' },
};
