'use client';

import { useEffect, useState } from 'react';
import { useActiveProfile } from '@/hooks/useBusinessProfile';
import { supabase } from '@/lib/supabase/client';
import { Bell, Check, Trash2, Clock, Megaphone, Heart, MessageSquare, UserPlus } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';
import { notificationAvatarAbsoluteUrl } from '@/lib/notifications/notificationAvatarUrl';

type BusinessNotification = {
    id: string;
    type: string;
    payload?: Record<string, unknown> | null;
    data?: Record<string, unknown> | null;
    is_read: boolean;
    created_at: string;
};

export function BusinessNotificationsPanel() {
    const { activeBusinessProfile } = useActiveProfile();
    const [notifications, setNotifications] = useState<BusinessNotification[]>([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const fetchWithTimeout = async (input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 45000): Promise<Response> => {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), timeoutMs);
        try {
            return await fetch(input, { ...init, signal: controller.signal });
        } finally {
            window.clearTimeout(timer);
        }
    };

    const fetchNotifications = async () => {
        if (!activeBusinessProfile) return;
        setLoading(true);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) return;

            const res = await fetchWithTimeout(`/api/business-profiles/${activeBusinessProfile.id}/notifications`, {
                headers: { Authorization: `Bearer ${session.access_token}` },
            });
            const data = await res.json();
            if (data.rows) setNotifications(data.rows);
        } catch (error) {
            console.error('[Notifications] fetch error:', error);
            logClientUiIssue({ eventType: 'ui_business_notifications_load_error' });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchNotifications();
    }, [activeBusinessProfile?.id]);

    const markAllAsRead = async () => {
        if (!activeBusinessProfile || busy) return;
        setBusy(true);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            await fetchWithTimeout(`/api/business-profiles/${activeBusinessProfile.id}/notifications/mark-read`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${session?.access_token}` },
            });
            setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
        } catch (error) {
            console.error('[Notifications] mark read error:', error);
            logClientUiIssue({ eventType: 'ui_business_notifications_mark_all_error' });
        } finally {
            setBusy(false);
        }
    };

    const deleteNotification = async (id: string) => {
        if (!activeBusinessProfile || busy) return;
        setBusy(true);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            await fetchWithTimeout(`/api/business-profiles/${activeBusinessProfile.id}/notifications/delete`, {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${session?.access_token}` 
                },
                body: JSON.stringify({ notification_id: id })
            });
            setNotifications(prev => prev.filter(n => n.id !== id));
        } catch (error) {
            console.error('[Notifications] delete error:', error);
            logClientUiIssue({ eventType: 'ui_business_notifications_delete_error' });
        } finally {
            setBusy(false);
        }
    };

    if (!activeBusinessProfile) {
        return (
            <div className="flex flex-col items-center justify-center h-64 text-center p-8 bg-gray-50 rounded-3xl border-2 border-dashed border-gray-200">
                <Bell className="w-12 h-12 text-gray-300 mb-4" />
                <h3 className="text-lg font-bold text-gray-700">Selecciona un perfil de empresa</h3>
                <p className="text-sm text-gray-400 mt-2">Para ver tus notificaciones de negocio, primero activa el perfil correspondiente.</p>
            </div>
        );
    }

    const getIcon = (type: string) => {
        switch (type) {
            case 'follow': return <UserPlus className="w-5 h-5 text-blue-500" />;
            case 'like': return <Heart className="w-5 h-5 text-red-500" />;
            case 'comment': return <MessageSquare className="w-5 h-5 text-emerald-500" />;
            case 'promo': return <Megaphone className="w-5 h-5 text-indigo-500" />;
            default: return <Bell className="w-5 h-5 text-gray-400" />;
        }
    };

    return (
        <div className="bg-white rounded-3xl shadow-xl shadow-pink-500/5 border border-gray-100 overflow-hidden">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gradient-to-r from-gray-50 to-white">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-pink-500 rounded-2xl flex items-center justify-center shadow-lg shadow-pink-500/20">
                        <Bell className="w-5 h-5 text-white" />
                    </div>
                    <div>
                        <h2 className="text-lg font-black text-gray-900 uppercase tracking-tight">Notificaciones</h2>
                        <p className="text-xs text-gray-400">@{activeBusinessProfile.handle}</p>
                    </div>
                </div>
                {notifications.some(n => !n.is_read) && (
                    <button 
                        onClick={markAllAsRead}
                        disabled={busy}
                        className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-600 text-xs font-bold transition-all"
                    >
                        <Check className="w-4 h-4" /> Marcar como leído
                    </button>
                )}
            </div>

            <div className="max-h-[600px] overflow-y-auto live-scroll">
                {loading ? (
                    <div className="p-20 flex flex-col items-center gap-4 text-gray-300">
                        <div className="w-8 h-8 border-4 border-pink-500 border-t-transparent rounded-full animate-spin" />
                        <p className="text-xs font-bold uppercase tracking-widest">Cargando...</p>
                    </div>
                ) : notifications.length === 0 ? (
                    <div className="p-20 text-center space-y-4">
                        <div className="w-16 h-16 bg-gray-50 rounded-full mx-auto flex items-center justify-center">
                            <Bell className="w-8 h-8 text-gray-200" />
                        </div>
                        <p className="text-sm font-bold text-gray-400">Todo al día por aquí</p>
                    </div>
                ) : (
                    <div className="divide-y divide-gray-50">
                        {notifications.map((n) => {
                            const payload = (n.data || n.payload || {}) as Record<string, unknown>;
                            const actorNameRaw = String(payload.actor_name || payload.user_name || '').trim();
                            const actorName = actorNameRaw || 'Alguien';
                            const actorAvatarRaw = String(payload.actor_avatar || payload.user_avatar || '').trim();
                            const actorAvatar = actorAvatarRaw ? notificationAvatarAbsoluteUrl(actorAvatarRaw) : '';
                            const message = String(payload.message || payload.comment_snippet || payload.post_snippet || 'interactuó con tu negocio').trim();
                            const initial = actorName.charAt(0).toUpperCase();

                            return (
                                <div
                                    key={n.id}
                                    className={`p-6 flex items-start gap-4 transition-colors hover:bg-gray-50 group relative ${!n.is_read ? 'bg-pink-50/30' : ''}`}
                                >
                                    <div className="relative shrink-0">
                                        {actorAvatar ? (
                                            <img src={actorAvatar} alt="" className="h-12 w-12 rounded-2xl object-cover ring-1 ring-gray-100" loading="lazy" />
                                        ) : (
                                            <div className="h-12 w-12 rounded-2xl bg-pink-100 text-pink-600 font-bold flex items-center justify-center ring-1 ring-pink-200">
                                                {initial}
                                            </div>
                                        )}
                                        <div className="absolute -bottom-1 -right-1 rounded-full bg-white p-1 ring-1 ring-gray-100">
                                            {getIcon(n.type)}
                                        </div>
                                    </div>
                                    <div className="flex-1 space-y-1">
                                        <p className="text-sm text-gray-800 leading-relaxed font-medium">
                                            <span className="font-bold text-gray-900">{actorName}</span> {message}
                                        </p>
                                        <div className="flex items-center gap-2 text-[10px] text-gray-400 uppercase font-black tracking-widest">
                                            <Clock className="w-3 h-3" />
                                            {formatDistanceToNow(new Date(n.created_at), { addSuffix: true, locale: es })}
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => deleteNotification(n.id)}
                                        disabled={busy}
                                        className="opacity-0 group-hover:opacity-100 p-2 hover:bg-red-50 hover:text-red-500 rounded-lg text-gray-300 transition-all absolute right-4 top-1/2 -translate-y-1/2"
                                        title="Eliminar"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                    {!n.is_read && (
                                        <div className="absolute left-1 top-1/2 -translate-y-1/2 w-1 h-8 bg-pink-500 rounded-full" />
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}

