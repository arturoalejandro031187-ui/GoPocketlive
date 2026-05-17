'use client';

import React, { useCallback, useEffect, useState, useMemo } from 'react';
import { useMaybeRoomContext, useParticipants } from '@livekit/components-react';
import { RoomEvent } from 'livekit-client';
import { ParticipantsPanel } from './ParticipantsPanel';
import { supabase } from '@/lib/supabase/client';
import { extractProfileUserIdFromLiveKitIdentity } from '@/lib/live/livekitIdentity';
import { fetchParticipantProfilesForLiveSession } from '@/lib/live/fetchParticipantProfilesForLiveSession';

interface ParticipantsPanelWithDataProps {
    isHost: boolean;
    sessionId: string;
    onClose: () => void;
    onPromote?: (id: string, canPublish: boolean) => void;
    voiceRequests?: any[];
    onApproveVoice?: (userId: string) => void;
}

const userIdFromIdentity = extractProfileUserIdFromLiveKitIdentity;

/**
 * ParticipantsPanelWithData
 * 
 * A data-aware wrapper for the ParticipantsPanel component.
 * It automatically fetches participant list from LiveKit,
 * resolves identities to profile names (Supabase), and
 * implements moderation actions (mute, remove).
 */
export function ParticipantsPanelWithData({
    isHost,
    sessionId,
    onClose,
    onPromote,
    voiceRequests = [],
    onApproveVoice
}: ParticipantsPanelWithDataProps) {
    let participants: any[] = [];
    try {
        // eslint-disable-next-line react-hooks/rules-of-hooks
        participants = useParticipants();
    } catch (e) {
        console.warn('[ParticipantsPanel] LiveKit hook failed (likely no RoomContext):', e);
    }

    const room = useMaybeRoomContext();
    const [participantUiEpoch, setParticipantUiEpoch] = useState(0);
    useEffect(() => {
        if (!room) return;
        const bump = () => setParticipantUiEpoch((e) => e + 1);
        room.on(RoomEvent.ParticipantMetadataChanged, bump);
        room.on(RoomEvent.ParticipantConnected, bump);
        room.on(RoomEvent.ParticipantDisconnected, bump);
        room.on(RoomEvent.TrackPublished, bump);
        return () => {
            room.off(RoomEvent.ParticipantMetadataChanged, bump);
            room.off(RoomEvent.ParticipantConnected, bump);
            room.off(RoomEvent.ParticipantDisconnected, bump);
            room.off(RoomEvent.TrackPublished, bump);
        };
    }, [room]);

    const [nameMap, setNameMap] = useState<Record<string, { name: string; avatar?: string }>>({});
    const [topDonorId, setTopDonorId] = useState<string | null>(null);

    const participantIds = useMemo(() => {
        const ids = new Set<string>();
        participants.forEach(p => {
            const uid = userIdFromIdentity(p.identity);
            if (uid) ids.add(uid);
        });
        return Array.from(ids);
    }, [participants]);

    const pendingVoiceUserIds = useMemo(
        () => new Set(voiceRequests.map((r: { user_id?: string }) => r.user_id).filter(Boolean) as string[]),
        [voiceRequests]
    );

    const voiceRequestKey = useMemo(
        () =>
            voiceRequests
                .map((r: { user_id?: string }) => r.user_id)
                .filter(Boolean)
                .sort()
                .join(','),
        [voiceRequests]
    );

    useEffect(() => {
        if (participantIds.length === 0 || !sessionId) return;
        let cancelled = false;
        (async () => {
            const profiles = await fetchParticipantProfilesForLiveSession(sessionId, participantIds);
            if (cancelled) return;
            const next: Record<string, { name: string; avatar?: string }> = {};
            profiles.forEach((row) => {
                const id = String(row.id || '').toLowerCase();
                if (!id) return;
                const rawName =
                    (row.nickname || '').trim() ||
                    (row.full_name || '').trim() ||
                    (row.canal_name || '').trim();
                const name = rawName || 'Invitado';
                const av = (row.avatar_url || row.canal_avatar_url || '').trim();
                next[id] = { name, avatar: av || undefined };
            });
            setNameMap((prev) => {
                if (Object.keys(next).length === 0) return prev;
                return { ...prev, ...next };
            });
        })();
        return () => {
            cancelled = true;
        };
    }, [sessionId, participantIds.join(',')]);

    useEffect(() => {
        if (!sessionId) return;
        let cancelled = false;
        (async () => {
            try {
                const res = await fetch(`/api/live/leaderboard?session_id=${sessionId}`);
                const data = await res.json();
                if (cancelled) return;
                const top = data?.top?.[0];
                setTopDonorId(top?.user_id || null);
            } catch {
                if (!cancelled) setTopDonorId(null);
            }
        })();
        return () => { cancelled = true; };
    }, [sessionId]);

    const mappedParticipants = useMemo(() => {
        return participants.map((p) => {
            let metadata = { handRaised: false, avatar: undefined };
            try {
                if (p.metadata) metadata = JSON.parse(p.metadata);
            } catch {
                /* ignore */
            }
            const uid = userIdFromIdentity(p.identity);
            const resolved = uid ? nameMap[uid] : null;
            const isAnon = p.identity.startsWith('anon-');
            const isQrCam = p.identity.startsWith('cam2-');
            const metaName = (metadata as { displayName?: string }).displayName?.trim();
            const lkName = typeof p.name === 'string' ? p.name.trim() : '';
            let displayName =
                (resolved?.name && String(resolved.name).trim()) ||
                metaName ||
                lkName ||
                (isAnon ? 'Invitado' : '');
            if (!displayName) {
                displayName = isQrCam ? 'Cámara QR' : p.identity;
            } else if (isQrCam && resolved?.name) {
                displayName = `${resolved.name} · cámara`;
            }
            const avatar = resolved?.avatar || (metadata as { avatar?: string }).avatar;
            const isVoicePending = !!(uid && pendingVoiceUserIds.has(uid));
            const handMeta = !!(metadata as { handRaised?: boolean }).handRaised;

            return {
                id: p.identity,
                userId: uid,
                name: displayName,
                avatar,
                isHost: p.permissions?.canPublishData && p.permissions?.canPublish,
                isMe: p.isLocal,
                isMicOn: p.isMicrophoneEnabled,
                isCamOn: p.isCameraEnabled,
                /** Mano: metadata LiveKit y/o solicitud en live_access (levantar mano desde móvil sin metadata) */
                isHandRaised: handMeta || isVoicePending,
                isVoicePending,
                badge: uid && topDonorId && uid === topDonorId ? { label: 'Top Donor', emoji: '🏆' } : null,
            };
        });
    }, [participants, nameMap, pendingVoiceUserIds, topDonorId, participantUiEpoch, voiceRequestKey]);

    const getAuthHeaders = async (): Promise<HeadersInit> => {
        const { data: { session } } = await supabase.auth.getSession();
        const headers: HeadersInit = { 'Content-Type': 'application/json' };
        if (session?.access_token) {
            (headers as Record<string, string>)['Authorization'] = `Bearer ${session.access_token}`;
        }
        return headers;
    };

    const handleMute = async (identity: string) => {
        if (!isHost) return;
        try {
            const res = await fetch('/api/live/moderate', {
                method: 'POST',
                headers: await getAuthHeaders(),
                body: JSON.stringify({ session_id: sessionId, user_id: identity, action: 'mute' })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) alert(data.error || 'No se pudo silenciar');
        } catch (e) {
            console.error('[Moderate] Mute failed:', e);
            alert('Error al silenciar');
        }
    };

    const denyVoiceRequest = useCallback(async (userId: string) => {
        if (!isHost) return;
        try {
            const res = await fetch('/api/live/access', {
                method: 'PATCH',
                headers: await getAuthHeaders(),
                body: JSON.stringify({ session_id: sessionId, user_id: userId, action: 'deny_voice' }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) alert((data as { error?: string }).error || 'No se pudo rechazar la solicitud');
        } catch (e) {
            console.error('[Voice] Deny failed:', e);
            alert('Error al rechazar');
        }
    }, [isHost, sessionId]);

    const handleRemove = async (identity: string) => {
        if (!isHost) return;
        const uid = userIdFromIdentity(identity);
        const displayName = uid ? (nameMap[uid]?.name || identity) : identity;
        if (!confirm(`¿Expulsar a ${displayName} del live?`)) return;
        try {
            const res = await fetch('/api/live/moderate', {
                method: 'POST',
                headers: await getAuthHeaders(),
                body: JSON.stringify({ session_id: sessionId, user_id: identity, action: 'kick' })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) alert(data.error || 'No se pudo expulsar');
        } catch (e) {
            console.error('[Moderate] Kick failed:', e);
            alert('Error al expulsar');
        }
    };

    return (
        <ParticipantsPanel
            participants={mappedParticipants}
            isHost={isHost}
            onClose={onClose}
            onMuteParticipant={handleMute}
            onRemoveParticipant={handleRemove}
            onPromoteParticipant={onPromote}
            voiceRequests={voiceRequests}
            onApproveVoice={onApproveVoice}
            onDenyVoice={denyVoiceRequest}
        />
    );
}
