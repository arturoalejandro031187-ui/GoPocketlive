'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParticipants } from '@livekit/components-react';
import { Mic, MicOff } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { extractProfileUserIdFromLiveKitIdentity } from '@/lib/live/livekitIdentity';

interface VoiceParticipantsGridProps {
    hostId?: string;
}

export function VoiceParticipantsGrid({ hostId }: VoiceParticipantsGridProps) {
    let participants: any[] = [];
    try {
        participants = useParticipants();
    } catch {
        // Safe fallback
    }

    const speakerParticipants = useMemo(
        () =>
            participants.filter((p) => {
                const pid = extractProfileUserIdFromLiveKitIdentity(p.identity) || p.identity;
                if (hostId && (p.identity === hostId || pid === hostId)) return false;

                let isSpeaker = false;
                try {
                    const meta = JSON.parse(p.metadata || '{}');
                    isSpeaker = meta.role === 'speaker';
                } catch {
                    isSpeaker = p.isMicrophoneEnabled && !p.isCameraEnabled;
                }

                return isSpeaker;
            }),
        [participants, hostId]
    );

    const profileIds = useMemo(() => {
        const s = new Set<string>();
        speakerParticipants.forEach((p) => {
            const uid = extractProfileUserIdFromLiveKitIdentity(p.identity);
            if (uid) s.add(uid);
        });
        return Array.from(s);
    }, [speakerParticipants]);

    const [nameMap, setNameMap] = useState<Record<string, { name: string; avatar?: string }>>({});

    useEffect(() => {
        if (profileIds.length === 0) return;
        let cancelled = false;
        (async () => {
            const { data } = await supabase
                .from('profiles')
                .select('id, full_name, nickname, avatar_url')
                .in('id', profileIds);
            if (cancelled) return;
            const next: Record<string, { name: string; avatar?: string }> = {};
            (data || []).forEach((row: { id: string; full_name?: string | null; nickname?: string | null; avatar_url?: string | null }) => {
                const name = (row.nickname || row.full_name || 'Invitado').trim() || 'Invitado';
                next[row.id] = { name, avatar: row.avatar_url || undefined };
            });
            setNameMap((prev) => ({ ...prev, ...next }));
        })();
        return () => {
            cancelled = true;
        };
    }, [profileIds.join(',')]);

    if (speakerParticipants.length === 0) return null;

    return (
        <div className="mx-4 my-2 flex flex-wrap items-center justify-center gap-4 rounded-2xl border border-white/5 bg-black/40 p-4 backdrop-blur-md">
            {speakerParticipants.map((participant) => {
                const uid = extractProfileUserIdFromLiveKitIdentity(participant.identity);
                return (
                    <VoiceAvatar
                        key={participant.identity}
                        participant={participant}
                        profile={uid ? nameMap[uid] : undefined}
                    />
                );
            })}
        </div>
    );
}

function VoiceAvatar({
    participant,
    profile,
}: {
    participant: any;
    profile?: { name: string; avatar?: string };
}) {
    const isSpeaking = participant.isSpeaking;
    let metadata: { displayName?: string; avatar?: string; role?: string } = {};
    try {
        metadata = JSON.parse(participant.metadata || '{}');
    } catch {
        metadata = {};
    }

    const uid = extractProfileUserIdFromLiveKitIdentity(participant.identity);
    const name =
        profile?.name ||
        participant.name?.trim() ||
        metadata.displayName?.trim() ||
        (participant.identity?.startsWith('anon-') ? 'Invitado' : uid ? 'Oyente' : participant.identity);
    const avatar = profile?.avatar || metadata.avatar || '';

    return (
        <div className="group flex flex-col items-center gap-2">
            <div
                className={`relative flex h-16 w-16 items-center justify-center rounded-full transition-all duration-300 ${
                    isSpeaking ? 'scale-110 ring-4 ring-green-500 ring-offset-2 ring-offset-black' : 'ring-2 ring-white/10'
                }`}
            >
                {avatar ? (
                    <img src={avatar} alt="" className="h-full w-full rounded-full object-cover" />
                ) : (
                    <div className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br from-gray-700 to-gray-900 text-xl font-bold uppercase text-white">
                        {String(name).charAt(0)}
                    </div>
                )}

                <div
                    className={`absolute -bottom-1 -right-1 rounded-full border-2 border-black p-1 ${
                        participant.isMicrophoneEnabled ? 'bg-green-500' : 'bg-red-500'
                    }`}
                >
                    {participant.isMicrophoneEnabled ? (
                        <Mic className="h-3 w-3 text-white" />
                    ) : (
                        <MicOff className="h-3 w-3 text-white" />
                    )}
                </div>

                {isSpeaking && <div className="absolute -inset-1 animate-ping rounded-full bg-green-500/20" />}
            </div>
            <span className="max-w-[100px] truncate text-[10px] font-medium text-gray-300">{name}</span>
        </div>
    );
}
