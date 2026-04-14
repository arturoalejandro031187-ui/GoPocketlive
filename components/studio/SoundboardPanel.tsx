'use client';

import { useState, useEffect, useRef } from 'react';
import { Plus, Play, Trash2, Loader2 } from 'lucide-react';
import { supabase, supabaseLiveBrowser } from '@/lib/supabase/client';
import type { SoundboardAudio } from '@/components/meeting/HostStateBroadcaster';

function useSoundboardPlay(sessionId: string, isHost: boolean, onPlayReceived?: (url: string) => void) {
    useEffect(() => {
        if (!sessionId) return;
        const ch = supabaseLiveBrowser.channel(`soundboard_play:${sessionId}`);
        if (!isHost && onPlayReceived) {
            ch.on('broadcast', { event: 'play' }, ({ payload }) => {
                if (payload?.url) onPlayReceived(payload.url);
            }).subscribe();
        }
        return () => { supabaseLiveBrowser.removeChannel(ch); };
    }, [sessionId, isHost, onPlayReceived]);
}

function playAudioUrl(url: string) {
    const audio = new Audio(url);
    audio.volume = 1;
    audio.play().catch(() => {});
}

interface SoundboardPanelProps {
    sessionId: string;
    isHost: boolean;
    audios: SoundboardAudio[];
    onAudiosChange?: (audios: SoundboardAudio[]) => void;
    onPlay?: (audio: SoundboardAudio) => void;
}

export function SoundboardPanel({
    sessionId,
    isHost,
    audios,
    onAudiosChange,
    onPlay,
}: SoundboardPanelProps) {
    const [list, setList] = useState<SoundboardAudio[]>(audios);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const fileRef = useRef<HTMLInputElement>(null);
    const channelRef = useRef<any>(null);
    const playChannelRef = useRef<any>(null);

    useSoundboardPlay(sessionId, isHost, (url) => playAudioUrl(url));

    useEffect(() => {
        if (!isHost || !sessionId) return;
        playChannelRef.current = supabaseLiveBrowser.channel(`soundboard_play:${sessionId}`);
        playChannelRef.current.subscribe();
        return () => { supabaseLiveBrowser.removeChannel(playChannelRef.current); };
    }, [sessionId, isHost]);

    useEffect(() => {
        setList(audios);
    }, [audios]);

    const fetchAudios = async () => {
        const { data } = await supabaseLiveBrowser
            .from('live_soundboard_audios')
            .select('id, url, name, duration_sec')
            .eq('session_id', sessionId)
            .order('created_at', { ascending: true });
        const items = (data || []).map(r => ({
            id: r.id,
            url: r.url,
            name: r.name,
            duration_sec: r.duration_sec,
        }));
        setList(items);
        onAudiosChange?.(items);
    };

    useEffect(() => {
        fetchAudios().finally(() => setLoading(false));
    }, [sessionId]);

    useEffect(() => {
        const ch = supabaseLiveBrowser.channel(`soundboard:${sessionId}`);
        ch.on('postgres_changes', {
            event: 'INSERT',
            schema: 'public',
            table: 'live_soundboard_audios',
            filter: `session_id=eq.${sessionId}`,
        }, () => fetchAudios())
         .on('postgres_changes', {
            event: 'DELETE',
            schema: 'public',
            table: 'live_soundboard_audios',
            filter: `session_id=eq.${sessionId}`,
        }, () => fetchAudios())
         .subscribe();
        channelRef.current = ch;
        return () => { supabaseLiveBrowser.removeChannel(ch); };
    }, [sessionId]);

    const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !isHost) return;
        if (!file.type.includes('audio') && !file.name.toLowerCase().endsWith('.mp3')) {
            return;
        }
        setUploading(true);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            const token = session?.access_token;
            if (!token) return;

            const fd = new FormData();
            fd.append('file', file);
            fd.append('sessionId', sessionId);

            const res = await fetch('/api/upload/soundboard', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                body: fd,
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);

            const newItem: SoundboardAudio = { id: data.id, url: data.url, name: data.name };
            setList(p => [...p, newItem]);
            onAudiosChange?.([...list, newItem]);
        } catch (err: any) {
            console.error('[Soundboard] Upload error:', err);
        } finally {
            setUploading(false);
            if (fileRef.current) fileRef.current.value = '';
        }
    };

    const handleDelete = async (id: string) => {
        if (!isHost) return;
        await supabaseLiveBrowser.from('live_soundboard_audios').delete().eq('id', id).eq('session_id', sessionId);
        setList(p => p.filter(a => a.id !== id));
        onAudiosChange?.(list.filter(a => a.id !== id));
    };

    const handlePlay = (audio: SoundboardAudio) => {
        playAudioUrl(audio.url);
        onPlay?.(audio);
        if (isHost && playChannelRef.current) {
            playChannelRef.current.send({ type: 'broadcast', event: 'play', payload: { url: audio.url } });
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center py-6">
                <Loader2 className="w-5 h-5 animate-spin text-gray-500" />
            </div>
        );
    }

    const hideUpload = true; // Ocultar subida MP3 (no funciona por el momento)

    return (
        <div className="space-y-2">
            {isHost && !hideUpload && (
                <>
                    <input ref={fileRef} type="file" accept="audio/mpeg,audio/mp3,.mp3" onChange={handleUpload} className="hidden" />
                    <button
                        onClick={() => fileRef.current?.click()}
                        disabled={uploading}
                        className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border-2 border-dashed border-white/15 hover:border-emerald-500/40 bg-white/5 text-gray-400 hover:text-emerald-400 text-[11px] font-bold disabled:opacity-50"
                    >
                        {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                        Subir MP3
                    </button>
                </>
            )}

            <div className="space-y-1 max-h-40 overflow-y-auto live-scroll">
                {list.length === 0 ? (
                    <p className="text-[10px] text-gray-500 text-center py-4">No hay audios</p>
                ) : (
                    list.map(a => (
                        <div
                            key={a.id}
                            className="flex items-center gap-2 bg-white/5 rounded-lg px-3 py-2 border border-white/5 hover:border-emerald-500/20 group"
                        >
                            <button
                                onClick={() => handlePlay(a)}
                                className="w-8 h-8 flex items-center justify-center rounded-full bg-emerald-600/30 hover:bg-emerald-500/50 text-emerald-400 shrink-0"
                            >
                                <Play className="w-3.5 h-3.5 fill-emerald-400" />
                            </button>
                            <span className="flex-1 text-[11px] font-medium text-white truncate">{a.name}</span>
                            {isHost && (
                                <button
                                    onClick={() => handleDelete(a.id)}
                                    className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-red-500/20 text-red-400 transition-opacity"
                                >
                                    <Trash2 className="w-3 h-3" />
                                </button>
                            )}
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}
