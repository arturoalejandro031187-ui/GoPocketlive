'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import { 
    ArrowLeft, Loader2, Shield, Settings, Users, 
    MessageSquare, AlertCircle, CheckCircle2, XCircle,
    UserMinus, ShieldAlert, BookOpen, Send, UserX, UserCheck
} from 'lucide-react';
import Link from 'next/link';

type CommunitySettings = {
    id: string;
    name: string;
    description: string | null;
    privacy: 'public' | 'private';
    post_approval_enabled: boolean;
    welcome_message: string | null;
    group_chat_enabled: boolean;
};

type PendingPost = {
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

type MembershipRow = {
    user_id: string;
    status: 'pending' | 'approved' | 'muted' | 'banned';
    role: 'admin' | 'moderator' | 'member';
    joined_at: string;
    profiles: {
        id: string;
        nickname: string | null;
        full_name: string | null;
        avatar_url: string | null;
    };
};

export default function CommunityAdminPage() {
    const params = useParams();
    const router = useRouter();
    const communityId = typeof params.id === 'string' ? params.id : '';
    const [token, setToken] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [settings, setSettings] = useState<CommunitySettings | null>(null);
    const [activeTab, setActiveTab] = useState<'general' | 'moderation' | 'staff' | 'rules' | 'members' | 'broadcast'>('general');
    const [saving, setSaving] = useState(false);
    const [pendingPosts, setPendingPosts] = useState<PendingPost[]>([]);
    const [members, setMembers] = useState<MembershipRow[]>([]);
    const [rules, setRules] = useState<{ id: string; title: string, description: string | null }[]>([]);
    
    // Broadcast state
    const [broadcastTitle, setBroadcastTitle] = useState('');
    const [broadcastMessage, setBroadcastMessage] = useState('');

    useEffect(() => {
        (async () => {
            const { data } = await supabase.auth.getSession();
            const tok = data.session?.access_token;
            setToken(tok ?? null);
            if (!tok) {
                router.push(`/login?next=/comunidad/${communityId}/admin`);
                return;
            }

            try {
                const res = await fetch(`/api/communities/${communityId}`, {
                    headers: { authorization: `Bearer ${tok}` }
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error);
                
                // Only staff can access
                if (data.membership?.role !== 'admin' && data.membership?.role !== 'moderator') {
                    router.push(`/comunidad/${communityId}`);
                    return;
                }
                
                setSettings(data.community);
                setLoading(false);
            } catch (err) {
                console.error(err);
                router.push(`/comunidad/${communityId}`);
            }
        })();
    }, [communityId, router]);

    const loadTabContent = useCallback(async () => {
        if (!token || !settings) return;

        if (activeTab === 'moderation') {
            const res = await fetch(`/api/communities/${communityId}/posts/moderation`, {
                headers: { authorization: `Bearer ${token}` }
            });
            const d = await res.json();
            if (res.ok) setPendingPosts(d.posts || []);
        }

        if (activeTab === 'rules') {
            const res = await fetch(`/api/communities/${communityId}/rules`, {
                headers: { authorization: `Bearer ${token}` }
            });
            const d = await res.json();
            if (res.ok) setRules(d.rules || []);
        }

        if (activeTab === 'members' || activeTab === 'staff') {
            // Reusing per-community members list if exists, otherwise fetch all
            const res = await fetch(`/api/communities/${communityId}/members`, {
                headers: { authorization: `Bearer ${token}` }
            });
            const d = await res.json();
            if (res.ok) setMembers(d.members || []);
        }
    }, [activeTab, communityId, token, settings]);

    useEffect(() => {
        loadTabContent();
    }, [loadTabContent]);

    const handleUpdateSettings = async (updates: Partial<CommunitySettings>) => {
        if (!token) return;
        setSaving(true);
        try {
            const res = await fetch(`/api/communities/${communityId}`, {
                method: 'PATCH',
                headers: { 
                    'Content-Type': 'application/json',
                    authorization: `Bearer ${token}` 
                },
                body: JSON.stringify(updates)
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            setSettings(data.community);
        } catch (err: any) {
            alert(err.message);
        } finally {
            setSaving(false);
        }
    };

    const handleModeratePost = async (postId: string, action: 'approve' | 'reject') => {
        if (!token) return;
        try {
            const res = await fetch(`/api/communities/${communityId}/posts/moderation`, {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    authorization: `Bearer ${token}` 
                },
                body: JSON.stringify({ postId, action })
            });
            if (res.ok) {
                setPendingPosts(prev => prev.filter(p => p.id !== postId));
            }
        } catch (err) {
            console.error(err);
        }
    };

    const handleModerateMember = async (userId: string, action: { status?: string, role?: string }) => {
        if (!token) return;
        try {
            const res = await fetch(`/api/communities/${communityId}/members/${userId}`, {
                method: 'PATCH',
                headers: { 
                    'Content-Type': 'application/json',
                    authorization: `Bearer ${token}` 
                },
                body: JSON.stringify(action)
            });
            if (res.ok) {
                loadTabContent();
            } else {
                const d = await res.json();
                alert(d.error);
            }
        } catch (err) {
            console.error(err);
        }
    };

    const handleBroadcast = async () => {
        if (!token || !broadcastTitle || !broadcastMessage) return;
        setSaving(true);
        try {
            const res = await fetch(`/api/communities/${communityId}/broadcast`, {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    authorization: `Bearer ${token}` 
                },
                body: JSON.stringify({ title: broadcastTitle, message: broadcastMessage })
            });
            const data = await res.json();
            if (res.ok) {
                alert(`¡Difusión enviada con éxito a ${data.notified} miembros!`);
                setBroadcastTitle('');
                setBroadcastMessage('');
            } else {
                alert(data.error);
            }
        } catch (err) {
            alert('Error al enviar difusión');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50">
                <Loader2 className="w-8 h-8 animate-spin text-pink-600" />
            </div>
        );
    }

    if (!settings) return null;

    return (
        <div className="min-h-screen bg-[#F0F2F5] pb-20">
            {/* Header */}
            <div className="bg-white border-b border-gray-200 sticky top-0 z-50">
                <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Link href={`/comunidad/${communityId}`} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                            <ArrowLeft className="w-5 h-5 text-gray-600" />
                        </Link>
                        <div>
                            <h1 className="font-bold text-gray-900 leading-tight">Configurar Comunidad</h1>
                            <p className="text-xs text-gray-500 font-medium">{settings.name}</p>
                        </div>
                    </div>
                    {saving && <Loader2 className="w-4 h-4 animate-spin text-pink-600" />}
                </div>
            </div>

            <div className="max-w-5xl mx-auto px-4 py-6 flex flex-col md:flex-row gap-6">
                {/* Sidebar Navigation */}
                <aside className="w-full md:w-64 shrink-0">
                    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden sticky top-24">
                        <nav className="p-2 space-y-1">
                            <TabButton active={activeTab === 'general'} icon={Settings} label="Configuración General" onClick={() => setActiveTab('general')} />
                            <TabButton active={activeTab === 'moderation'} icon={AlertCircle} label="Moderación de Posts" onClick={() => setActiveTab('moderation')} count={pendingPosts.length} />
                            <TabButton active={activeTab === 'members'} icon={Users} label="Miembros y Solicitudes" onClick={() => setActiveTab('members')} />
                            <TabButton active={activeTab === 'staff'} icon={Shield} label="Coadministradores" onClick={() => setActiveTab('staff')} />
                            <TabButton active={activeTab === 'rules'} icon={BookOpen} label="Reglas del Grupo" onClick={() => setActiveTab('rules')} />
                            <TabButton active={activeTab === 'broadcast'} icon={Send} label="Mensaje a Miembros" onClick={() => setActiveTab('broadcast')} />
                        </nav>
                    </div>
                </aside>

                {/* Main Content Area */}
                <main className="flex-1 space-y-6">
                    {activeTab === 'general' && (
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 space-y-8 animate-in fade-in slide-in-from-bottom-2">
                            <section>
                                <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                                    <ShieldAlert className="w-5 h-5 text-pink-600" />
                                    Privacidad y Acceso
                                </h2>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <OptionCard 
                                        active={settings.privacy === 'public'} 
                                        onClick={() => handleUpdateSettings({ privacy: 'public' })}
                                        title="Pública"
                                        desc="Cualquiera puede ver el contenido y unirse directamente."
                                    />
                                    <OptionCard 
                                        active={settings.privacy === 'private'} 
                                        onClick={() => handleUpdateSettings({ privacy: 'private' })}
                                        title="Privada"
                                        desc="Solo miembros aprobados ven el contenido. Requiere solicitud."
                                    />
                                </div>
                            </section>

                            <section>
                                <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                                    <MessageSquare className="w-5 h-5 text-blue-600" />
                                    Muro y Publicaciones
                                </h2>
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-200">
                                        <div>
                                            <p className="font-bold text-sm text-gray-900">Aprobación de publicaciones</p>
                                            <p className="text-xs text-gray-500">Si se activa, deberás aprobar cada post antes de que sea visible.</p>
                                        </div>
                                        <Toggle 
                                            active={settings.post_approval_enabled} 
                                            onChange={(val) => handleUpdateSettings({ post_approval_enabled: val })} 
                                        />
                                    </div>
                                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-200">
                                        <div>
                                            <p className="font-bold text-sm text-gray-900">Chat Global</p>
                                            <p className="text-xs text-gray-500">Permitir a los miembros chatear en tiempo real.</p>
                                        </div>
                                        <Toggle 
                                            active={settings.group_chat_enabled} 
                                            onChange={(val) => handleUpdateSettings({ group_chat_enabled: val })} 
                                        />
                                    </div>
                                </div>
                            </section>

                            <section>
                                <h2 className="text-lg font-bold text-gray-900 mb-4">Mensaje de Bienvenida</h2>
                                <textarea 
                                    className="w-full bg-gray-50 border border-gray-200 rounded-xl p-4 text-sm focus:ring-2 focus:ring-pink-500 focus:border-transparent outline-none min-h-[120px]"
                                    placeholder="Escribe un mensaje que verán los nuevos miembros al unirse..."
                                    value={settings.welcome_message || ''}
                                    onChange={(e) => setSettings({...settings, welcome_message: e.target.value})}
                                    onBlur={() => handleUpdateSettings({ welcome_message: settings.welcome_message })}
                                />
                            </section>
                        </div>
                    )}

                    {activeTab === 'moderation' && (
                        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2">
                            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
                                <h2 className="text-lg font-bold text-gray-900">Posts Pendientes</h2>
                                <p className="text-sm text-gray-500">Estos posts solo serán visibles cuando los apruebes.</p>
                            </div>
                            
                            {pendingPosts.length === 0 ? (
                                <div className="bg-white p-12 rounded-2xl border border-gray-200 text-center">
                                    <CheckCircle2 className="w-12 h-12 text-green-500 mx-auto mb-3" />
                                    <p className="font-bold text-gray-900">Todo al día</p>
                                    <p className="text-sm text-gray-500">No hay publicaciones pendientes de revisión.</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {pendingPosts.map(post => (
                                        <div key={post.id} className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
                                            <div className="p-4 flex items-start gap-3">
                                                <img src={post.profiles?.avatar_url || '/placeholder-avatar.png'} className="w-10 h-10 rounded-full object-cover" />
                                                <div className="flex-1">
                                                    <p className="font-bold text-sm text-gray-900">{post.profiles?.full_name || post.profiles?.nickname}</p>
                                                    <p className="text-[10px] text-gray-400">{new Date(post.created_at).toLocaleString()}</p>
                                                    <div className="mt-2 text-sm text-gray-700 whitespace-pre-wrap">{post.body}</div>
                                                </div>
                                            </div>
                                            <div className="bg-gray-50 px-4 py-3 flex items-center justify-end gap-3 border-t border-gray-100">
                                                <button 
                                                    onClick={() => handleModeratePost(post.id, 'reject')}
                                                    className="px-4 py-2 rounded-xl text-xs font-bold text-red-600 hover:bg-red-50 transition-colors flex items-center gap-2"
                                                >
                                                    <XCircle className="w-4 h-4" /> Eliminar
                                                </button>
                                                <button 
                                                    onClick={() => handleModeratePost(post.id, 'approve')}
                                                    className="px-6 py-2 rounded-xl text-xs font-bold bg-green-600 text-white hover:bg-green-700 transition-colors shadow-sm flex items-center gap-2"
                                                >
                                                    <CheckCircle2 className="w-4 h-4" /> Aprobar Publicación
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {activeTab === 'members' && (
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden animate-in fade-in slide-in-from-bottom-2">
                            <div className="p-6 border-b border-gray-100">
                                <h2 className="text-lg font-bold text-gray-900">Miembros del Grupo</h2>
                                <p className="text-sm text-gray-500">Gestiona quién puede estar en la comunidad.</p>
                            </div>
                            <div className="divide-y divide-gray-100">
                                {members.filter(m => m.role !== 'admin').map(member => (
                                    <div key={member.user_id} className="p-4 flex items-center justify-between hover:bg-gray-50 transition-colors">
                                        <div className="flex items-center gap-3">
                                            <img src={member.profiles?.avatar_url || '/placeholder-avatar.png'} className="w-10 h-10 rounded-full object-cover" />
                                            <div>
                                                <p className="font-bold text-sm text-gray-900">{member.profiles?.full_name || member.profiles?.nickname}</p>
                                                <p className="text-[10px] text-gray-400 uppercase tracking-wider font-bold">
                                                    {member.status === 'pending' ? 'SOLICITUD PENDIENTE' : member.role}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            {member.status === 'pending' ? (
                                                <>
                                                    <button onClick={() => handleModerateMember(member.user_id, { status: 'approved' })} className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition-colors" title="Aprobar">
                                                        <UserCheck className="w-5 h-5" />
                                                    </button>
                                                    <button onClick={() => handleModerateMember(member.user_id, { status: 'rejected' })} className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Rechazar">
                                                        <UserX className="w-5 h-5" />
                                                    </button>
                                                </>
                                            ) : (
                                                <>
                                                    {member.status === 'muted' ? (
                                                        <button onClick={() => handleModerateMember(member.user_id, { status: 'approved' })} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-100 text-amber-900">
                                                            Quitar Silencio
                                                        </button>
                                                    ) : (
                                                        <button onClick={() => handleModerateMember(member.user_id, { status: 'muted' })} className="p-2 text-gray-400 hover:bg-gray-100 rounded-lg" title="Silenciar">
                                                            <MessageSquare className="w-5 h-5" />
                                                        </button>
                                                    )}
                                                    <button onClick={() => handleModerateMember(member.user_id, { status: 'banned' })} className="p-2 text-red-500 hover:bg-red-50 rounded-lg" title="Expulsar">
                                                        <UserMinus className="w-5 h-5" />
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {activeTab === 'staff' && (
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden animate-in fade-in slide-in-from-bottom-2">
                            <div className="p-6 border-b border-gray-100">
                                <h2 className="text-lg font-bold text-gray-900">Coadministradores</h2>
                                <p className="text-sm text-gray-500">Usuarios con permisos para moderar y ayudar en la gestión.</p>
                            </div>
                            <div className="divide-y divide-gray-100">
                                {members.filter(m => m.status === 'approved').map(member => (
                                    <div key={member.user_id} className="p-4 flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <img src={member.profiles?.avatar_url || '/placeholder-avatar.png'} className="w-10 h-10 rounded-full object-cover" />
                                            <div>
                                                <p className="font-bold text-sm text-gray-900">{member.profiles?.full_name || member.profiles?.nickname}</p>
                                                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${member.role === 'admin' ? 'bg-pink-100 text-pink-700' : member.role === 'moderator' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600'}`}>
                                                    {member.role === 'admin' ? 'Dueño' : member.role}
                                                </span>
                                            </div>
                                        </div>
                                        {member.role !== 'admin' && (
                                            <select 
                                                className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-1.5 text-xs font-bold outline-none"
                                                value={member.role}
                                                onChange={(e) => handleModerateMember(member.user_id, { role: e.target.value })}
                                            >
                                                <option value="member">Miembro</option>
                                                <option value="moderator">Coadministrador</option>
                                            </select>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {activeTab === 'broadcast' && (
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 space-y-6 animate-in fade-in slide-in-from-bottom-2">
                            <div className="bg-gradient-to-br from-pink-600 to-rose-700 p-6 rounded-2xl text-white">
                                <h2 className="text-lg font-bold flex items-center gap-2">
                                    <Send className="w-5 h-5" />
                                    Difusión Masiva
                                </h2>
                                <p className="text-sm opacity-90 mt-1">Este mensaje llegará como una notificación a TODOS los miembros del grupo.</p>
                            </div>
                            
                            <div className="space-y-4">
                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-gray-600 uppercase ml-1">Título del mensaje</label>
                                    <input 
                                        type="text" 
                                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-pink-500 outline-none"
                                        placeholder="Ej: ¡Nuevo evento este fin de semana!"
                                        value={broadcastTitle}
                                        onChange={(e) => setBroadcastTitle(e.target.value)}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-gray-600 uppercase ml-1">Mensaje completo</label>
                                    <textarea 
                                        className="w-full bg-gray-50 border border-gray-200 rounded-xl p-4 text-sm focus:ring-2 focus:ring-pink-500 outline-none min-h-[150px]"
                                        placeholder="Describe el anuncio para todos los integrantes..."
                                        value={broadcastMessage}
                                        onChange={(e) => setBroadcastMessage(e.target.value)}
                                    />
                                </div>
                                <button 
                                    onClick={handleBroadcast}
                                    disabled={saving || !broadcastTitle || !broadcastMessage}
                                    className="w-full bg-pink-600 hover:bg-pink-700 disabled:opacity-50 py-4 rounded-2xl text-white font-bold transition-all shadow-lg active:scale-[0.98]"
                                >
                                    Enviar Difusión Ahora
                                </button>
                            </div>
                        </div>
                    )}
                </main>
            </div>
        </div>
    );
}

function TabButton({ active, icon: Icon, label, onClick, count }: { active: boolean, icon: any, label: string, onClick: () => void, count?: number }) {
    return (
        <button 
            onClick={onClick}
            className={`w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all ${active ? 'bg-pink-50 text-pink-700 font-bold' : 'text-gray-600 hover:bg-gray-50'}`}
        >
            <div className="flex items-center gap-3">
                <Icon className={`w-5 h-5 ${active ? 'text-pink-600' : 'text-gray-400'}`} />
                <span className="text-sm">{label}</span>
            </div>
            {count !== undefined && count > 0 && (
                <span className="bg-pink-600 text-white text-[10px] px-2 py-0.5 rounded-full">{count}</span>
            )}
        </button>
    );
}

function OptionCard({ active, onClick, title, desc }: { active: boolean, onClick: () => void, title: string, desc: string }) {
    return (
        <button 
            onClick={onClick}
            className={`text-left p-4 rounded-2xl border-2 transition-all ${active ? 'border-pink-500 bg-pink-50/50 ring-4 ring-pink-500/10' : 'border-gray-100 hover:border-gray-300 bg-white'}`}
        >
            <div className="flex items-center gap-2 mb-1">
                <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${active ? 'border-pink-500' : 'border-gray-300'}`}>
                    {active && <div className="w-2 h-2 rounded-full bg-pink-500" />}
                </div>
                <p className={`font-bold text-sm ${active ? 'text-pink-900' : 'text-gray-900'}`}>{title}</p>
            </div>
            <p className="text-xs text-gray-500 leading-relaxed">{desc}</p>
        </button>
    );
}

function Toggle({ active, onChange }: { active: boolean, onChange: (v: boolean) => void }) {
    return (
        <button 
            onClick={() => onChange(!active)}
            className={`w-12 h-6 rounded-full relative transition-colors ${active ? 'bg-pink-600' : 'bg-gray-300'}`}
        >
            <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${active ? 'left-7' : 'left-1'}`} />
        </button>
    );
}
