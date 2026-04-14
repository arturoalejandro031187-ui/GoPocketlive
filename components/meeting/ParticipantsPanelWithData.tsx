'use client';

import React, { useCallback, useEffect, useState, useMemo } from 'react';
import { useParticipants } from '@livekit/components-react';
import { ParticipantsPanel } from './ParticipantsPanel';
import { supabase } from '@/lib/supabase/client';

interface ParticipantsPanelWithDataProps {
    isHost: boolean;
    sessionId: string;
    onClose: () => void;
    onPromote?: (id: string, canPublish: boolean) => void;
    voiceRequests?: any[];
    onApproveVoice?: (userId: string) => void;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function userIdFromIdentity(identity: string): string | null {
    if (UUID_REGEX.test(identity)) return identity;
    if (identity.startsWith('viewer-')) return identity.slice(7);
    return null;
}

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

    useEffect(() => {
        if (participantIds.length === 0) return;
        let cancelled = false;
        (async () => {
            const { data: profiles } = await supabase
                .from('profiles')
                .select('id, full_name, nickname, avatar_url')
                .in('id', participantIds);
            if (cancelled) return;
            const next: Record<string, { name: string; avatar?: string }> = {};
            (profiles || []).forEach((row: any) => {
                const name = (row.nickname || row.full_name || 'Invitado').trim() || 'Invitado';
                next[row.id] = { name, avatar: row.avatar_url || undefined };
            });
            setNameMap(prev => ({ ...prev, ...next }));
        })();
        return () => { cancelled = true; };
    }, [participantIds.join(',')]);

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

    const mappedParticipants = participants.map(p => {
        let metadata = { handRaised: false, avatar: undefined };
        try {
            if (p.metadata) metadata = JSON.parse(p.metadata);
        } catch { }
        const uid = userIdFromIdentity(p.identity);
        const resolved = uid ? nameMap[uid] : null;
        const displayName = resolved?.name || (p.identity.startsWith('anon-') ? 'Invitado' : p.identity);
        const avatar = resolved?.avatar || (metadata as any).avatar;
        const isVoicePending = !!(uid && pendingVoiceUserIds.has(uid));
        const handMeta = !!(metadata as any).handRaised;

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
