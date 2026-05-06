'use client';

import { useState, useEffect, useRef } from 'react';
import { Send, Image as ImageIcon, Loader2, MessageSquare } from 'lucide-react';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';

type Message = {
    id: string;
    body: string | null;
    images: string[];
    created_at: string;
    user_id: string;
    profiles: {
        nickname: string | null;
        full_name: string | null;
        avatar_url: string | null;
    } | null;
};

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 45000): Promise<Response> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(input, { ...init, signal: controller.signal });
    } finally {
        window.clearTimeout(timer);
    }
}

export default function CommunityChat({ communityId, token, userId }: { communityId: string, token: string | null, userId: string | null }) {
    const [messages, setMessages] = useState<Message[]>([]);
    const [loading, setLoading] = useState(true);
    const [body, setBody] = useState('');
    const [sending, setSending] = useState(false);
    const [uploadingImage, setUploadingImage] = useState(false);
    const scrollRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const fetchMessages = async () => {
        if (!token) return;
        try {
            const res = await fetchWithTimeout(`/api/communities/${communityId}/chat`, {
                headers: { authorization: `Bearer ${token}` }
            });
            const data = await res.json();
            if (res.ok) {
                setMessages(data.messages || []);
            }
        } catch (err) {
            console.error('Error fetching chat messages:', err);
            logClientUiIssue({ eventType: 'ui_community_chat_load_error' });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchMessages();
        const interval = setInterval(fetchMessages, 5000); // Polling cada 5s
        return () => clearInterval(interval);
    }, [communityId, token]);

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [messages]);

    const handleSend = async (e?: React.FormEvent, imageUrls: string[] = []) => {
        if (e) e.preventDefault();
        if (!token || (!body.trim() && imageUrls.length === 0) || sending) return;

        setSending(true);
        try {
            const res = await fetchWithTimeout(`/api/communities/${communityId}/chat`, {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    authorization: `Bearer ${token}` 
                },
                body: JSON.stringify({ 
                    body: body.trim(),
                    images: imageUrls
                })
            });
            if (res.ok) {
                setBody('');
                fetchMessages();
            }
        } catch (err) {
            console.error('Error sending message:', err);
            logClientUiIssue({ eventType: 'ui_community_chat_send_error' });
        } finally {
            setSending(false);
        }
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0 || !token) return;

        setUploadingImage(true);
        try {
            const formData = new FormData();
            formData.append('files', files[0]);
            formData.append('purpose', 'post');

            const res = await fetchWithTimeout('/api/social/upload', {
                method: 'POST',
                headers: { authorization: `Bearer ${token}` },
                body: formData
            });

            if (res.ok) {
                const data = await res.json();
                if (data.urls && data.urls.length > 0) {
                    // Send message immediately with the image
                    await handleSend(undefined, data.urls);
                }
            } else {
                const d = await res.json();
                alert(d.error || 'Error al subir imagen');
            }
        } catch (err) {
            logClientUiIssue({ eventType: 'ui_community_chat_upload_error' });
            alert('Error de red al subir imagen');
        } finally {
            setUploadingImage(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    if (loading && messages.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-20 text-gray-400">
                <Loader2 className="w-8 h-8 animate-spin mb-2" />
                <p className="text-sm">Cargando chat...</p>
            </div>
        );
    }

    return (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 flex flex-col h-[600px] overflow-hidden">
            <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-gray-50">
                <div className="flex items-center gap-2 font-bold text-gray-900 text-sm">
                    <MessageSquare className="w-4 h-4 text-pink-600" />
                    Chat Global de la Comunidad
                </div>
                <div className="text-[10px] text-gray-400 uppercase tracking-widest font-bold flex items-center gap-1.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                    En vivo
                </div>
            </div>

            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50/30">
                {messages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-gray-400 text-center px-10">
                        <MessageSquare className="w-10 h-10 mb-2 opacity-20" />
                        <p className="text-sm italic">No hay mensajes aún. ¡Sé el primero en saludar!</p>
                    </div>
                ) : (
                    messages.map((msg) => {
                        const isMe = msg.user_id === userId;
                        return (
                            <div key={msg.id} className={`flex items-start gap-2 ${isMe ? 'flex-row-reverse' : ''}`}>
                                {!isMe && (
                                    <img src={msg.profiles?.avatar_url || '/placeholder-avatar.png'} className="w-8 h-8 rounded-full object-cover shrink-0 mt-1 shadow-sm" />
                                )}
                                <div className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} max-w-[80%]`}>
                                    {!isMe && (
                                        <span className="text-[10px] font-bold text-gray-500 mb-0.5 ml-1">
                                            {msg.profiles?.full_name || msg.profiles?.nickname}
                                        </span>
                                    )}
                                    <div className={`flex flex-col gap-2`}>
                                        {msg.images && msg.images.length > 0 && (
                                            <div className="rounded-2xl overflow-hidden border border-gray-100 shadow-sm">
                                                <img src={msg.images[0]} alt="Adjunto" className="max-w-full max-h-[300px] object-contain bg-gray-100" />
                                            </div>
                                        )}
                                        {msg.body && (
                                            <div className={`px-4 py-2 rounded-2xl text-sm shadow-sm ${isMe ? 'bg-pink-600 text-white rounded-tr-none' : 'bg-white text-gray-800 border border-gray-100 rounded-tl-none'}`}>
                                                {msg.body}
                                            </div>
                                        )}
                                    </div>
                                    <span className="text-[9px] text-gray-400 mt-1 px-1">
                                        {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            <form onSubmit={handleSend} className="p-3 border-t border-gray-100 bg-white">
                <input 
                    type="file" 
                    className="hidden" 
                    ref={fileInputRef} 
                    accept="image/*"
                    onChange={handleFileChange}
                />
                <div className="flex items-center gap-2 bg-gray-50 rounded-2xl px-4 py-1.5 ring-1 ring-inset ring-gray-200 focus-within:ring-2 focus-within:ring-pink-500 transition-all">
                    <button 
                        type="button" 
                        className="p-1.5 text-gray-400 hover:text-pink-600 transition-colors disabled:opacity-50"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingImage || sending || !token}
                    >
                        {uploadingImage ? <Loader2 className="w-5 h-5 animate-spin" /> : <ImageIcon className="w-5 h-5" />}
                    </button>
                    <input 
                        className="flex-1 bg-transparent border-none focus:ring-0 outline-none text-sm text-gray-900 py-2 placeholder:text-gray-400"
                        placeholder={uploadingImage ? "Subiendo foto..." : "Escribe un mensaje..."}
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        disabled={!token || uploadingImage}
                    />
                    <button 
                        type="submit" 
                        disabled={(!body.trim() && !uploadingImage) || sending || !token}
                        className="p-2 bg-pink-600 text-white rounded-xl disabled:bg-gray-200 disabled:text-gray-400 transition-all active:scale-95"
                    >
                        {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    </button>
                </div>
                {!token && (
                    <p className="text-[10px] text-center text-pink-600 font-bold mt-2">Debes iniciar sesión para participar en el chat</p>
                )}
            </form>
        </div>
    );
}
