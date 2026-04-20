"use client";

import React, { useEffect, useRef, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabaseLiveBrowser } from '@/lib/supabase/client';
import { MobileSignaling, MobilePeerConnection, SignalPayload } from '@/lib/webrtc/mobileSignal';

function CamLinkCore() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get('session');

  const videoRef = useRef<HTMLVideoElement>(null);
  const sigRef = useRef<MobileSignaling | null>(null);
  const pcRef = useRef<MobilePeerConnection | null>(null);

  const [streamData, setStreamData] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<'idle' | 'starting' | 'camera_ready' | 'signaling' | 'connected' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  // 1. Obtener la cámara al montar
  useEffect(() => {
    if (!sessionId) {
      setStatus('error');
      setErrorMsg('No se recibió Session ID en la URL.');
      return;
    }

    let localStream: MediaStream;

    const initCamera = async () => {
      setStatus('starting');
      try {
        localStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: { echoCancellation: true, noiseSuppression: true }
        });

        setStreamData(localStream);
        if (videoRef.current) {
          videoRef.current.srcObject = localStream;
        }
        setStatus('camera_ready');

      } catch (err: any) {
        setStatus('error');
        setErrorMsg('Error de permisos. Permite usar tu cámara y micrófono.');
        console.error('Cámara Error:', err);
      }
    };

    initCamera();

    return () => {
      localStream?.getTracks().forEach(t => t.stop());
      sigRef.current?.destroy();
      pcRef.current?.close();
    };
  }, [sessionId]);

  // 2. Conectar a señalización cuando la cámara esté lista
  useEffect(() => {
    if (status !== 'camera_ready' || !streamData || !sessionId) return;
    
    setStatus('signaling');

    const handleSignal = async (msg: SignalPayload) => {
      if (!pcRef.current) return;
      
      try {
        if (msg.type === 'answer' && msg.sdp) {
          await pcRef.current.handleAnswer(msg.sdp);
        } else if (msg.type === 'ice-candidate' && msg.candidate) {
          await pcRef.current.addIceCandidate(msg.candidate);
        }
      } catch (e) {
        console.error('Error in handleSignal:', e);
      }
    };

    const signal = new MobileSignaling(supabaseLiveBrowser, sessionId, handleSignal);
    sigRef.current = signal;

    signal.connect(() => {
      // Estamos conectados al canal. Avisar al Desktop que estamos listos
      signal.send({ type: 'ready' });

      // Iniciar la conexión P2P (Móvil crea la OFERTA e inyecta la cámara)
      const pc = new MobilePeerConnection(signal, streamData, (state) => {
        if (state === 'connected') setStatus('connected');
        if (state === 'failed') {
          setStatus('error');
          setErrorMsg('Conexión P2P fallida (posible Cortafuegos).');
        }
        if (state === 'closed' || state === 'disconnected') {
          setStatus('idle');
          setErrorMsg('Desconectado del Studio.');
        }
      });
      pcRef.current = pc;
      
      // Lanzar oferta inicial
      pc.createOffer();
    });

  }, [status, streamData, sessionId]);

  const disconnect = () => {
    sigRef.current?.send({ type: 'bye' });
    pcRef.current?.close();
    setStatus('idle');
    if (typeof window !== 'undefined') window.close();
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#000', color: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', zIndex: 0 }}
      />
      
      <div style={{ position: 'absolute', top: 40, left: 20, zIndex: 10, background: 'rgba(0,0,0,0.6)', padding: '8px 16px', borderRadius: 20, backdropFilter: 'blur(10px)', border: '1px solid rgba(255,255,255,0.1)' }}>
        <h1 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>GoPocket Studio Cam</h1>
        <div style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
          <span style={{ 
            width: 8, height: 8, borderRadius: '50%', 
            background: status === 'connected' ? '#00e676' : status === 'error' ? '#ff3b3b' : '#ffeb3b',
            boxShadow: status === 'connected' ? '0 0 10px #00e676' : 'none'
          }} />
          {status === 'idle' && 'Inactivo'}
          {status === 'starting' && 'Iniciando cámara...'}
          {status === 'camera_ready' && 'Conectando al servidor...'}
          {status === 'signaling' && 'Negociando P2P...'}
          {status === 'connected' && 'EN VIVO (Emitiendo a Desktop)'}
          {status === 'error' && <span style={{ color: '#ff3b3b' }}>{errorMsg}</span>}
        </div>
      </div>

      {status === 'connected' && (
        <button 
          onClick={disconnect}
          style={{ position: 'absolute', bottom: 40, background: '#ff3b3b', color: '#fff', border: 'none', padding: '16px 32px', borderRadius: 30, fontSize: 16, fontWeight: 'bold', cursor: 'pointer', zIndex: 10, boxShadow: '0 4px 14px rgba(255,59,59,0.4)' }}
        >
          Desconectar
        </button>
      )}
    </div>
  );
}

export default function CamLinkPage() {
  return (
    <Suspense fallback={<div style={{ background: '#000', height: '100vh', width: '100vw' }} />}>
      <CamLinkCore />
    </Suspense>
  );
}
