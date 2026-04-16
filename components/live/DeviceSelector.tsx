'use client';

import { useState, useEffect, useMemo } from 'react';
import { Camera, Mic, RefreshCw, MonitorSmartphone, Smartphone, Monitor } from 'lucide-react';
import { useRoomContext, useTracks } from '@livekit/components-react';
import { Track } from 'livekit-client';
import { supabase, supabaseLiveBrowser } from '@/lib/supabase/client';
import { extractProfileUserIdFromLiveKitIdentity } from '@/lib/live/livekitIdentity';

// ═══════════════════════════════════════════════════════════════════════════════
// DeviceSelector — Pick camera & microphone + switch between LiveKit participants
// ═══════════════════════════════════════════════════════════════════════════════

interface DeviceInfo {
    deviceId: string;
    label: string;
}

interface DeviceSelectorProps {
    compact?: boolean;
    sessionId?: string;
    activeCameraId?: string | null;
    onActiveCameraChange?: (id: string | null) => void;
}

export function DeviceSelector({ compact = false, sessionId, activeCameraId, onActiveCameraChange }: DeviceSelectorProps) {
    const [cameras, setCameras] = useState<DeviceInfo[]>([]);
    const [microphones, setMicrophones] = useState<DeviceInfo[]>([]);
    const [selectedCamera, setSelectedCamera] = useState('');
    const [selectedMic, setSelectedMic] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [cameraParticipantLabels, setCameraParticipantLabels] = useState<Record<string, string>>({});

    // LiveKit room context
    let room: any = null;
    try { room = useRoomContext(); } catch { }

    // Get all video tracks from all participants (local + remote)
    let allVideoTracks: any[] = [];
    try {
        allVideoTracks = useTracks([Track.Source.Camera], { onlySubscribed: false });
    } catch {
        // Room context no disponible (evita "No room provided")
    }

    // Unique participants with camera tracks
    const cameraParticipants = allVideoTracks
        .filter(t => t.publication?.kind === Track.Kind.Video && t.source === Track.Source.Camera)
        .map(t => ({
            identity: t.participant.identity,
            name: t.participant.name || t.participant.identity,
            isLocal: t.participant.isLocal,
        }))
        .filter((p, i, arr) => arr.findIndex(x => x.identity === p.identity) === i);

    const cameraProfileKey = useMemo(
        () =>
            cameraParticipants
                .map((p) => {
                    const uid = extractProfileUserIdFromLiveKitIdentity(p.identity);
                    return uid ? `${p.identity}|${uid}` : p.identity;
                })
                .sort()
                .join(';;'),
        [cameraParticipants]
    );

    useEffect(() => {
        if (cameraParticipants.length === 0) {
            setCameraParticipantLabels({});
            return;
        }
        let cancelled = false;
        (async () => {
            const uidByIdentity = new Map<string, string>();
            cameraParticipants.forEach((p) => {
                const uid = extractProfileUserIdFromLiveKitIdentity(p.identity);
                if (uid) uidByIdentity.set(p.identity, uid);
            });
            const uids = [...new Set(uidByIdentity.values())];
            const profileNames: Record<string, string> = {};
            if (uids.length > 0) {
                const { data } = await supabase.from('profiles').select('id, full_name, nickname').in('id', uids);
                if (!cancelled && data) {
                    for (const row of data as { id: string; full_name?: string | null; nickname?: string | null }[]) {
                        const n = (row.nickname || row.full_name || '').trim();
                        if (n) profileNames[row.id] = n;
                    }
                }
            }
            if (cancelled) return;
            const next: Record<string, string> = {};
            for (const p of cameraParticipants) {
                const uid = uidByIdentity.get(p.identity);
                const fromProfile = uid ? profileNames[uid] : '';
                const base = fromProfile || p.name?.trim() || '';
                if (p.identity.startsWith('cam2-') && fromProfile) {
                    next[p.identity] = `${fromProfile} · cámara`;
                } else if (base) {
                    next[p.identity] = base;
                } else if (p.identity.startsWith('cam2-')) {
                    next[p.identity] = 'Cámara QR';
                } else {
                    next[p.identity] = p.name || p.identity;
                }
            }
            setCameraParticipantLabels(next);
        })();
        return () => {
            cancelled = true;
        };
    }, [cameraProfileKey]);

    // Enumerate local devices
    const enumerateDevices = async () => {
        setLoading(true);
        setError(null);
        try {
            const tempStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
            tempStream.getTracks().forEach(t => t.stop());

            const devices = await navigator.mediaDevices.enumerateDevices();
            const cams = devices
                .filter(d => d.kind === 'videoinput')
                .map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Cámara ${i + 1}` }));
            const mics = devices
                .filter(d => d.kind === 'audioinput')
                .map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Micrófono ${i + 1}` }));

            setCameras(cams);
            setMicrophones(mics);

            if (room?.localParticipant) {
                const camTrack = room.localParticipant.getTrackPublication(Track.Source.Camera)?.track;
                const micTrack = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.track;
                if (camTrack?.mediaStreamTrack) {
                    const id = camTrack.mediaStreamTrack.getSettings().deviceId;
                    if (id) setSelectedCamera(id);
                    else if (cams[0]) setSelectedCamera(cams[0].deviceId);
                } else if (cams[0]) setSelectedCamera(cams[0].deviceId);
                if (micTrack?.mediaStreamTrack) {
                    const id = micTrack.mediaStreamTrack.getSettings().deviceId;
                    if (id) setSelectedMic(id);
                    else if (mics[0]) setSelectedMic(mics[0].deviceId);
                } else if (mics[0]) setSelectedMic(mics[0].deviceId);
            } else {
                if (cams[0]) setSelectedCamera(cams[0].deviceId);
                if (mics[0]) setSelectedMic(mics[0].deviceId);
            }
        } catch (e: any) {
            setError('No se pudieron detectar los dispositivos.');
            console.error('[DeviceSelector]', e);
        } finally {
            setLoading(false);
        }
    };

    // Load initial active camera if provided via sessionId from DB fallback,
    // but the lifted prop activeCameraId takes precedence for real-time sync.
    useEffect(() => {
        if (!sessionId || activeCameraId) return;
        supabaseLiveBrowser.from('live_sessions').select('active_camera_identity').eq('id', sessionId).single()
            .then(({ data }) => { if (data?.active_camera_identity) onActiveCameraChange?.(data.active_camera_identity); });
    }, [sessionId, activeCameraId, onActiveCameraChange]);

    useEffect(() => { enumerateDevices(); }, []);

    // Switch LOCAL device (which hardware your publish uses)
    const switchCamera = async (deviceId: string) => {
        setSelectedCamera(deviceId);
        try {
            if (room?.switchActiveDevice) {
                const ok = await room.switchActiveDevice('videoinput', deviceId);
                if (!ok) console.warn('[DeviceSelector] switchActiveDevice(videoinput) returned false');
            } else {
                console.warn('[DeviceSelector] room.switchActiveDevice no disponible');
            }
        } catch (e) { console.error('[DeviceSelector] Camera switch error:', e); }
    };

    const switchMic = async (deviceId: string) => {
        setSelectedMic(deviceId);
        try {
            if (room?.switchActiveDevice) {
                const ok = await room.switchActiveDevice('audioinput', deviceId);
                if (!ok) console.warn('[DeviceSelector] switchActiveDevice(audioinput) returned false');
            }
        } catch (e) { console.error('[DeviceSelector] Mic switch error:', e); }
    };

    // Switch which participant's camera viewers see (stored in DB + lifted state for broadcast)
    const switchActiveLiveCam = async (identity: string) => {
        onActiveCameraChange?.(identity);
        if (!sessionId) return;
        try {
            const { error } = await supabaseLiveBrowser.from('live_sessions')
                .update({ active_camera_identity: identity })
                .eq('id', sessionId);
            if (error) console.error('[DeviceSelector] Live cam DB update:', error.message);
        } catch (e) { console.error('[DeviceSelector] Live cam switch error:', e); }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center py-6">
                <RefreshCw className="w-5 h-5 text-gray-500 animate-spin" />
            </div>
        );
    }

    if (error) {
        return (
            <div className="text-center py-4 space-y-2">
                <p className="text-red-400 text-xs">{error}</p>
                <button onClick={enumerateDevices} className="text-blue-400 text-xs font-bold hover:underline">Reintentar</button>
            </div>
        );
    }

    return (
        <div className="space-y-5">
            {/* ═══ Live Camera Switcher — which participant viewers see ═══ */}
            {cameraParticipants.length > 0 && (
                <div className="space-y-2">
                    <div className="flex items-center gap-2">
                        <MonitorSmartphone className="w-4 h-4 text-pink-400" />
                        <h4 className="text-xs font-bold text-gray-300">Cámara en vivo</h4>
                        <span className="text-[10px] text-gray-600 ml-auto">{cameraParticipants.length} fuente{cameraParticipants.length !== 1 ? 's' : ''}</span>
                    </div>
                    <p className="text-[10px] text-gray-500">Elige cuál cámara ven los espectadores</p>
                    <div className="space-y-1">
                        {cameraParticipants.map(p => (
                            <button
                                key={p.identity}
                                onClick={() => switchActiveLiveCam(p.identity)}
                                className={`w-full text-left px-3 py-2.5 rounded-xl text-xs transition-all ${activeCameraId === p.identity || (!activeCameraId && p.isLocal)
                                        ? 'bg-pink-500/20 text-pink-300 border border-pink-500/30 font-bold shadow-lg shadow-pink-500/10'
                                        : 'bg-white/5 text-gray-400 border border-white/5 hover:bg-white/10 hover:text-white'
                                    }`}
                            >
                                <div className="flex items-center gap-2">
                                    {p.isLocal
                                        ? <Monitor className="w-3.5 h-3.5 flex-shrink-0" />
                                        : <Smartphone className="w-3.5 h-3.5 flex-shrink-0" />
                                    }
                                    <span className="truncate">
                                        {p.isLocal ? '💻 Mi computadora' : `📱 ${cameraParticipantLabels[p.identity] || p.name}`}
                                    </span>
                                    <div className={`w-2 h-2 rounded-full flex-shrink-0 ml-auto ${activeCameraId === p.identity || (!activeCameraId && p.isLocal) ? 'bg-pink-400 animate-pulse' : 'bg-gray-600'
                                        }`} />
                                </div>
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Divider */}
            {cameraParticipants.length > 0 && <div className="border-t border-white/10" />}

            {/* ═══ Local Device Selector ═══ */}
            <div className="space-y-2">
                <div className="flex items-center gap-2">
                    <Camera className="w-4 h-4 text-blue-400" />
                    <h4 className="text-xs font-bold text-gray-300">Cámara local</h4>
                    <span className="text-[10px] text-gray-600 ml-auto">{cameras.length} detectada{cameras.length !== 1 ? 's' : ''}</span>
                </div>
                <div className="space-y-1">
                    {cameras.map(cam => (
                        <button
                            key={cam.deviceId}
                            onClick={() => switchCamera(cam.deviceId)}
                            className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-all ${selectedCamera === cam.deviceId
                                    ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30 font-bold'
                                    : 'bg-white/5 text-gray-400 border border-white/5 hover:bg-white/10 hover:text-white'
                                }`}
                        >
                            <div className="flex items-center gap-2">
                                <div className={`w-2 h-2 rounded-full flex-shrink-0 ${selectedCamera === cam.deviceId ? 'bg-blue-400' : 'bg-gray-600'}`} />
                                <span className="truncate">{cam.label}</span>
                            </div>
                        </button>
                    ))}
                </div>
            </div>

            {/* Microphone Selector */}
            <div className="space-y-2">
                <div className="flex items-center gap-2">
                    <Mic className="w-4 h-4 text-green-400" />
                    <h4 className="text-xs font-bold text-gray-300">Micrófono</h4>
                    <span className="text-[10px] text-gray-600 ml-auto">{microphones.length} detectado{microphones.length !== 1 ? 's' : ''}</span>
                </div>
                <div className="space-y-1">
                    {microphones.map(mic => (
                        <button
                            key={mic.deviceId}
                            onClick={() => switchMic(mic.deviceId)}
                            className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-all ${selectedMic === mic.deviceId
                                    ? 'bg-green-500/20 text-green-300 border border-green-500/30 font-bold'
                                    : 'bg-white/5 text-gray-400 border border-white/5 hover:bg-white/10 hover:text-white'
                                }`}
                        >
                            <div className="flex items-center gap-2">
                                <div className={`w-2 h-2 rounded-full flex-shrink-0 ${selectedMic === mic.deviceId ? 'bg-green-400' : 'bg-gray-600'}`} />
                                <span className="truncate">{mic.label}</span>
                            </div>
                        </button>
                    ))}
                </div>
            </div>

            {/* Refresh */}
            <button onClick={enumerateDevices} className="w-full flex items-center justify-center gap-1.5 text-gray-500 hover:text-white text-[10px] py-2 transition-colors">
                <RefreshCw className="w-3 h-3" />
                Actualizar dispositivos
            </button>
        </div>
    );
}
