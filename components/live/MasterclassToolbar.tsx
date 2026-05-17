'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import {
    Presentation, ChevronLeft, ChevronRight, Plus, Send, Pin,
    CheckCircle, X, Download, Award, GraduationCap, Youtube, Pencil,
    VolumeX, UserX, Ban, Video, Eye, EyeOff, Trash2,
} from 'lucide-react';
import { HostAccessPanel } from '@/components/meeting/HostAccessPanel';
import { SimulcastPanel } from '@/components/meeting/SimulcastPanel';
import { QRCameraManager } from '@/components/studio/QRCameraManager';
import { AudioEqualizer } from '@/components/studio/AudioEqualizer';
import { VoiceYoutubeMixer } from '@/components/live/VoiceYoutubeMixer';
import { VideoFilters } from '@/components/studio/VideoFilters';
import { WallpaperUploader } from '@/components/studio/WallpaperUploader';
import { DeviceSelector } from '@/components/live/DeviceSelector';
import { LoginPromptModal } from '@/components/live/LoginPromptModal';
import { ParticipantsPanelWithData } from '@/components/meeting/ParticipantsPanelWithData';
import { supabase, supabaseLiveBrowser } from '@/lib/supabase/client';
import { liveChatAvatarSrc, liveChatDisplayName } from '@/lib/live/liveChatProfileDisplay';
import { moderateLiveChatMessage } from '@/lib/live/liveChatMessageModerate';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';
import { parseNonJsonUploadError } from '@/lib/http/uploadErrors';

interface Slide { id: number; title: string; imageUrl?: string; }
interface Question { id: string; user: string; text: string; status: 'pending' | 'pinned' | 'answered'; reply?: string; }
interface Poll { id: string; question: string; options: { text: string; votes: number }[]; active: boolean; }

import { extractYouTubeId } from '@/lib/utils/youtube';

/** Si el usuario pegó el enlace en nombre o descripción en vez del campo URL. */
function scrapeHttpUrl(...chunks: string[]): string {
    for (const c of chunks) {
        const s = String(c || '').trim();
        if (!s) continue;
        const m = s.match(/https?:\/\/[^\s<>"']+/i);
        if (m) return m[0].replace(/[,;.]+$/, '');
    }
    return '';
}

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 45000): Promise<Response> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(input, { ...init, signal: controller.signal });
    } finally {
        window.clearTimeout(timer);
    }
}

interface MasterclassToolbarProps {
    sessionId: string;
    isHost: boolean;
    onSlideChange?: (slideIndex: number, showSlides: boolean) => void;
    onSlideImageChange?: (imageUrl: string | null) => void;
    onYouTubeVideoChange?: (videoId: string | null) => void;
    onVideoFilterChange?: (filter: string) => void;
    onProcessedAudioStream?: (stream: MediaStream | null) => void;
    localAudioStream?: MediaStream | null;
    activeCameraId?: string | null;
    onActiveCameraChange?: (id: string | null) => void;
    onWidgetSync?: (data: { visible: boolean; name: string; price: number; description: string; link: string }) => void;
    onTogglePDFReader?: () => void;
    isPDFReaderOn?: boolean;
    voiceRequests?: any[];
    onApproveVoice?: (userId: string) => void;
    onPromote?: (id: string, canPublish: boolean) => void;
    activeTab?: string | null;
    onTabChange?: (tab: any) => void;
    onWallpaperChange?: (url: string | null) => void;
    youtubeVideoId?: string | null;
    mixerVoiceVolume?: number;
    mixerVoiceMuted?: boolean;
    onMixerVoiceVolume?: (v: number) => void;
    onMixerVoiceMuteToggle?: () => void;
    mixerYoutubeVolume?: number;
    mixerYoutubeMuted?: boolean;
    onMixerYoutubeVolume?: (v: number) => void;
    onMixerYoutubeMuteToggle?: () => void;
    mode?: 'masterclass' | 'subastas';
    /** Para moderación: no silenciar al anfitrión del live por error */
    hostUserId?: string | null;
}

