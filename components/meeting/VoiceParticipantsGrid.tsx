'use client';

import React from 'react';
import { useParticipants } from '@livekit/components-react';
import { Mic, MicOff } from 'lucide-react';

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

    // Filter for speakers (not the host, and ideally with role='speaker' in metadata)
    const speakerParticipants = participants.filter(p => {
        if (p.identity === hostId) return false;
        
        // Try to parse metadata to check role
        let isSpeaker = false;
        try {
            const meta = JSON.parse(p.metadata || '{}');
            isSpeaker = meta.role === 'speaker';
        } catch {
            // Fallback: if they are publishing audio but not video, they might be a speaker
            isSpeaker = p.isMicrophoneEnabled && !p.isCameraEnabled;
        }
        
        return isSpeaker;
    });

    if (speakerParticipants.length === 0) return null;

    return (
        <div className="flex flex-wrap gap-4 p-4 items-center justify-center bg-black/40 backdrop-blur-md rounded-2xl border border-white/5 mx-4 my-2">
            {speakerParticipants.map(participant => (
                <VoiceAvatar key={participant.identity} participant={participant} />
            ))}
        </div>
    );
}

function VoiceAvatar({ participant }: { participant: any }) {
    const isSpeaking = participant.isSpeaking;
    let metadata: any = {};
    try {
        metadata = JSON.parse(participant.metadata || '{}');
    } catch {}

    const name = participant.name || metadata.displayName || participant.identity;
    const avatar = metadata.avatar || '';

    return (
        <div className="flex flex-col items-center gap-2 group">
            <div className={`relative w-16 h-16 rounded-full flex items-center justify-center transition-all duration-300 ${isSpeaking ? 'ring-4 ring-green-500 ring-offset-2 ring-offset-black scale-110' : 'ring-2 ring-white/10'}`}>
                {avatar ? (
                    <img src={avatar} alt={name} className="w-full h-full rounded-full object-cover" />
                ) : (
                    <div className="w-full h-full rounded-full bg-gradient-to-br from-gray-700 to-gray-900 flex items-center justify-center text-xl font-bold text-white uppercase">
                        {name.charAt(0)}
                    </div>
                )}
                
                {/* Status Icon */}
                <div className={`absolute -bottom-1 -right-1 p-1 rounded-full border-2 border-black ${participant.isMicrophoneEnabled ? 'bg-green-500' : 'bg-red-500'}`}>
                    {participant.isMicrophoneEnabled ? <Mic className="w-3 h-3 text-white" /> : <MicOff className="w-3 h-3 text-white" />}
                </div>

                {/* Speaking Animation */}
                {isSpeaking && (
                    <div className="absolute -inset-1 rounded-full bg-green-500/20 animate-ping" />
                )}
            </div>
            <span className="text-[10px] font-medium text-gray-300 max-w-[80px] truncate">{name}</span>
        </div>
    );
}
