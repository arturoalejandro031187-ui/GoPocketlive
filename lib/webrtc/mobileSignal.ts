import { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';

// Mismos servidores ICE que el Desktop
export const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' }
];

export type SignalRole = 'desktop' | 'mobile';

export interface SignalPayload {
  type: 'offer' | 'answer' | 'ice-candidate' | 'ready' | 'bye';
  from: SignalRole;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

export class MobileSignaling {
  private channel: RealtimeChannel | null = null;
  
  constructor(
    private supabase: SupabaseClient,
    private sessionId: string,
    private onMessage: (msg: SignalPayload) => void
  ) {}

  connect(onReady: () => void) {
    const channel = this.supabase.channel(`studio-signal:${this.sessionId}`, {
      config: { broadcast: { self: false } },
    });

    channel
      .on('broadcast', { event: 'signal' }, ({ payload }) => {
        const msg = payload as SignalPayload;
        if (msg.from === 'mobile') return;
        console.log(`[Mobile Signal] ← ${msg.type}`);
        this.onMessage(msg);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          console.log('[Mobile Signal] ✅ Conectado:', this.sessionId);
          this.channel = channel;
          onReady();
        }
      });
  }

  send(msg: Omit<SignalPayload, 'from'>) {
    if (!this.channel) return;
    const full: SignalPayload = { ...msg, from: 'mobile' };
    console.log(`[Mobile Signal] → ${full.type}`);
    void this.channel.send({
      type: 'broadcast',
      event: 'signal',
      payload: full,
    });
  }

  destroy() {
    if (this.channel) {
      void this.supabase.removeChannel(this.channel);
      this.channel = null;
    }
  }
}

export class MobilePeerConnection {
  private pc: RTCPeerConnection;
  
  constructor(
    private signal: MobileSignaling,
    private stream: MediaStream,
    private onStateChange: (state: RTCPeerConnectionState) => void
  ) {
    this.pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    
    // Add local tracks (Cámara + Micro)
    this.stream.getTracks().forEach(track => {
      this.pc.addTrack(track, this.stream);
    });

    this.pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.signal.send({ type: 'ice-candidate', candidate: e.candidate.toJSON() });
      }
    };

    this.pc.onconnectionstatechange = () => {
      this.onStateChange(this.pc.connectionState);
    };
  }

  async createOffer() {
    // Para video H264 de tiempo real preferiremos perfiles rápidos, pero RTCPeerConnection se encarga.
    const offer = await this.pc.createOffer({ offerToReceiveVideo: false, offerToReceiveAudio: false });
    await this.pc.setLocalDescription(offer);
    this.signal.send({ type: 'offer', sdp: offer });
  }

  async handleAnswer(answer: RTCSessionDescriptionInit) {
    await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
  }

  async addIceCandidate(candidate: RTCIceCandidateInit) {
    try {
      await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {}
  }

  close() {
    this.pc.close();
  }
}