export function MasterclassToolbar({
    sessionId, isHost, onSlideChange, onSlideImageChange, onYouTubeVideoChange, onVideoFilterChange, onProcessedAudioStream, localAudioStream, activeCameraId, onActiveCameraChange, onWidgetSync, onTogglePDFReader, isPDFReaderOn,
    voiceRequests, onApproveVoice, onPromote, activeTab, onTabChange, onWallpaperChange,
    youtubeVideoId,
    mixerVoiceVolume = 100, mixerVoiceMuted = false, onMixerVoiceVolume, onMixerVoiceMuteToggle,
    mixerYoutubeVolume = 100, mixerYoutubeMuted = false, onMixerYoutubeVolume, onMixerYoutubeMuteToggle,
    mode = 'masterclass',
    hostUserId = null,
}: MasterclassToolbarProps) {
    /** Evita re-suscribir `live_sync` en cada render del padre (onWidgetSync inline rompía el canal y el botón Editar). */
    const onWidgetSyncRef = useRef(onWidgetSync);
    useEffect(() => {
        onWidgetSyncRef.current = onWidgetSync;
    }, [onWidgetSync]);

    const [localTab, setLocalTab] = useState<'chat' | 'slides' | 'qa' | 'encuestas' | 'recursos' | 'acceso' | 'simulcast' | 'camaras' | 'config' | 'youtube' | 'lector' | 'participants'>('chat');

    const tab = activeTab || localTab;
    const setTab = (t: any) => {
        if (onTabChange) onTabChange(t);
        else setLocalTab(t);
    };

    // ── Chat State ──────────────────────────────────────────────────────────
    const [messages, setMessages] = useState<any[]>([]);
    const [newMsg, setNewMsg] = useState('');
    const [sending, setSending] = useState(false);
    const [showLoginForm, setShowLoginForm] = useState(false);
    const chatEndRef = useRef<HTMLDivElement>(null);

    // ── Auth Session (cached via listener) ──────────────────────────────────
    const [authSession, setAuthSession] = useState<any>(null);
    const [authUserName, setAuthUserName] = useState<string | null>(null);
    const [authAvatarUrl, setAuthAvatarUrl] = useState<string | null>(null);
    const chatReloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        // Load initial session
        supabase.auth.getSession().then(({ data: { session } }) => {
            setAuthSession(session);
            if (session?.user) {
                const meta = session.user.user_metadata;
                setAuthUserName(meta?.full_name || meta?.username || session.user.email?.split('@')[0] || null);
                const pic = meta?.avatar_url || meta?.picture;
                setAuthAvatarUrl(typeof pic === 'string' && pic.trim() ? pic.trim() : null);
            }
        });
        // Listen for auth changes (login, logout, token refresh)
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            setAuthSession(session);
            if (session?.user) {
                const meta = session.user.user_metadata;
                setAuthUserName(meta?.full_name || meta?.username || session.user.email?.split('@')[0] || null);
                const pic = meta?.avatar_url || meta?.picture;
                setAuthAvatarUrl(typeof pic === 'string' && pic.trim() ? pic.trim() : null);
            } else {
                setAuthUserName(null);
                setAuthAvatarUrl(null);
            }
        });
        return () => subscription.unsubscribe();
    }, []);

    const loadMessages = useCallback(async () => {
        try {
            const headers: Record<string, string> = {};
            if (authSession?.access_token) headers.Authorization = `Bearer ${authSession.access_token}`;
            const res = await fetchWithTimeout(`/api/live/chat?session_id=${sessionId}`, { headers });
            const data = await res.json();
            if (data.messages) setMessages(data.messages);
        } catch {
            logClientUiIssue({ eventType: 'ui_masterclass_chat_load_error' });
        }
    }, [sessionId, authSession?.access_token]);

    const scheduleChatReloadFromApi = useCallback(() => {
        if (chatReloadTimerRef.current) clearTimeout(chatReloadTimerRef.current);
        chatReloadTimerRef.current = setTimeout(() => {
            chatReloadTimerRef.current = null;
            void loadMessages();
        }, 400);
    }, [loadMessages]);

    const moderateChatUser = async (targetUserId: string, action: 'mute' | 'ban' | 'kick') => {
        const token = authSession?.access_token;
        if (!token) {
            alert('Inicia sesión para moderar');
            return;
        }
        try {
            const res = await fetchWithTimeout('/api/live/chat/moderate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ session_id: sessionId, target_user_id: targetUserId, action }),
            });
            const data = await res.json();
            alert((data as { message?: string }).message || (data as { error?: string }).error || 'Listo');
        } catch {
            alert('No se pudo aplicar la moderación');
        }
    };

    const moderateChatMessageRow = async (messageId: string, action: 'hide' | 'show' | 'delete') => {
        const token = authSession?.access_token;
        if (!token) {
            alert('Inicia sesión para moderar');
            return;
        }
        if (action === 'delete' && !confirm('¿Eliminar este mensaje para todos?')) return;
        const r = await moderateLiveChatMessage(sessionId, messageId, action, token);
        if (!r.ok) alert(r.error || 'No se pudo completar');
        void loadMessages();
    };

    useEffect(() => {
        loadMessages();
        // Realtime subscription for instant updates
        const channel = supabaseLiveBrowser
            .channel(`sidebar_chat:${sessionId}`)
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'live_chat_messages', filter: `session_id=eq.${sessionId}` },
                async (payload) => {
                    const msg = payload.new as any;
                    const body = String(msg?.message ?? msg?.content ?? '').trim();
                    let profile: any = null;
                    if (msg.business_profile_id) {
                        const { data: bp } = await supabaseLiveBrowser
                            .from('business_profiles')
                            .select('id, name, avatar_url, handle')
                            .eq('id', msg.business_profile_id)
                            .maybeSingle();
                        if (bp) {
                            profile = {
                                id: msg.user_id,
                                full_name: bp.name,
                                avatar_url: bp.avatar_url,
                                nickname: bp.handle,
                                is_business: true,
                            };
                        }
                    } else {
                        const { data: p } = await supabaseLiveBrowser
                            .from('profiles')
                            .select('id, full_name, nickname, avatar_url')
                            .eq('id', msg.user_id)
                            .maybeSingle();
                        profile = p;
                    }
                    if (!profile) scheduleChatReloadFromApi();
                    const newMessage = {
                        id: msg.id,
                        message: body,
                        created_at: msg.created_at,
                        user_id: msg.user_id,
                        business_profile_id: msg.business_profile_id ?? null,
                        is_hidden: !!(msg as { is_hidden?: boolean }).is_hidden,
                        deleted_at: (msg as { deleted_at?: string | null }).deleted_at ?? null,
                        profiles: profile,
                    };
                    setMessages(prev => {
                        if (prev.some(m => m.id === msg.id)) return prev;
                        const filtered = prev.filter(m => !(String(m.id).startsWith('temp-') && m.message === body && m.user_id === msg.user_id));
                        return [...filtered, newMessage];
                    });
                }
            )
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'live_chat_messages', filter: `session_id=eq.${sessionId}` },
                () => { void loadMessages(); },
            )
            .subscribe();
        // Polling fallback every 5s (in case Realtime doesn't fire)
        const pollInterval = setInterval(loadMessages, 5000);
        return () => {
            if (chatReloadTimerRef.current) clearTimeout(chatReloadTimerRef.current);
            supabaseLiveBrowser.removeChannel(channel);
            clearInterval(pollInterval);
        };
    }, [loadMessages, scheduleChatReloadFromApi, sessionId]);

    useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

    const sendChatMessage = async () => {
        const text = newMsg.trim();
        if (!text || sending) return;
        setSending(true);
        const tempId = `temp-${Date.now()}`;

        try {
            const token = authSession?.access_token;
            const userId = authSession?.user?.id || 'anon';

            if (!token) { setShowLoginForm(true); setSending(false); return; }

            // Optimistic: add message immediately
            const { data: profile } = await supabase.from('profiles').select('id, full_name, nickname, avatar_url').eq('id', userId).maybeSingle();
            setMessages(prev => [...prev, {
                id: tempId,
                message: text,
                created_at: new Date().toISOString(),
                user_id: userId,
                profiles: profile || { full_name: 'Tú', nickname: null, avatar_url: null },
            }]);
            setNewMsg('');

            const res = await fetchWithTimeout('/api/live/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ session_id: sessionId, message: text }),
            });
            const data = await res.json();

            if (!res.ok || data.error) {
                // Remove optimistic message and show error
                setMessages(prev => prev.filter(m => m.id !== tempId));
                alert(data.error || 'Error al enviar mensaje');
            } else if (data.ok && data.message) {
                // Replace temp with real message
                setMessages(prev => prev.map(m => m.id === tempId ? data.message : m));
            }
        } catch (e: any) {
            logClientUiIssue({ eventType: 'ui_masterclass_chat_send_error' });
            setMessages(prev => prev.filter(m => m.id !== tempId));
            alert('Error de red al enviar mensaje');
        } finally { setSending(false); }
    };

    const QUICK_EMOJIS = ['😀', '❤️', '🔥', '👏', '🎉', '😂', '👍', '🙌', '💯', '✨'];

    // Slide Navigator — supports up to 30 PDFs accumulated
    const MAX_PDF_FILES = 30;
    const [slides, setSlides] = useState<Slide[]>([]);
    const [currentSlide, setCurrentSlide] = useState(0);
    const [slideMode, setSlideMode] = useState(false);
    const [loadingPdf, setLoadingPdf] = useState(false);
    const [pdfFiles, setPdfFiles] = useState<{ name: string; pageCount: number; startIndex: number }[]>([]);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const slidesChannelRef = useRef<any>(null);

    // Q&A Moderated
    const [questions, setQuestions] = useState<Question[]>([]);
    const [newQ, setNewQ] = useState('');
    const [pinnedQ, setPinnedQ] = useState<Question | null>(null);
    const [replyTexts, setReplyTexts] = useState<Record<string, string>>({});

    // Polls
    const [polls, setPolls] = useState<Poll[]>([]);
    const [showCreatePoll, setShowCreatePoll] = useState(false);
    const [newPoll, setNewPoll] = useState({ question: '', options: ['', ''] });
    const [votedPolls, setVotedPolls] = useState<Set<string>>(new Set());

    // Resources — dynamic
    type Resource = { id: string; kind: 'pdf' | 'image' | 'link' | 'youtube' | 'text'; name: string; description?: string; url?: string; size?: string };
    const [resources, setResources] = useState<Resource[]>([]);
    const [showAddResource, setShowAddResource] = useState(false);
    const [newResourceKind, setNewResourceKind] = useState<Resource['kind']>('link');
    const [newResourceName, setNewResourceName] = useState('');
    const [newResourceUrl, setNewResourceUrl] = useState('');
    const [newResourceDesc, setNewResourceDesc] = useState('');
    const [uploadingResource, setUploadingResource] = useState(false);
    const [resourceFormError, setResourceFormError] = useState<string | null>(null);
    const resourceFileRef = useRef<HTMLInputElement>(null);
    const resourceUrlInputRef = useRef<HTMLInputElement>(null);
    const resourceChannelRef = useRef<any>(null);
    const resourcesRef = useRef<Resource[]>([]);
    resourcesRef.current = resources;

    // Course widget
    const [showCourseWidget, setShowCourseWidget] = useState(false);
    const [courseName, setCourseName] = useState('Certificación Oficial');
    const [coursePrice, setCoursePrice] = useState(250);
    const [courseDescription, setCourseDescription] = useState('Certificado con validez oficial al completar el curso.');
    const [courseLink, setCourseLink] = useState('');
    const [editingWidget, setEditingWidget] = useState(false);

    // Ref for stable visibility in broadcast handlers
    const widgetStateRef = useRef({ visible: showCourseWidget, name: courseName, price: coursePrice, description: courseDescription, link: courseLink });
    
    // Proactive broadcast for host widget edits
    useEffect(() => {
        widgetStateRef.current = { visible: showCourseWidget, name: courseName, price: coursePrice, description: courseDescription, link: courseLink };
        
        if (isHost && resourceChannelRef.current && editingWidget) {
            // Debounced sync while editing to avoid flood but keep real-time feel
            const timer = setTimeout(() => {
                const p = widgetStateRef.current;
                resourceChannelRef.current?.send({
                    type: 'broadcast',
                    event: 'cw:sync',
                    payload: p,
                });
                onWidgetSyncRef.current?.({
                    visible: !!p.visible,
                    name: String(p.name ?? ''),
                    price: Number(p.price) || 0,
                    description: String(p.description ?? ''),
                    link: String(p.link ?? ''),
                });
            }, 500);
            return () => clearTimeout(timer);
        }
    }, [showCourseWidget, courseName, coursePrice, courseDescription, courseLink, isHost, editingWidget]);

    // ── PDF Upload Handler (Storage-based) ─────────────────────────────────────
    // Renderiza cada página a JPEG y la sube a Supabase Storage.
    // Solo se transmite la URL pública por Realtime — sin límite de 32KB.
    const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        // Check if it's a PPT/PPTX — prompt to convert
        if (file.name.match(/\.(ppt|pptx)$/i)) {
            alert('Para cargar presentaciones PowerPoint, primero conviértelas a PDF.\n\nEn PowerPoint: Archivo → Guardar como → PDF');
            return;
        }

        if (!file.name.match(/\.pdf$/i)) {
            alert('Solo se aceptan archivos PDF');
            return;
        }

        setLoadingPdf(true);

        try {
            // Check file limit
            if (pdfFiles.length >= MAX_PDF_FILES) {
                alert(`Máximo ${MAX_PDF_FILES} archivos PDF por sesión.`);
                setLoadingPdf(false);
                return;
            }

            const pdfjsLib = await import('pdfjs-dist');
            pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

            const arrayBuffer = await file.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
            const newPages: Slide[] = [];
            // Start index for new pages
            const startIndex = slides.length;

            for (let i = 0; i < pdf.numPages; i++) {
                const page = await pdf.getPage(i + 1);
                const viewport = page.getViewport({ scale: 1.5 });
                const canvas = document.createElement('canvas');
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                const ctx = canvas.getContext('2d')!;
                await page.render({ canvasContext: ctx, viewport }).promise;

                // Convert to Blob for upload
                const blob: Blob = await new Promise(resolve =>
                    canvas.toBlob(b => resolve(b!), 'image/jpeg', 0.8)
                );

                // Upload to Supabase Storage via API
                const globalIndex = startIndex + i;
                const form = new FormData();
                form.append('file', blob, `slide_${globalIndex}.jpg`);
                form.append('sessionId', sessionId);
                form.append('pageIndex', String(globalIndex));

                const res = await fetchWithTimeout('/api/live/upload-slide', { method: 'POST', body: form }, 120000);
                const text = await res.text();
                let data: { error?: string; url?: string };
                try {
                    data = JSON.parse(text) as { error?: string; url?: string };
                } catch {
                    throw new Error(parseNonJsonUploadError(res.status, text));
                }
                if (!res.ok) throw new Error(data.error || 'No se pudo subir la diapositiva');

                if (data.url) {
                    newPages.push({ id: Date.now() + i, title: `${file.name} — Pág. ${i + 1}`, imageUrl: data.url });
                    // Broadcast this slide URL as soon as it's uploaded — instant sync
                    if (slidesChannelRef.current) {
                        slidesChannelRef.current.send({
                            type: 'broadcast',
                            event: 'sl:part',
                            payload: { index: globalIndex, imageUrl: data.url }
                        });
                    }
                } else {
                    console.error('[PDF] Upload failed for page', i + 1, data.error);
                    newPages.push({ id: Date.now() + i, title: `${file.name} — Pág. ${i + 1}` });
                }
            }

            // APPEND new pages to existing slides
            setSlides(prev => {
                setPdfFiles(pf => [...pf, { name: file.name, pageCount: pdf.numPages, startIndex }]);
                const combined = [...prev, ...newPages];
                setCurrentSlide(startIndex);
                return combined;
            });

            // Broadcast slide count update so viewers know total
            if (slidesChannelRef.current) {
                slidesChannelRef.current.send({
                    type: 'broadcast',
                    event: 'sl:metadata',
                    payload: { count: slides.length + newPages.length, fileName: file.name }
                });
            }

            setLoadingPdf(false);
        } catch (err) {
            logClientUiIssue({ eventType: 'ui_masterclass_slide_upload_error' });
            console.error('[PDF] Error processing PDF:', err);
            alert('Error al procesar el PDF. Intenta con otro archivo.');
            setLoadingPdf(false);
        }

        // Reset input
        if (fileInputRef.current) fileInputRef.current.value = '';
    }, [sessionId, slides.length, pdfFiles]);



    const nextSlide = () => {
        const n = Math.min(currentSlide + 1, slides.length - 1);
        setCurrentSlide(n);
        onSlideChange?.(n, slideMode);
        onSlideImageChange?.(slides[n]?.imageUrl || null);

        if (isHost && slidesChannelRef.current) {
            slidesChannelRef.current.send({
                type: 'broadcast',
                event: 'sl:changed',
                payload: { index: n, mode: slideMode },
            });
        }
    };

    const prevSlide = () => {
        const n = Math.max(currentSlide - 1, 0);
        setCurrentSlide(n);
        onSlideChange?.(n, slideMode);
        onSlideImageChange?.(slides[n]?.imageUrl || null);

        if (isHost && slidesChannelRef.current) {
            slidesChannelRef.current.send({
                type: 'broadcast',
                event: 'sl:changed',
                payload: { index: n, mode: slideMode },
            });
        }
    };

    // ── Chunk buffer (para reassemblar imágenes grandes) ──────────────────────
    const chunkBufferRef = useRef<Record<number, { chunks: string[]; total: number }>>({});

    // ── Refs para evitar stale closures en el canal de slides ──────────────────
    const slidesRef      = useRef<Slide[]>(slides);
    const currentSlideRef = useRef(currentSlide);
    const slideModeRef   = useRef(slideMode);
    const pdfFilesRef    = useRef(pdfFiles);
    useEffect(() => { slidesRef.current      = slides;       }, [slides]);
    useEffect(() => { currentSlideRef.current = currentSlide; }, [currentSlide]);
    useEffect(() => { slideModeRef.current   = slideMode;    }, [slideMode]);
    useEffect(() => { pdfFilesRef.current    = pdfFiles;     }, [pdfFiles]);;

    // ── live_sync único: slides + widget + material (evita dos canales con el mismo nombre) ──
    useEffect(() => {
        if (!sessionId) return;

        const channel = supabaseLiveBrowser.channel(`live_sync:${sessionId}`, {
            config: { broadcast: { self: true } },
        });
        slidesChannelRef.current = channel;
        resourceChannelRef.current = channel;

        channel
            .on('broadcast', { event: 'sl:metadata' }, (payload) => {
                if (isHost) return;
                const { count } = payload.payload;
                setSlides(new Array(count).fill(null).map((_, i) => ({ id: i + 1, title: `Página ${i + 1}` })));
                setCurrentSlide(0);
                chunkBufferRef.current = {};
            })
            .on('broadcast', { event: 'sl:part' }, (payload) => {
                if (isHost) return;
                const { index, imageUrl } = payload.payload;
                setSlides(prev => {
                    const newSlides = [...prev];
                    if (newSlides[index]) {
                        newSlides[index] = { ...newSlides[index], imageUrl };
                    } else {
                        newSlides[index] = { id: index + 1, title: `Página ${index + 1}`, imageUrl };
                    }
                    return newSlides;
                });
            })
            .on('broadcast', { event: 'sl:changed' }, (payload) => {
                if (isHost) return;
                const { index, mode } = payload.payload;
                setCurrentSlide(index);
                setSlideMode(mode);
            })
            .on('broadcast', { event: 'sl:request' }, () => {
                const _slides = slidesRef.current;
                const _currentSlide = currentSlideRef.current;
                const _slideMode = slideModeRef.current;
                const _pdfFiles = pdfFilesRef.current;
                if (isHost && _slides.length > 0) {
                    channel.send({
                        type: 'broadcast',
                        event: 'sl:metadata',
                        payload: { count: _slides.length, fileName: _pdfFiles[_pdfFiles.length - 1]?.name || '' },
                    });
                    _slides.forEach((s, idx) => {
                        setTimeout(() => {
                            if (s.imageUrl) {
                                channel.send({
                                    type: 'broadcast',
                                    event: 'sl:part',
                                    payload: { index: idx, imageUrl: s.imageUrl },
                                });
                            }
                        }, idx * 50);
                    });
                    setTimeout(() => {
                        channel.send({
                            type: 'broadcast',
                            event: 'sl:changed',
                            payload: { index: _currentSlide, mode: _slideMode },
                        });
                    }, _slides.length * 50 + 100);
                }
            })
            .on('broadcast', { event: 'cw:sync' }, (msg) => {
                const raw = msg.payload as {
                    visible?: boolean;
                    name?: string;
                    price?: number;
                    description?: string;
                    link?: string;
                } | null;
                if (!raw) return;

                if (!isHost) {
                    if (raw.visible !== undefined) setShowCourseWidget(!!raw.visible);
                    if (typeof raw.name === 'string') setCourseName(raw.name);
                    if (typeof raw.price === 'number' && Number.isFinite(raw.price)) setCoursePrice(raw.price);
                    if (typeof raw.description === 'string') setCourseDescription(raw.description);
                    if (typeof raw.link === 'string') setCourseLink(raw.link);
                }

                const normalized = {
                    visible: raw.visible !== undefined ? !!raw.visible : false,
                    name: typeof raw.name === 'string' ? raw.name : '',
                    price: typeof raw.price === 'number' && Number.isFinite(raw.price) ? raw.price : 0,
                    description: typeof raw.description === 'string' ? raw.description : '',
                    link: typeof raw.link === 'string' ? raw.link : '',
                };
                onWidgetSyncRef.current?.(normalized);
            })
            .on('broadcast', { event: 'cw:request' }, () => {
                if (isHost) {
                    resourceChannelRef.current?.send({
                        type: 'broadcast',
                        event: 'cw:sync',
                        payload: widgetStateRef.current,
                    });
                }
            })
            .on('broadcast', { event: 'res:sync' }, (msg) => {
                if (!isHost && msg.payload?.resources) {
                    setResources(msg.payload.resources);
                }
            })
            .on('broadcast', { event: 'res:request' }, () => {
                if (isHost && resourcesRef.current.length > 0) {
                    channel.send({ type: 'broadcast', event: 'res:sync', payload: { resources: resourcesRef.current } });
                }
            })
            .subscribe((status) => {
                if (status === 'SUBSCRIBED') {
                    if (isHost) {
                        const p = widgetStateRef.current;
                        onWidgetSyncRef.current?.({
                            visible: !!p.visible,
                            name: String(p.name ?? ''),
                            price: Number(p.price) || 0,
                            description: String(p.description ?? ''),
                            link: String(p.link ?? ''),
                        });
                    } else {
                        channel.send({ type: 'broadcast', event: 'sl:request', payload: {} });
                        setTimeout(() => channel.send({ type: 'broadcast', event: 'sl:request', payload: {} }), 2000);
                        setTimeout(() => channel.send({ type: 'broadcast', event: 'sl:request', payload: {} }), 5000);
                        channel.send({ type: 'broadcast', event: 'cw:request', payload: {} });
                        channel.send({ type: 'broadcast', event: 'res:request', payload: {} });
                    }
                }
            });

        return () => {
            supabaseLiveBrowser.removeChannel(channel);
            slidesChannelRef.current = null;
            resourceChannelRef.current = null;
        };
    }, [sessionId, isHost]);

    // ── Cleanup slides from Storage when host ends the live ───────────────────
    useEffect(() => {
        if (!isHost || !sessionId) return;
        return () => {
            // Fire-and-forget cleanup — host closed the component (ended live)
            fetch(`/api/live/upload-slide?sessionId=${sessionId}`, { method: 'DELETE' })
                .catch(() => {}); // Best-effort, don't block unmount
        };
    }, [isHost, sessionId]);


    // Fire onSlideImageChange when slides are loaded or current slide changes
    useEffect(() => {
        onSlideImageChange?.(slides[currentSlide]?.imageUrl || null);
    }, [currentSlide, slides]);

    const loadQuestionsFromDb = useCallback(async () => {
        /* API servidor + service role Live: el JWT de Auth no valida en PostgREST del proyecto Live separado. */
        try {
            const res = await fetchWithTimeout(`/api/live/qa?session_id=${encodeURIComponent(sessionId)}`);
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                console.error('[Q&A] load error', (data as { error?: string }).error);
                return;
            }
            const rows = Array.isArray((data as { items?: unknown }).items)
                ? (data as { items: any[] }).items
                : [];
            const mapped: Question[] = rows.map((row: any) => {
                let status: Question['status'] = 'pending';
                if (row.is_answered) status = 'answered';
                else if (row.is_pinned) status = 'pinned';
                return {
                    id: row.id,
                    user: row.user_name || 'Usuario',
                    text: row.question,
                    status,
                    reply: row.answer || undefined,
                };
            });
            setQuestions(mapped);
        } catch (e) {
            console.error('[Q&A] load error', e);
            logClientUiIssue({ eventType: 'ui_masterclass_qa_load_error' });
        }
    }, [sessionId]);

    useEffect(() => {
        if (!sessionId) return;
        void loadQuestionsFromDb();
        const ch = supabaseLiveBrowser
            .channel(`mc_qa_pg:${sessionId}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'live_qa_items', filter: `session_id=eq.${sessionId}` },
                () => { void loadQuestionsFromDb(); },
            )
            .subscribe();
        const poll = setInterval(() => { void loadQuestionsFromDb(); }, 5000);
        return () => {
            supabaseLiveBrowser.removeChannel(ch);
            clearInterval(poll);
        };
    }, [sessionId, loadQuestionsFromDb]);

    const loadPollsFromDb = useCallback(async () => {
        try {
            const headers: Record<string, string> = {};
            if (authSession?.access_token) {
                headers.Authorization = `Bearer ${authSession.access_token}`;
            }
            const res = await fetchWithTimeout(`/api/live/polls?session_id=${encodeURIComponent(sessionId)}`, { headers });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                console.error('[Polls] load', (data as { error?: string }).error);
                return;
            }
            const pData = Array.isArray((data as { polls?: unknown }).polls)
                ? (data as { polls: any[] }).polls
                : [];
            const votedIds: string[] = Array.isArray((data as { voted_poll_ids?: unknown }).voted_poll_ids)
                ? (data as { voted_poll_ids: string[] }).voted_poll_ids
                : [];
            const voted = new Set(votedIds);

            const mapped: Poll[] = [];
            for (const p of pData) {
                const optionsRaw = p.options;
                const options: { text: string; votes: number }[] = [];
                if (Array.isArray(optionsRaw)) {
                    for (const o of optionsRaw) {
                        if (typeof o === 'string') options.push({ text: o, votes: 0 });
                        else if (o && typeof o === 'object') {
                            options.push({
                                text: String((o as { text?: string }).text || ''),
                                votes: Number((o as { votes?: number }).votes) || 0,
                            });
                        }
                    }
                }
                mapped.push({
                    id: p.id,
                    question: p.question,
                    options,
                    active: p.is_active !== false,
                });
            }
            setPolls(mapped);
            setVotedPolls(voted);
        } catch (e) {
            console.error('[Polls] load', e);
            logClientUiIssue({ eventType: 'ui_masterclass_polls_load_error' });
        }
    }, [sessionId, authSession?.access_token]);

    useEffect(() => {
        if (!sessionId) return;
        void loadPollsFromDb();
        const ch = supabaseLiveBrowser
            .channel(`mc_poll_pg:${sessionId}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'live_polls', filter: `session_id=eq.${sessionId}` },
                () => { void loadPollsFromDb(); },
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'live_poll_votes' },
                () => { void loadPollsFromDb(); },
            )
            .subscribe();
        const pollIv = setInterval(() => { void loadPollsFromDb(); }, 5000);
        return () => {
            supabaseLiveBrowser.removeChannel(ch);
            clearInterval(pollIv);
        };
    }, [sessionId, loadPollsFromDb]);

    const loadMaterialsFromApi = useCallback(async () => {
        try {
            const res = await fetchWithTimeout(`/api/live/masterclass-materials?session_id=${encodeURIComponent(sessionId)}`);
            const data = await res.json();
            if (Array.isArray(data.materials)) {
                setResources(data.materials as Resource[]);
            }
        } catch {
            logClientUiIssue({ eventType: 'ui_masterclass_materials_load_error' });
        }
    }, [sessionId]);

    const persistMaterials = useCallback(async (list: Resource[]) => {
        if (!isHost || !authSession?.access_token) return;
        try {
            const res = await fetchWithTimeout('/api/live/masterclass-materials', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${authSession.access_token}`,
                },
                body: JSON.stringify({ session_id: sessionId, materials: list }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) console.error('[Material] save', (data as { error?: string }).error);
        } catch (e) {
            console.error('[Material] save', e);
            logClientUiIssue({ eventType: 'ui_masterclass_materials_save_error' });
        }
    }, [isHost, authSession?.access_token, sessionId]);

    const pushResourcesToViewers = useCallback((list: Resource[]) => {
        resourceChannelRef.current?.send({ type: 'broadcast', event: 'res:sync', payload: { resources: list } });
    }, []);

    useEffect(() => {
        if (!sessionId) return;
        void loadMaterialsFromApi();
        if (isHost) return;
        const id = setInterval(() => { void loadMaterialsFromApi(); }, 6000);
        return () => clearInterval(id);
    }, [sessionId, isHost, loadMaterialsFromApi]);

    const addQuestion = async () => {
        const text = newQ.trim();
        if (!text) return;
        if (!authSession?.user?.id || !authSession?.access_token) {
            setShowLoginForm(true);
            return;
        }
        try {
            const res = await fetchWithTimeout('/api/live/qa', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${authSession.access_token}`,
                },
                body: JSON.stringify({
                    session_id: sessionId,
                    question: text,
                    user_name: authUserName || 'Participante',
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert((data as { error?: string }).error || 'No se pudo enviar la pregunta');
                return;
            }
            setNewQ('');
            await loadQuestionsFromDb();
        } catch {
            logClientUiIssue({ eventType: 'ui_masterclass_qa_add_error' });
            alert('Error de red al enviar la pregunta');
        }
    };

    const pinQuestion = async (q: Question) => {
        if (!authSession?.access_token) {
            setShowLoginForm(true);
            return;
        }
        try {
            const res = await fetchWithTimeout('/api/live/qa', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${authSession.access_token}`,
                },
                body: JSON.stringify({
                    session_id: sessionId,
                    question_id: q.id,
                    action: 'pin',
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert((data as { error?: string }).error || 'No se pudo fijar');
                return;
            }
            setPinnedQ(q);
            await loadQuestionsFromDb();
        } catch {
            logClientUiIssue({ eventType: 'ui_masterclass_qa_pin_error' });
            alert('Error de red');
        }
    };

    const answerQuestion = async (id: string, replyText?: string) => {
        if (!authSession?.access_token) {
            setShowLoginForm(true);
            return;
        }
        try {
            const res = await fetchWithTimeout('/api/live/qa', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${authSession.access_token}`,
                },
                body: JSON.stringify({
                    session_id: sessionId,
                    question_id: id,
                    action: 'answer',
                    answer: replyText ?? null,
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert((data as { error?: string }).error || 'No se pudo actualizar');
                return;
            }
            if (pinnedQ?.id === id) setPinnedQ(null);
            setReplyTexts(prev => {
                const n = { ...prev };
                delete n[id];
                return n;
            });
            await loadQuestionsFromDb();
        } catch {
            logClientUiIssue({ eventType: 'ui_masterclass_qa_answer_error' });
            alert('Error de red');
        }
    };

    const createPoll = async () => {
        if (!isHost) return;
        if (!authSession?.access_token) {
            setShowLoginForm(true);
            return;
        }
        const opts = newPoll.options.filter(o => o.trim());
        if (!newPoll.question || opts.length < 2) return;
        try {
            const res = await fetchWithTimeout('/api/live/polls', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${authSession.access_token}`,
                },
                body: JSON.stringify({
                    session_id: sessionId,
                    question: newPoll.question,
                    options: opts,
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert((data as { error?: string }).error || 'No se pudo crear la encuesta');
                return;
            }
            setNewPoll({ question: '', options: ['', ''] });
            setShowCreatePoll(false);
            await loadPollsFromDb();
        } catch {
            logClientUiIssue({ eventType: 'ui_masterclass_poll_create_error' });
            alert('Error de red');
        }
    };

    const closePoll = async (pollId: string) => {
        if (!authSession?.access_token) return;
        try {
            const res = await fetchWithTimeout('/api/live/polls', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${authSession.access_token}`,
                },
                body: JSON.stringify({
                    session_id: sessionId,
                    poll_id: pollId,
                    action: 'close',
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert((data as { error?: string }).error || 'No se pudo cerrar');
                return;
            }
            await loadPollsFromDb();
        } catch {
            logClientUiIssue({ eventType: 'ui_masterclass_poll_close_error' });
            alert('Error de red');
        }
    };

    const votePoll = async (pollId: string, optionIndex: number) => {
        if (votedPolls.has(pollId)) return;
        if (!authSession?.access_token) {
            setShowLoginForm(true);
            return;
        }
        const poll = polls.find(p => p.id === pollId);
        if (!poll || !poll.active) return;
        try {
            const res = await fetchWithTimeout('/api/live/polls', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${authSession.access_token}`,
                },
                body: JSON.stringify({
                    session_id: sessionId,
                    poll_id: pollId,
                    action: 'vote',
                    option_index: optionIndex,
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert((data as { error?: string }).error || 'No se pudo votar');
                return;
            }
            setVotedPolls(prev => new Set(prev).add(pollId));
            await loadPollsFromDb();
        } catch {
            logClientUiIssue({ eventType: 'ui_masterclass_poll_vote_error' });
            alert('Error de red');
        }
    };

    const [youtubeUrl, setYoutubeUrl] = useState('');
    const [activeYoutubeId, setActiveYoutubeId] = useState<string | null>(null);
    /** Simulcast RTMP suele configurarse en escritorio; en móvil/WebView (pointer coarse) ocultamos la pestaña para alinear con app iOS/Android. */
    const [hideSimulcastTab, setHideSimulcastTab] = useState(false);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const mq = window.matchMedia('(pointer: coarse)');
        const sync = () => setHideSimulcastTab(mq.matches);
        sync();
        mq.addEventListener('change', sync);
        return () => mq.removeEventListener('change', sync);
    }, []);

    useEffect(() => {
        setActiveYoutubeId((prev) => (youtubeVideoId === prev ? prev : youtubeVideoId ?? null));
    }, [youtubeVideoId]);

    const tabs = [
        { id: 'chat' as const, l: '💬 Chat' },
        { id: 'slides' as const, l: '📑 Slides' },
        { id: 'lector' as const, l: '📖 Lector' },
        { id: 'participants' as const, l: '👥 Personas' },
        ...(isHost ? [{ id: 'youtube' as const, l: '▶️ YouTube' }] : []),
        { id: 'qa' as const, l: '❓ Q&A' },
        { id: 'encuestas' as const, l: '📊 Encuestas' },
        { id: 'recursos' as const, l: '📁 Material' },
        ...(isHost
            ? [
                  { id: 'camaras' as const, l: '📱 Cámaras' },
                  { id: 'config' as const, l: '🎛️ Filtros' },
                  { id: 'acceso' as const, l: '🔐 Acceso' },
                  ...(hideSimulcastTab ? [] : [{ id: 'simulcast' as const, l: '📡 Simulcast' }]),
              ]
            : []),
    ];

    return (
        <div className="flex flex-col h-full">
            {mode === 'subastas' && (
                <div className="mx-3 mt-3 mb-2 rounded-2xl border border-orange-500/35 bg-gradient-to-r from-orange-600/20 to-amber-500/15 px-3 py-2.5">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <span className="text-lg" aria-hidden>🔨</span>
                            <div>
                                <p className="text-[11px] font-black uppercase tracking-widest text-orange-300">Subastas Live</p>
                                <p className="text-[10px] text-orange-200/80">Barra especial para pujas y venta en vivo</p>
                            </div>
                        </div>
                        <span className="h-2.5 w-2.5 rounded-full bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.8)]" />
                    </div>
                </div>
            )}
            {/* Misma barra de pestañas que escritorio: scroll horizontal en móvil (app iOS/Android = WebView). */}
            <div className="flex-shrink-0 border-b border-white/10 bg-[#141516] md:bg-transparent">
                <div
                    className="scrollbar-none flex overflow-x-auto overscroll-x-contain border-white/10 touch-pan-x px-1 py-1.5 md:border-b-0 md:px-0"
                    role="tablist"
                    aria-label="Secciones del panel de clase"
                >
                    {tabs.map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            role="tab"
                            aria-selected={tab === t.id || (t.id === 'camaras' && tab === 'cameras')}
                            onClick={() => setTab(t.id)}
                            className={`min-h-[44px] flex-shrink-0 whitespace-nowrap rounded-t-lg px-3 py-2 text-[10px] font-bold transition-all sm:px-2.5 ${
                                tab === t.id || (t.id === 'camaras' && tab === 'cameras')
                                    ? 'border-b-2 border-purple-400 bg-purple-950/40 text-purple-300'
                                    : 'border-b-2 border-transparent text-gray-500 hover:bg-white/5 hover:text-gray-300'
                            }`}
                        >
                            {t.l}
                        </button>
                    ))}
                </div>
            </div>

            {/* Content — chat: scroll solo en mensajes, pie fijo; otras pestañas: scroll clásico */}
            <div
                className={
                    tab === 'chat'
                        ? 'flex min-h-0 flex-1 flex-col overflow-hidden p-3 pt-2'
                        : 'live-scroll flex-1 space-y-3 overflow-y-auto p-3'
                }
            >
                {tab === 'chat' ? (
                    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
                        {showLoginForm && (
                            <LoginPromptModal
                                sessionId={sessionId}
                                onClose={() => setShowLoginForm(false)}
                                onSuccess={() => { setShowLoginForm(false); loadMessages(); }}
                                message="Para chatear necesitas iniciar sesión o crear una cuenta"
                            />
                        )}
                        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-0 py-1">
                            {messages.length === 0 && <p className="text-gray-600 text-xs text-center py-6">No hay mensajes aún</p>}
                            {messages.map((msg) => {
                                const avatarUrl = liveChatAvatarSrc(msg.profiles);
                                const displayName = liveChatDisplayName(msg.profiles);
                                const uid = msg.user_id as string | undefined;
                                const myId = authSession?.user?.id as string | undefined;
                                const showMod =
                                    isHost &&
                                    uid &&
                                    myId &&
                                    uid !== myId &&
                                    (!hostUserId || uid !== hostUserId);
                                const showMsgMod = isHost && !String(msg.id).startsWith('temp-');
                                return (
                                    <div
                                        key={msg.id}
                                        className={`group flex items-start gap-2 ${(msg as { is_hidden?: boolean }).is_hidden ? 'rounded-lg border border-amber-500/25 bg-amber-500/5 px-1 py-0.5' : ''}`}
                                    >
                                        {avatarUrl ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img
                                                src={avatarUrl}
                                                alt=""
                                                className="mt-0.5 h-7 w-7 flex-shrink-0 rounded-full object-cover ring-1 ring-white/10"
                                            />
                                        ) : (
                                            <div className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-purple-500 to-pink-500 text-[10px] font-bold text-white">
                                                {displayName.charAt(0)?.toUpperCase() || '?'}
                                            </div>
                                        )}
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                                <span className="text-[10px] font-bold text-purple-400">{displayName}</span>
                                                {msg.profiles?.is_business && (
                                                    <span className="rounded border border-blue-500/25 bg-blue-500/15 px-1 text-[8px] font-bold text-blue-300">
                                                        Negocio
                                                    </span>
                                                )}
                                                {(msg as { is_hidden?: boolean }).is_hidden && (
                                                    <span className="rounded border border-amber-500/30 bg-amber-500/15 px-1 text-[8px] font-bold text-amber-200">
                                                        Oculto
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-xs text-white">{msg.message || (msg as { content?: string }).content || ''}</p>
                                        </div>
                                        {(showMsgMod || showMod) && (
                                            <div className="flex shrink-0 flex-col items-end gap-1 self-start pt-0.5">
                                                {showMsgMod && (
                                                    <div className="flex items-center gap-0.5">
                                                        {!(msg as { is_hidden?: boolean }).is_hidden ? (
                                                            <button
                                                                type="button"
                                                                onClick={() => void moderateChatMessageRow(String(msg.id), 'hide')}
                                                                className="rounded p-1 text-gray-500 transition-colors hover:bg-amber-500/15 hover:text-amber-300"
                                                                title="Ocultar a espectadores"
                                                            >
                                                                <EyeOff className="h-3.5 w-3.5" />
                                                            </button>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={() => void moderateChatMessageRow(String(msg.id), 'show')}
                                                                className="rounded p-1 text-gray-500 transition-colors hover:bg-emerald-500/15 hover:text-emerald-300"
                                                                title="Volver a mostrar"
                                                            >
                                                                <Eye className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => void moderateChatMessageRow(String(msg.id), 'delete')}
                                                            className="rounded p-1 text-gray-500 transition-colors hover:bg-red-500/15 hover:text-red-400"
                                                            title="Eliminar mensaje"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                )}
                                                {showMod && (
                                                    <div className="flex items-center gap-0.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => void moderateChatUser(uid, 'mute')}
                                                            className="rounded p-1 text-gray-500 transition-colors hover:bg-yellow-500/15 hover:text-yellow-400"
                                                            title="Silenciar en el chat"
                                                        >
                                                            <VolumeX className="h-3.5 w-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => void moderateChatUser(uid, 'kick')}
                                                            className="rounded p-1 text-gray-500 transition-colors hover:bg-orange-500/15 hover:text-orange-400"
                                                            title="Expulsar (30 min)"
                                                        >
                                                            <UserX className="h-3.5 w-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => void moderateChatUser(uid, 'ban')}
                                                            className="rounded p-1 text-gray-500 transition-colors hover:bg-red-500/15 hover:text-red-400"
                                                            title="Bloquear del chat"
                                                        >
                                                            <Ban className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                            <div ref={chatEndRef} />
                        </div>
                        <div className="flex-shrink-0 border-t border-white/10 bg-[#16171a]">
                            {/* Logged-in user indicator — fila compacta */}
                            {authUserName ? (
                                <div className="flex items-center gap-1.5 px-2.5 pt-1.5 pb-0.5">
                                    {authAvatarUrl ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={authAvatarUrl}
                                            alt=""
                                            className="h-4 w-4 flex-shrink-0 rounded-full object-cover ring-1 ring-white/15"
                                        />
                                    ) : (
                                        <div className="flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-green-400 to-emerald-500 text-[7px] font-bold text-white">
                                            {authUserName[0]?.toUpperCase()}
                                        </div>
                                    )}
                                    <span className="min-w-0 flex-1 truncate text-[10px] font-medium text-green-400">{authUserName}</span>
                                    <button
                                        type="button"
                                        onClick={async () => {
                                            await supabase.auth.signOut();
                                            setAuthSession(null);
                                            setAuthUserName(null);
                                        }}
                                        className="shrink-0 text-[9px] text-gray-500 transition-colors hover:text-red-400"
                                    >
                                        Cerrar sesión
                                    </button>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setShowLoginForm(true)}
                                    className="flex w-full items-center gap-1.5 px-2.5 py-1.5 text-left text-[10px] text-gray-500 transition-colors hover:text-purple-400"
                                >
                                    🔑 Iniciar sesión para chatear
                                </button>
                            )}
                            {/* Emojis rápidos: host y espectadores con sesión */}
                            {authUserName && (
                                <div className="flex items-center gap-0.5 overflow-x-auto px-2.5 pb-0.5 pt-1 scrollbar-none">
                                    {QUICK_EMOJIS.map((e) => (
                                        <button
                                            key={e}
                                            type="button"
                                            onClick={() => setNewMsg((prev) => prev + e)}
                                            className="flex-shrink-0 rounded-md p-0.5 text-[15px] leading-none transition-transform hover:bg-white/10 active:scale-110"
                                        >
                                            {e}
                                        </button>
                                    ))}
                                </div>
                            )}
                            <div className="flex gap-1.5 px-2.5 pb-2 pt-1">
                                <input
                                    value={newMsg}
                                    onChange={(e) => setNewMsg(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && sendChatMessage()}
                                    placeholder="Enviar mensaje..."
                                    maxLength={500}
                                    className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-white placeholder-gray-500 focus:border-purple-500 focus:outline-none"
                                />
                                <button
                                    type="button"
                                    onClick={sendChatMessage}
                                    disabled={!newMsg.trim() || sending}
                                    className="shrink-0 rounded-lg p-1.5 text-purple-400 transition-colors hover:bg-white/5 disabled:opacity-40"
                                >
                                    <Send className="h-4 w-4" />
                                </button>
                            </div>
                        </div>
                    </div>
                ) : (tab === 'camaras' || tab === 'cameras') ? (
                    <div className="space-y-4">
                        {/* QR Camera — add a phone as secondary camera */}
                        <QRCameraManager sessionId={sessionId} compact />
                        <div className="border-t border-white/10" />
                        {/* Local device picker + live camera switcher */}
                        <DeviceSelector sessionId={sessionId} activeCameraId={activeCameraId} onActiveCameraChange={onActiveCameraChange} />
                    </div>
                ) : tab === 'lector' ? (
                    <div className="space-y-4">
                        <div className="bg-purple-900/20 rounded-xl p-4 border border-purple-800/30 text-center space-y-3">
                            <div className="w-10 h-10 mx-auto rounded-xl bg-purple-500/10 flex items-center justify-center">
                                <span className="text-2xl">📖</span>
                            </div>
                            <div>
                                <p className="text-white font-bold text-sm">Lector de PDF</p>
                                <p className="text-gray-500 text-xs mt-1">
                                    {isHost ? 'Abre el lector en pantalla principal para compartir un PDF con tus viewers' : 'El host puede abrir el Lector de PDF en pantalla completa'}
                                </p>
                            </div>
                            {isHost && (
                                <button
                                    onClick={onTogglePDFReader}
                                    className={`w-full py-2 rounded-xl text-xs font-bold transition-all ${
                                        isPDFReaderOn
                                            ? 'bg-purple-600 text-white'
                                            : 'bg-white/5 border border-dashed border-purple-500/40 text-purple-400 hover:bg-purple-500/10'
                                    }`}
                                >
                                    {isPDFReaderOn ? '✓ Lector activo en pantalla' : '📖 Abrir Lector en pantalla'}
                                </button>
                            )}
                        </div>
                        {!isHost && (
                            <p className="text-[10px] text-gray-600 text-center">
                                El PDF aparecerá en pantalla cuando el host lo active
                            </p>
                        )}
                    </div>
                ) : tab === 'slides' ? (
                    <>
                        <h4 className="text-xs font-bold text-gray-400 uppercase flex items-center gap-1">
                            <Presentation className="w-3 h-3" /> Navegador de Diapositivas
                        </h4>
                        {slides.length === 0 ? (
                            <div className="bg-purple-900/20 rounded-xl p-4 border border-purple-800/30 text-center">
                                <p className="text-gray-500 text-sm mb-2">No hay diapositivas</p>
                                <p className="text-gray-600 text-xs">Carga un PDF para empezar</p>
                            </div>
                        ) : (
                            <>
                                <div className="bg-purple-900/20 rounded-xl p-3 border border-purple-800/30 text-center">
                                    <p className="text-purple-300 text-2xl font-bold">{currentSlide + 1} / {slides.length}</p>
                                    <p className="text-purple-400 text-xs mt-1">{slides[currentSlide]?.title || ''}</p>
                                    {isHost && (
                                        <div className="flex items-center justify-center gap-2 mt-2">
                                            <button onClick={prevSlide} disabled={currentSlide === 0}
                                                className="bg-purple-600 disabled:bg-gray-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold">
                                                &larr; Anterior
                                            </button>
                                            <button onClick={nextSlide} disabled={currentSlide === slides.length - 1}
                                                className="bg-purple-600 disabled:bg-gray-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold">
                                                Siguiente &rarr;
                                            </button>
                                        </div>
                                    )}
                                </div>
                                {isHost && (
                                    <button onClick={() => {
                                        const newMode = !slideMode;
                                        setSlideMode(newMode);
                                        onSlideChange?.(currentSlide, newMode);
                                        if (isHost && slidesChannelRef.current) {
                                            slidesChannelRef.current.send({
                                                type: 'broadcast',
                                                event: 'sl:changed',
                                                payload: { index: currentSlide, mode: newMode }
                                            });
                                        }
                                    }}
                                        className={`w-full py-2 rounded-xl text-xs font-bold ${slideMode ? 'bg-purple-600 text-white' : 'bg-gray-800 text-purple-400 border border-gray-700'}`}>
                                        {slideMode ? '\u2713 Slides en pantalla' : 'Mostrar slides en pantalla'}
                                    </button>
                                )}
                                <div className="space-y-1">
                                    {slides.map((s, i) => (
                                        <button key={s.id} 
                                            disabled={!isHost}
                                            onClick={() => {
                                                if (!isHost) return;
                                                setCurrentSlide(i);
                                                onSlideChange?.(i, slideMode);
                                                onSlideImageChange?.(s.imageUrl || null);
                                                if (isHost && slidesChannelRef.current) {
                                                    slidesChannelRef.current.send({
                                                        type: 'broadcast',
                                                        event: 'sl:changed',
                                                        payload: { index: i, mode: slideMode }
                                                    });
                                                }
                                            }}
                                            className={`w-full text-left px-2 py-1.5 rounded-lg flex items-center gap-2 ${currentSlide === i ? 'bg-purple-600/20 border border-purple-500 text-white' : 'bg-white/5 text-gray-400 border border-transparent'} ${!isHost ? 'cursor-default' : ''}`}>
                                            <span className="text-[10px] font-bold w-5 flex-shrink-0">{i + 1}</span>
                                            {s.imageUrl ? (
                                                <img src={s.imageUrl} alt={s.title} className="w-16 h-10 object-cover rounded border border-white/10 flex-shrink-0" />
                                            ) : null}
                                            <span className="text-xs truncate">{s.title}</span>
                                        </button>
                                    ))}
                                </div>
                            </>
                        )}
                        {isHost && (
                            <>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".pdf,.ppt,.pptx"
                                    onChange={handleFileUpload}
                                    className="hidden"
                                />
                                <button
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={loadingPdf}
                                    className="w-full bg-white/5 hover:bg-white/10 text-gray-400 font-bold py-2 rounded-xl text-xs border border-dashed border-white/10 flex items-center justify-center gap-1 disabled:opacity-50"
                                >
                                    {loadingPdf ? (
                                        <><span className="w-3 h-3 border-2 border-purple-400 border-t-transparent rounded-full animate-spin" /> Procesando PDF...</>
                                    ) : (
                                        <><Plus className="w-3.5 h-3.5" /> Cargar PDF/PPT</>
                                    )}
                                </button>
                                {pdfFiles.length > 0 && (
                                    <div className="space-y-1 mt-1">
                                        <p className="text-[9px] text-gray-600 uppercase font-bold">Archivos cargados ({pdfFiles.length}/{MAX_PDF_FILES})</p>
                                        {pdfFiles.map((pf, fi) => (
                                            <div key={fi} className="flex items-center gap-1 group">
                                                <button
                                                    onClick={() => {
                                                        const i = pf.startIndex;
                                                        setCurrentSlide(i);
                                                        onSlideChange?.(i, slideMode);
                                                        onSlideImageChange?.(slides[i]?.imageUrl || null);
                                                        if (isHost && slidesChannelRef.current) {
                                                            slidesChannelRef.current.send({
                                                                type: 'broadcast',
                                                                event: 'sl:changed',
                                                                payload: { index: i, mode: slideMode },
                                                            });
                                                        }
                                                    }}
                                                    className="text-[10px] text-gray-400 hover:text-purple-400 truncate flex-1 text-left"
                                                >{'\uD83D\uDCC4'} {pf.name} ({pf.pageCount} pag.)</button>
                                                <button
                                                    onClick={() => {
                                                        setSlides(prev => {
                                                            const before = prev.slice(0, pf.startIndex);
                                                            const after = prev.slice(pf.startIndex + pf.pageCount);
                                                            return [...before, ...after];
                                                        });
                                                        setPdfFiles(prev => {
                                                            const updated = prev.filter((_, i) => i !== fi);
                                                            let idx = 0;
                                                            return updated.map(f => {
                                                                const item = { ...f, startIndex: idx };
                                                                idx += f.pageCount;
                                                                return item;
                                                            });
                                                        });
                                                        if (currentSlide >= pf.startIndex) {
                                                            setCurrentSlide(Math.max(0, pf.startIndex - 1));
                                                        }
                                                    }}
                                                    className="text-gray-600 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity p-0.5"
                                                    title="Eliminar PDF"
                                                >{'\u2715'}</button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </>
                        )}
                    </>
                ) : tab === 'qa' ? (
                    <>
                        <div className="flex gap-2">
                            <input value={newQ} onChange={e => setNewQ(e.target.value)}
                                onKeyDown={e => e.key === 'Enter' && addQuestion()}
                                placeholder="Escribe tu pregunta..."
                                className="flex-1 bg-white/5 text-white text-xs rounded-lg px-3 py-2 border border-white/10" />
                            <button onClick={addQuestion} className="bg-purple-600 text-white p-2 rounded-lg">
                                <Send className="w-3.5 h-3.5" />
                            </button>
                        </div>
                        {isHost && <p className="text-[10px] text-gray-500">📌 Fija preguntas para mostrarlas en pantalla</p>}
                        {questions.length > 0 ? questions.map(q => (
                            <div key={q.id} className={`bg-white/5 rounded-xl p-3 border ${q.status === 'answered' ? 'border-green-700' : q.status === 'pinned' ? 'border-yellow-500' : 'border-white/10'}`}>
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="text-[10px] font-bold text-purple-400">{q.user}</span>
                                    {q.status === 'answered' && <span className="text-[10px] text-green-400 flex items-center gap-0.5"><CheckCircle className="w-2.5 h-2.5" /> Respondida</span>}
                                    {q.status === 'pinned' && <span className="text-[10px] text-yellow-400 flex items-center gap-0.5"><Pin className="w-2.5 h-2.5" /> Fijada</span>}
                                </div>
                                <p className="text-xs text-white mb-1.5">{q.text}</p>
                                {/* Show reply if answered with text */}
                                {q.reply && (
                                    <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-2 mb-1.5">
                                        <span className="text-[10px] text-green-400 font-bold">💬 Respuesta del Host:</span>
                                        <p className="text-xs text-white mt-0.5">{q.reply}</p>
                                    </div>
                                )}
                                {isHost && (q.status === 'pending' || q.status === 'pinned') && (
                                    <div className="space-y-1">
                                        <div className="flex gap-1">
                                            <input
                                                value={replyTexts[q.id] || ''}
                                                onChange={e => setReplyTexts(prev => ({ ...prev, [q.id]: e.target.value }))}
                                                onKeyDown={e => e.key === 'Enter' && replyTexts[q.id]?.trim() && answerQuestion(q.id, replyTexts[q.id].trim())}
                                                placeholder="Escribe tu respuesta..."
                                                className="flex-1 bg-white/5 text-white text-[10px] rounded-lg px-2 py-1 border border-white/10"
                                            />
                                            <button
                                                onClick={() => replyTexts[q.id]?.trim() && answerQuestion(q.id, replyTexts[q.id].trim())}
                                                className="text-[10px] bg-green-600/20 text-green-400 px-2 py-0.5 rounded font-bold"
                                            >Enviar</button>
                                        </div>
                                        <div className="flex gap-1">
                                            {q.status === 'pending' && <button onClick={() => pinQuestion(q)} className="text-[10px] bg-yellow-600/20 text-yellow-400 px-2 py-0.5 rounded font-bold">📌 Fijar</button>}
                                            <button onClick={() => answerQuestion(q.id)} className="text-[10px] bg-green-600/20 text-green-400 px-2 py-0.5 rounded font-bold">✓ Sin respuesta</button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )) : <p className="text-xs text-gray-600 text-center py-8">No hay preguntas aún</p>}
                    </>
                ) : tab === 'encuestas' ? (
                    <>
                        {isHost && (
                            <button onClick={() => setShowCreatePoll(true)}
                                className="w-full bg-purple-600 hover:bg-purple-700 text-white font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1">
                                <Plus className="w-4 h-4" /> Crear encuesta en vivo
                            </button>
                        )}
                        {showCreatePoll && (
                            <div className="bg-white/5 rounded-xl p-3 border border-white/10 space-y-2">
                                <input value={newPoll.question} onChange={e => setNewPoll({ ...newPoll, question: e.target.value })}
                                    placeholder="Pregunta" className="w-full bg-white/5 text-white text-xs rounded-lg px-2 py-1.5 border border-white/10" />
                                {newPoll.options.map((o, i) => (
                                    <input key={i} value={o}
                                        onChange={e => { const opts = [...newPoll.options]; opts[i] = e.target.value; setNewPoll({ ...newPoll, options: opts }); }}
                                        placeholder={`Opción ${i + 1}`}
                                        className="w-full bg-white/5 text-white text-xs rounded-lg px-2 py-1.5 border border-white/10" />
                                ))}
                                <button onClick={() => setNewPoll({ ...newPoll, options: [...newPoll.options, ''] })} className="text-[10px] text-purple-400">+ Agregar opción</button>
                                <div className="flex gap-1">
                                    <button onClick={createPoll} className="flex-1 bg-purple-600 text-white font-bold py-1.5 rounded-lg text-xs">🚀 Lanzar</button>
                                    <button onClick={() => setShowCreatePoll(false)} className="bg-white/5 text-gray-400 px-3 py-1.5 rounded-lg text-xs">✕</button>
                                </div>
                            </div>
                        )}
                        {polls.map(p => (
                            <div key={p.id} className={`bg-white/5 rounded-xl p-3 border ${p.active ? 'border-purple-500' : 'border-white/10'}`}>
                                <div className="flex items-center justify-between mb-2">
                                    <h5 className="text-xs font-bold text-white">{p.question}</h5>
                                    {p.active && isHost && <button onClick={() => closePoll(p.id)} className="text-[10px] text-red-400">Cerrar</button>}
                                </div>
                                {p.options.map((o, i) => (
                                    <div key={i} className="mb-1">
                                        <div className="flex justify-between text-[10px] text-gray-400">
                                            <span>{o.text}</span>
                                            <span>{o.votes}</span>
                                        </div>
                                        <div className="w-full h-1.5 bg-white/5 rounded-full">
                                            <div className="h-full bg-purple-500 rounded-full transition-all" style={{ width: `${Math.max(5, (p.options.reduce((s, x) => s + x.votes, 0) > 0 ? (o.votes / p.options.reduce((s, x) => s + x.votes, 0)) * 100 : 5))}%` }} />
                                        </div>
                                        {/* Viewer: vote button if poll is active and not yet voted */}
                                        {!isHost && p.active && !votedPolls.has(p.id) && (
                                            <button
                                                onClick={() => votePoll(p.id, i)}
                                                className="mt-0.5 w-full text-[10px] bg-purple-600/20 hover:bg-purple-600/40 text-purple-300 py-1 rounded font-bold transition-colors"
                                            >
                                                Votar
                                            </button>
                                        )}
                                    </div>
                                ))}
                                {!isHost && votedPolls.has(p.id) && (
                                    <p className="text-[10px] text-green-400 mt-1">✓ Ya votaste</p>
                                )}
                            </div>
                        ))}
                        {polls.length === 0 && !showCreatePoll && <p className="text-xs text-gray-600 text-center py-8">No hay encuestas aún</p>}
                    </>
                ) : tab === 'acceso' ? (
                    <HostAccessPanel sessionId={sessionId} isHost={isHost} />
                ) : tab === 'simulcast' ? (
                    <SimulcastPanel sessionId={sessionId} isHost={isHost} />
                ) : tab === 'config' ? (
                    <div className="space-y-4">
                        <DeviceSelector sessionId={sessionId} />
                        <div className="h-px bg-white/5" />
                        <h4 className="text-[10px] font-black text-purple-400 uppercase tracking-widest">🖼️ Fondo de Cámaras</h4>
                        <WallpaperUploader sessionId={sessionId} onWallpaperChange={onWallpaperChange} />
                        <div className="h-px bg-white/5" />
                        {isHost && onMixerVoiceVolume && onMixerVoiceMuteToggle && onMixerYoutubeVolume && onMixerYoutubeMuteToggle && (
                            <>
                                <VoiceYoutubeMixer
                                    voiceVolume={mixerVoiceVolume}
                                    voiceMuted={mixerVoiceMuted}
                                    onVoiceVolume={onMixerVoiceVolume}
                                    onVoiceMuteToggle={onMixerVoiceMuteToggle}
                                    onVoiceSolo={() => {
                                        if (mixerVoiceMuted) onMixerVoiceMuteToggle();
                                        if (!mixerYoutubeMuted) onMixerYoutubeMuteToggle();
                                    }}
                                    youtubeActive={!!youtubeVideoId}
                                    youtubeVolume={mixerYoutubeVolume}
                                    youtubeMuted={mixerYoutubeMuted}
                                    onYoutubeVolume={onMixerYoutubeVolume}
                                    onYoutubeMuteToggle={onMixerYoutubeMuteToggle}
                                    onYoutubeSolo={() => {
                                        if (mixerYoutubeMuted) onMixerYoutubeMuteToggle();
                                        if (!mixerVoiceMuted) onMixerVoiceMuteToggle();
                                    }}
                                    compact
                                />
                                <div className="h-px bg-white/5" />
                            </>
                        )}
                        <AudioEqualizer
                            stream={localAudioStream ?? null}
                            onProcessedStream={(s) => onProcessedAudioStream?.(s)}
                            voiceVolume={isHost ? mixerVoiceVolume : undefined}
                            voiceMuted={isHost ? mixerVoiceMuted : undefined}
                            onVoiceVolumeChange={isHost ? onMixerVoiceVolume : undefined}
                            hideVoiceOutputSlider={isHost && !!onMixerVoiceVolume}
                        />
                        <div className="h-px bg-white/5" />
                        <VideoFilters onFilterChange={(filter) => onVideoFilterChange?.(filter)} />
                    </div>
                ) : tab === 'recursos' ? (
                    <>
                        <h4 className="text-xs font-bold text-gray-400 uppercase">Material descargable</h4>
                        <p className="text-[10px] text-gray-500">Los alumnos pueden descargar y ver desde su pantalla</p>
                        <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2 flex items-start gap-2">
                            <span className="text-sm mt-0.5">⏳</span>
                            <p className="text-[10px] text-amber-400/80 leading-relaxed">
                                El material solo está disponible <strong>durante la transmisión en vivo</strong>. Una vez que termine el live, los archivos ya no serán accesibles.
                            </p>
                        </div>

                        {resources.map(r => (
                            <div key={r.id} className="bg-white/5 rounded-xl p-3 border border-white/10">
                                <div className="flex items-center gap-3">
                                    <span className="text-xl">
                                        {r.kind === 'pdf' ? '📄' : r.kind === 'image' ? '🖼️' : r.kind === 'link' ? '🔗' : r.kind === 'youtube' ? '▶️' : '📝'}
                                    </span>
                                    <div className="flex-1 min-w-0">
                                        <h5 className="text-xs font-semibold text-white truncate">{r.name}</h5>
                                        <p className="text-[10px] text-gray-500">{r.kind.toUpperCase()}{r.size ? ` · ${r.size}` : ''}</p>
                                    </div>
                                    {r.url && (
                                        <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-purple-400 hover:text-purple-300 flex-shrink-0">
                                            <Download className="w-4 h-4" />
                                        </a>
                                    )}
                                    {isHost && (
                                        <button onClick={() => {
                                            const updated = resources.filter(x => x.id !== r.id);
                                            setResources(updated);
                                            void persistMaterials(updated);
                                            pushResourcesToViewers(updated);
                                        }} className="text-gray-600 hover:text-red-400 text-xs">✕</button>
                                    )}
                                </div>
                                {r.description && <p className="text-[10px] text-gray-400 mt-1.5 pl-9">{r.description}</p>}
                                {r.kind === 'youtube' && r.url && (
                                    <div className="mt-2 rounded-lg overflow-hidden aspect-video">
                                        <iframe
                                            src={`https://www.youtube.com/embed/${extractYouTubeId(r.url)}`}
                                            className="w-full h-full"
                                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                            allowFullScreen
                                        />
                                    </div>
                                )}
                                {r.kind === 'image' && r.url && (
                                    <img src={r.url} alt={r.name} className="mt-2 rounded-lg max-h-40 object-contain" />
                                )}
                            </div>
                        ))}

                        {resources.length === 0 && !showAddResource && (
                            <p className="text-xs text-gray-600 text-center py-6">No hay material aún</p>
                        )}

                        {/* Host: add resource form */}
                        {isHost && !showAddResource && (
                            <button onClick={() => { setResourceFormError(null); setShowAddResource(true); }}
                                className="w-full bg-white/5 hover:bg-white/10 text-gray-400 font-bold py-2.5 rounded-xl text-xs border border-dashed border-white/10 flex items-center justify-center gap-1">
                                <Plus className="w-3.5 h-3.5" /> Agregar material
                            </button>
                        )}

                        {isHost && showAddResource && (
                            <div className="bg-white/5 rounded-xl p-3 border border-white/10 space-y-2">
                                <div className="flex gap-1 flex-wrap">
                                    {([['link', '🔗 Link'], ['pdf', '📄 PDF'], ['image', '🖼️ Imagen'], ['youtube', '▶️ YouTube'], ['text', '📝 Texto']] as const).map(([k, label]) => (
                                        <button key={k} onClick={() => { setNewResourceKind(k); setResourceFormError(null); }}
                                            className={`text-[10px] px-2 py-1 rounded-lg font-bold transition-all ${newResourceKind === k ? 'bg-purple-600 text-white' : 'bg-white/5 text-gray-400 hover:bg-white/10'}`}>
                                            {label}
                                        </button>
                                    ))}
                                </div>

                                <input value={newResourceName} onChange={e => { setNewResourceName(e.target.value); setResourceFormError(null); }}
                                    placeholder="Nombre del material" className="w-full bg-white/5 text-white text-xs rounded-lg px-2 py-1.5 border border-white/10" />

                                {(newResourceKind === 'link' || newResourceKind === 'youtube') && (
                                    <input
                                        ref={resourceUrlInputRef}
                                        value={newResourceUrl}
                                        onChange={e => { setNewResourceUrl(e.target.value); setResourceFormError(null); }}
                                        placeholder={newResourceKind === 'youtube' ? 'URL de Video Externo' : 'URL del enlace (Nube, Drive, etc.)'}
                                        className={`w-full bg-white/5 text-white text-xs rounded-lg px-2 py-1.5 border ${resourceFormError && (newResourceKind === 'link' || newResourceKind === 'youtube') ? 'border-red-500/70 ring-1 ring-red-500/30' : 'border-white/10'}`}
                                    />
                                )}

                                {(newResourceKind === 'pdf' || newResourceKind === 'image') && (
                                    <>
                                        <input ref={resourceFileRef} type="file"
                                            accept={newResourceKind === 'pdf' ? '.pdf' : 'image/*'}
                                            className="hidden" onChange={async (e) => {
                                                const file = e.target.files?.[0];
                                                const inputEl = e.target;
                                                if (!file) return;
                                                setResourceFormError(null);
                                                setUploadingResource(true);
                                                try {
                                                    const token = authSession?.access_token;
                                                    if (!token) {
                                                        setShowLoginForm(true);
                                                        return;
                                                    }
                                                    const formData = new FormData();
                                                    formData.append('file', file);
                                                    formData.append('sessionId', sessionId);
                                                    const res = await fetchWithTimeout('/api/live/upload-resource', {
                                                        method: 'POST',
                                                        headers: { Authorization: `Bearer ${token}` },
                                                        body: formData,
                                                    });
                                                    const data = await res.json();
                                                    if (!res.ok) throw new Error(data.error || 'Upload failed');
                                                    const url = typeof data.url === 'string' ? data.url.trim() : '';
                                                    if (!url) {
                                                        setResourceFormError('La subida no devolvió URL. Revisa en Supabase el bucket live-resources (público o políticas).');
                                                        return;
                                                    }
                                                    setNewResourceUrl(url);
                                                    if (!newResourceName) setNewResourceName(data.name || file.name);
                                                } catch (err: any) {
                                                    logClientUiIssue({ eventType: 'ui_masterclass_resource_upload_error' });
                                                    setResourceFormError('Error al subir: ' + (err.message || err));
                                                } finally {
                                                    setUploadingResource(false);
                                                    inputEl.value = '';
                                                }
                                            }} />
                                        <button onClick={() => resourceFileRef.current?.click()}
                                            disabled={uploadingResource}
                                            className="w-full bg-white/5 hover:bg-white/10 text-gray-400 py-2 rounded-lg text-[10px] border border-dashed border-white/10 disabled:opacity-50">
                                            {uploadingResource ? '⏳ Subiendo...' : newResourceUrl ? '✅ Archivo subido' : `📂 Seleccionar ${newResourceKind === 'pdf' ? 'PDF' : 'imagen'}`}
                                        </button>
                                    </>
                                )}

                                <textarea value={newResourceDesc} onChange={e => { setNewResourceDesc(e.target.value); setResourceFormError(null); }}
                                    placeholder="Descripción (opcional)" rows={2}
                                    className="w-full bg-white/5 text-white text-xs rounded-lg px-2 py-1.5 border border-white/10 resize-none" />

                                {resourceFormError && (
                                    <p className="text-[10px] text-red-400 leading-snug" role="alert">{resourceFormError}</p>
                                )}

                                <div className="flex gap-1">
                                    <button onClick={() => {
                                        setResourceFormError(null);
                                        const nameTrim = newResourceName.trim();
                                        if (!nameTrim) {
                                            setResourceFormError('Escribe un nombre para el material.');
                                            return;
                                        }
                                        let urlTrim = newResourceUrl.trim();
                                        if ((newResourceKind === 'link' || newResourceKind === 'youtube') && !urlTrim) {
                                            const scraped = scrapeHttpUrl(newResourceName, newResourceDesc);
                                            if (scraped) {
                                                urlTrim = scraped;
                                                setNewResourceUrl(scraped);
                                            }
                                        }
                                        const needsFileUrl =
                                            newResourceKind === 'link' ||
                                            newResourceKind === 'youtube' ||
                                            newResourceKind === 'pdf' ||
                                            newResourceKind === 'image';
                                        if (needsFileUrl && !urlTrim) {
                                            if (newResourceKind === 'pdf' || newResourceKind === 'image') {
                                                setResourceFormError('Primero elige un archivo con «Seleccionar PDF/imagen» y espera a que termine la subida (debe aparecer «Archivo subido»).');
                                            } else if (newResourceKind === 'youtube') {
                                                setResourceFormError('Pega la URL del video de YouTube en el campo de enlace.');
                                                resourceUrlInputRef.current?.focus();
                                            } else {
                                                setResourceFormError('Falta el enlace: pégalo en el campo «URL del enlace» (debajo del nombre). Si está en Drive o Dropbox, usa «Obtener enlace» y pega la URL completa.');
                                                resourceUrlInputRef.current?.focus();
                                            }
                                            return;
                                        }
                                        if (newResourceKind === 'youtube' && !extractYouTubeId(urlTrim)) {
                                            setResourceFormError('Esa URL no parece un video de YouTube válido.');
                                            resourceUrlInputRef.current?.focus();
                                            return;
                                        }
                                        const r: Resource = {
                                            id: Date.now().toString(),
                                            kind: newResourceKind,
                                            name: nameTrim,
                                            description: newResourceDesc.trim() || undefined,
                                            url: urlTrim || undefined,
                                        };
                                        const updated = [...resources, r];
                                        setResources(updated);
                                        void persistMaterials(updated);
                                        pushResourcesToViewers(updated);
                                        setNewResourceName(''); setNewResourceUrl(''); setNewResourceDesc(''); setResourceFormError(null); setShowAddResource(false);
                                    }} className="flex-1 bg-purple-600 text-white font-bold py-1.5 rounded-lg text-xs disabled:opacity-50">
                                        ➕ Agregar
                                    </button>
                                    <button onClick={() => {
                                        setShowAddResource(false);
                                        setNewResourceName('');
                                        setNewResourceUrl('');
                                        setNewResourceDesc('');
                                        setResourceFormError(null);
                                    }}
                                        className="bg-white/5 text-gray-400 px-3 py-1.5 rounded-lg text-xs">✕</button>
                                </div>
                            </div>
                        )}

                        <h4 className="text-xs font-bold text-gray-400 uppercase mt-4 flex items-center gap-1">
                            <Award className="w-3 h-3 text-yellow-400" /> Widget de conversión
                            {isHost && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (editingWidget) {
                                            const payload = {
                                                visible: showCourseWidget,
                                                name: courseName,
                                                price: coursePrice,
                                                description: courseDescription,
                                                link: courseLink,
                                            };
                                            resourceChannelRef.current?.send({
                                                type: 'broadcast',
                                                event: 'cw:sync',
                                                payload,
                                            });
                                            onWidgetSyncRef.current?.({
                                                visible: !!payload.visible,
                                                name: String(payload.name ?? ''),
                                                price: Number(payload.price) || 0,
                                                description: String(payload.description ?? ''),
                                                link: String(payload.link ?? ''),
                                            });
                                        }
                                        setEditingWidget(!editingWidget);
                                    }}
                                    className={`ml-auto text-[10px] px-2 py-0.5 rounded-lg flex items-center gap-1 transition-all ${editingWidget ? 'bg-purple-600 text-white' : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-gray-200'}`}
                                >
                                    <Pencil className="w-2.5 h-2.5" /> {editingWidget ? 'Listo' : 'Editar'}
                                </button>
                            )}
                        </h4>
                        <div className="bg-gradient-to-br from-purple-900/40 to-indigo-900/40 rounded-xl p-3 border border-purple-700/30">
                            {isHost && editingWidget ? (
                                <div className="space-y-2">
                                    <div>
                                        <label className="text-[9px] text-gray-500 uppercase font-bold">Nombre del curso</label>
                                        <input value={courseName} onChange={e => setCourseName(e.target.value)}
                                            placeholder="Ej: Certificación Completa"
                                            className="w-full bg-white/5 text-white text-sm font-bold rounded-lg px-2.5 py-1.5 border border-white/10 focus:outline-none focus:border-purple-500 mt-0.5" />
                                    </div>
                                    <div>
                                        <label className="text-[9px] text-gray-500 uppercase font-bold">Descripción</label>
                                        <input value={courseDescription} onChange={e => setCourseDescription(e.target.value)}
                                            placeholder="Ej: Acceso completo + certificado"
                                            className="w-full bg-white/5 text-white text-[10px] rounded-lg px-2.5 py-1.5 border border-white/10 focus:outline-none focus:border-purple-500 mt-0.5" />
                                    </div>
                                    <div>
                                        <label className="text-[9px] text-gray-500 uppercase font-bold">Precio (MXN)</label>
                                        <input type="number" value={coursePrice} onChange={e => setCoursePrice(Number(e.target.value) || 0)}
                                            min={0} step={1}
                                            className="w-full bg-white/5 text-purple-300 text-lg font-bold rounded-lg px-2.5 py-1.5 border border-white/10 focus:outline-none focus:border-purple-500 mt-0.5" />
                                    </div>
                                    <div>
                                        <label className="text-[9px] text-gray-500 uppercase font-bold">Link de compra (Opcional)</label>
                                        <input value={courseLink} onChange={e => setCourseLink(e.target.value)}
                                            placeholder="https://gopocket.com.mx/..."
                                            className="w-full bg-white/5 text-blue-400 text-xs rounded-lg px-2.5 py-1.5 border border-white/10 focus:outline-none focus:border-purple-500 mt-0.5" />
                                    </div>
                                </div>
                            ) : (
                                <>
                                    <h5 className="text-sm font-bold text-white">{courseName}</h5>
                                    <p className="text-[10px] text-gray-400 mt-1">{courseDescription}</p>
                                    <div className="flex items-center justify-between mt-2">
                                        <span className="text-purple-300 text-lg font-bold">${coursePrice} MXN</span>
                                    </div>
                                </>
                            )}
                            {isHost && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        const nextVisible = !showCourseWidget;
                                        setShowCourseWidget(nextVisible);
                                        const payload = {
                                            visible: nextVisible,
                                            name: courseName,
                                            price: coursePrice,
                                            description: courseDescription,
                                            link: courseLink,
                                        };
                                        resourceChannelRef.current?.send({
                                            type: 'broadcast',
                                            event: 'cw:sync',
                                            payload,
                                        });
                                        onWidgetSyncRef.current?.({
                                            visible: !!payload.visible,
                                            name: String(payload.name ?? ''),
                                            price: Number(payload.price) || 0,
                                            description: String(payload.description ?? ''),
                                            link: String(payload.link ?? ''),
                                        });
                                    }}
                                    className={`w-full mt-2 text-xs font-bold px-3 py-1.5 rounded-lg transition-all ${showCourseWidget ? 'bg-green-600 text-white' : 'bg-white/10 text-gray-400 hover:bg-white/15'}`}
                                >
                                    {showCourseWidget ? '✓ Banner visible' : 'Mostrar banner'}
                                </button>
                            )}
                        </div>
                    </>
                ) : tab === 'youtube' ? (
                    <>
                        <h4 className="text-xs font-bold text-gray-400 uppercase flex items-center gap-1">
                            <Video className="w-3 h-3 text-red-500" /> Reproducir Video Externo
                        </h4>
                        <p className="text-[10px] text-gray-500">Pega un link de video y todos los viewers lo verán sincronizado. Solo tú controlas el play/pause.</p>
                        <div className="flex gap-2">
                            <input
                                value={youtubeUrl}
                                onChange={e => setYoutubeUrl(e.target.value)}
                                placeholder="https://external-video.com/watch?v=..."
                                className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-500"
                            />
                            <button
                                onClick={() => {
                                    const id = extractYouTubeId(youtubeUrl);
                                    if (id) {
                                        setActiveYoutubeId(id);
                                        onYouTubeVideoChange?.(id);
                                    } else {
                                        alert('Link de video inválido');
                                    }
                                }}
                                disabled={!youtubeUrl.trim()}
                                className="bg-red-600 hover:bg-red-700 disabled:bg-gray-700 text-white px-3 py-2 rounded-xl text-xs font-bold transition-colors"
                            >
                                Cargar
                            </button>
                        </div>
                        {activeYoutubeId && (
                            <div className="bg-red-900/20 rounded-xl p-3 border border-red-800/30">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <div className="w-8 h-8 rounded-lg bg-red-600/30 flex items-center justify-center">
                                            <Youtube className="w-4 h-4 text-red-400" />
                                        </div>
                                        <div>
                                            <p className="text-white text-xs font-bold">Video activo</p>
                                            <p className="text-gray-500 text-[10px]">{activeYoutubeId}</p>
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => {
                                            setActiveYoutubeId(null);
                                            onYouTubeVideoChange?.(null);
                                        }}
                                        className="text-gray-500 hover:text-red-400 p-1"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>
                                <p className="text-green-400 text-[10px] mt-2">Los viewers están viendo este video sincronizado contigo</p>
                            </div>
                        )}
                    </>
                ) : tab === 'participants' ? (
                    <div className="h-full -m-3">
                        <ParticipantsPanelWithData
                            isHost={isHost}
                            sessionId={sessionId}
                            onClose={() => setTab('chat')}
                            onPromote={onPromote}
                            voiceRequests={voiceRequests}
                            onApproveVoice={onApproveVoice}
                        />
                    </div>
                ) : null}
            </div>
        </div>
    );
}
