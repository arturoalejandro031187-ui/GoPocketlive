'use client';

import React, { useEffect, useState, useRef } from 'react';
import { supabase } from '@/lib/supabase/client';

interface LiveSubtitlesProps {
    sessionId: string;
    isHost: boolean;
    isActive: boolean;
}

export function LiveSubtitles({
    sessionId,
    isHost,
    isActive
}: LiveSubtitlesProps) {
    const [text, setText] = useState('');
    const [transcript, setTranscript] = useState('');
    const recognitionRef = useRef<any>(null);

    // 1. Host side: Capture speech and broadcast
    useEffect(() => {
        if (!isHost || !isActive) {
            if (recognitionRef.current) {
                recognitionRef.current.stop();
            }
            return;
        }

        // Check for Web Speech API support
        const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (!SpeechRecognition) {
            console.warn('Speech Recognition not supported in this browser.');
            return;
        }

        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'es-MX';

        recognition.onresult = (event: any) => {
            let interimTranscript = '';
            let finalTranscript = '';

            for (let i = event.resultIndex; i < event.results.length; ++i) {
                if (event.results[i].isFinal) {
                    finalTranscript += event.results[i][0].transcript;
                } else {
                    interimTranscript += event.results[i][0].transcript;
                }
            }

            const currentText = finalTranscript || interimTranscript;
            if (currentText.trim()) {
                setTranscript(currentText);
                // Broadcast to all viewers
                supabase.channel(`subtitles:${sessionId}`).send({
                    type: 'broadcast',
                    event: 'caption',
                    payload: { text: currentText }
                });
            }
        };

        recognition.start();
        recognitionRef.current = recognition;

        return () => {
            recognition.stop();
        };
    }, [isHost, isActive, sessionId]);

    // 2. Viewer side: Subscribe to broadcast
    useEffect(() => {
        if (isHost) return;

        const channel = supabase.channel(`subtitles:${sessionId}`);

        channel
            .on('broadcast', { event: 'caption' }, (payload) => {
                setText(payload.payload.text);
                // Fade out after 5 seconds of silence
                const timer = setTimeout(() => setText(''), 5000);
                return () => clearTimeout(timer);
            })
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [isHost, sessionId]);

    const displayText = isHost ? transcript : text;

    if (!displayText || !isActive) return null;

    return (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-[90] max-w-[80%] pointer-events-none">
            <div className="bg-black/60 backdrop-blur-md px-4 py-2 rounded-lg text-white text-lg font-medium text-center shadow-2xl animate-in fade-in slide-in-from-bottom-2 duration-300">
                {displayText}
            </div>
        </div>
    );
}
