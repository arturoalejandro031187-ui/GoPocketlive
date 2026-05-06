'use client';

/**
 * Barra lateral persistente (GoPocket): inicio, comunidades, perfil, dashboard y atajos.
 * Se usa en el route group (app-shell) para que no desaparezca al navegar.
 */
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useEffect, useRef, useMemo } from 'react';
import { supabase } from '@/lib/supabase/client';
import { supabaseLive } from '@/lib/supabase/multi-client';
import { GoPocketLiveLogo } from '@/components/ui/GoPocketLiveLogo';
import {
    Radio,
    Tv,
    ShoppingBag,
    Smile,
    MessageSquare,
    MessageCircle,
    User,
    UserCircle,
    Users,
    CreditCard,
    Megaphone,
    HelpCircle,
    Star,
    AlertTriangle,
    ShoppingCart,
    DollarSign,
    LogOut,
    PanelLeft,
    X,
    ChevronRight,
    ChevronDown,
    Plus,
    GraduationCap,
    Music,
    Briefcase,
    Mic,
    Ticket,
    Heart,
    Gift,
    Trophy,
    Gamepad2,
    Club,
    Rss,
    Camera,
    Loader2,
    Store,
    Building2,
    Shield,
    Home,
    Mail,
    Bell,
    HardDrive,
    Image,
} from 'lucide-react';
import { DashboardCommunitiesRail } from '@/components/communities/DashboardCommunitiesRail';
import { MessagesSidebarRail } from '@/components/dm/MessagesSidebarRail';
import { useDmPresenceHeartbeat } from '@/components/dm/useDmPresenceHeartbeat';
import { isAdminSectionPath, type PlatformAdminNavGate } from '@/components/admin/adminNavConfig';
import { usePlatformAdminMenuAccess } from '@/lib/hooks/useIsLiveAppAdmin';
import { ContentCreatorBadgeIcon, hasContentCreatorBadge } from '@/components/social/ProfileCreatorBadge';
import { ProfileSwitcher } from '@/components/business/ProfileSwitcher';
import type { BusinessProfile } from '@/components/business/BusinessProfileContext';
import { useBusinessProfile } from '@/hooks/useBusinessProfile';
import { BusinessActingModeBanner } from '@/components/business/BusinessActingModeBanner';
import { AdminThemeBridge } from '@/components/admin/AdminThemeBridge';
import { getAvatarRingOuterStyle, normalizeAvatarRingColor } from '@/lib/social/profileRingColor';
import { DEFAULT_AVATAR_IMAGE } from '@/lib/social/defaultProfileImages';
import { readShellCache, writeShellCache, clearShellCache } from '@/lib/social/shellSessionCache';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';
const CameraOBSPanelLazy = dynamic(
    () => import('@/components/CameraOBSPanel').then((m) => ({ default: m.CameraOBSPanel })),
    { ssr: false },
);
const AdminCollapsibleMenuLazy = dynamic(() =>
    import('@/components/admin/AdminCollapsibleMenu').then((m) => ({ default: m.AdminCollapsibleMenu })),
);
const LiveSidebarAdLazy = dynamic(() =>
    import('@/components/live/LiveSidebarAd').then((m) => ({ default: m.LiveSidebarAd })),
);
const NotificationCenterLazy = dynamic(() =>
    import('@/components/NotificationCenter').then((m) => ({ default: m.NotificationCenter })),
);

/** Marcador: se sustituye por `/perfil/{userId}` del usuario autenticado en el acordeón. */
const SIDEBAR_HREF_MY_PUBLIC_PROFILE = '__MY_PUBLIC_PROFILE__' as const;

type SidebarLinkItem = {
    id: string;
    label: string;
    href: string;
    icon: typeof Home;
    color: string;
    highlight?: boolean;
};

type SidebarNavGroup = { id: string; title: string; items: SidebarLinkItem[] };

/** Una columna; cada bloque se despliega hacia abajo para ahorrar ancho. */
const SIDEBAR_GROUPS: SidebarNavGroup[] = [
    {
        id: 'principal',
        title: 'Principal',
        items: [
            { id: 'inicio', label: 'Inicio', href: '/', icon: Home, color: '#e91e63', highlight: true },
            { id: 'registro-regalos', label: 'Registro de Regalos', href: '/dashboard/registro-regalos', icon: Gift, color: '#009688', highlight: true },
            { id: 'feed', label: 'Feed Social', href: '/dashboard', icon: Rss, color: '#e91e63', highlight: true },
            { id: 'gomart', label: 'GoMart', href: '/gomart', icon: Store, color: '#d81b60', highlight: true },
            {
                id: 'gomart-mis',
                label: 'Mis artículos GoMart',
                href: '/gomart/mis-anuncios',
                icon: ShoppingBag,
                color: '#c2185b',
                highlight: true,
            },
            {
                id: 'perfil-publico',
                label: 'Perfil público',
                href: SIDEBAR_HREF_MY_PUBLIC_PROFILE,
                icon: UserCircle,
                color: '#e91e63',
            },
            { id: 'mensajes', label: 'Mensajes', href: '/mensajes', icon: Mail, color: '#e91e63' },
            { id: 'crear-comunidad', label: 'Crear comunidad', href: '/dashboard/comunidades/crear', icon: Users, color: '#e91e63' },
            {
                id: 'admin-comunidades',
                label: 'Mis comunidades',
                href: '/dashboard/comunidades',
                icon: Shield,
                color: '#c2185b',
            },
            { id: 'empresas', label: 'Mis Empresas', href: '/dashboard/negocios', icon: Building2, color: '#e91e63' },
        ],
    },
    {
        id: 'gestion',
        title: 'Gestión',
        items: [
            { id: 'tienda-emojis', label: 'Tienda de Emojis', href: '/dashboard/tienda-emojis', icon: Smile, color: '#ff6b35' },
            { id: 'tienda-lives', label: 'Tienda de Lives', href: '/dashboard/tienda-lives', icon: Store, color: '#ff9800' },
            {
                id: 'almacen-videos',
                label: 'Almacén de vídeos (R2)',
                href: '/dashboard/almacen-videos',
                icon: HardDrive,
                color: '#7c4dff',
            },
            {
                id: 'canal-videos',
                label: 'Canal de videos',
                href: '/dashboard/canal-videos',
                icon: Tv,
                color: '#7c4dff',
            },
            {
                id: 'mis-canales',
                label: 'Mis canales (×6)',
                href: '/dashboard/mis-canales',
                icon: Tv,
                color: '#5c6bc0',
            },
            {
                id: 'fotos',
                label: 'Fotos',
                href: '/dashboard/fotos',
                icon: Image,
                color: '#00bcd4',
            },
        ],
    },
    {
        id: 'eventos',
        title: 'Tipos de Lives',
        items: [
            { id: 'venta-live', label: 'Venta Live', href: '/dashboard/venta-live', icon: ShoppingCart, color: '#f44336' },
            { id: 'masterclass', label: 'Masterclass', href: '/dashboard/masterclass', icon: GraduationCap, color: '#9c27b0' },
            { id: 'servicio', label: 'Servicio', href: '/dashboard/servicio', icon: Briefcase, color: '#2196f3' },
            { id: 'podcast', label: 'Podcast / Radio', href: '/dashboard/podcast', icon: Mic, color: '#ff9800' },
            { id: 'conciertos', label: 'Concierto / Evento', href: '/dashboard/conciertos', icon: Music, color: '#e91e63' },
            { id: 'rifa', label: 'Rifa / Sorteo', href: '/dashboard/rifa', icon: Ticket, color: '#4caf50' },
            { id: 'beneficencia', label: 'Beneficencia', href: '/dashboard/beneficencia', icon: Heart, color: '#009688' },
            { id: 'streamer', label: 'Streamer', href: '/dashboard/streamer', icon: Gamepad2, color: '#7c4dff' },
            { id: 'despacho', label: '21 Black', href: '/dashboard/despacho', icon: Club, color: '#3f51b5' },
        ],
    },
    {
        id: 'finanzas',
        title: 'Finanzas',
        items: [
            { id: 'pagos', label: 'Tienda GoCoins', href: '/dashboard/pagos', icon: CreditCard, color: '#FFB300' },
            { id: 'monedero', label: 'Pagos liberados', href: '/dashboard/monedero', icon: DollarSign, color: '#4caf50' },
        ],
    },
    {
        id: 'cuenta',
        title: 'Mi cuenta',
        items: [
            { id: 'perfil', label: 'Perfil', href: '/dashboard/perfil', icon: User, color: '#607d8b' },
            { id: 'recompensas-cuenta', label: 'Recompensas', href: '/dashboard/recompensas', icon: Trophy, color: '#c2185b' },
            { id: 'notificaciones', label: 'Avisos y push', href: '/dashboard/notificaciones', icon: Bell, color: '#e91e63' },
            { id: 'publicidad', label: 'Publicidad', href: '/dashboard/publicidad', icon: Megaphone, color: '#e91e63' },
        ],
    },
    {
        id: 'soporte',
        title: 'Soporte',
        items: [
            { id: 'ayuda', label: 'Ayuda', href: '/dashboard/ayuda', icon: HelpCircle, color: '#00bcd4' },
        ],
    },
];

function routeIsActive(pathname: string, href: string) {
    if (href === '/') return pathname === '/';
    if (href === '/dashboard') return pathname === '/dashboard';
    if (href === '/gomart') return pathname.startsWith('/gomart');
    if (href === '/dashboard/registro-regalos') return pathname.startsWith('/dashboard/registro-regalos');
    if (href === '/dashboard/recompensas') return pathname.startsWith('/dashboard/recompensas');
    if (href === '/dashboard/notificaciones') return pathname.startsWith('/dashboard/notificaciones');
    if (href === '/mensajes') return pathname.startsWith('/mensajes');
    if (href === '/live') {
        if (pathname === '/live') return true;
        if (pathname.startsWith('/live/sala/')) return true;
        return false;
    }
    return pathname.startsWith(href);
}

function resolveSidebarItemHref(item: SidebarLinkItem, userId?: string): string {
    if (item.href === SIDEBAR_HREF_MY_PUBLIC_PROFILE) {
        return userId ? `/perfil/${encodeURIComponent(userId)}` : '/login';
    }
    return item.href;
}

function sidebarGroupContainingPath(pathname: string, userId?: string): string {
    for (const g of SIDEBAR_GROUPS) {
        for (const item of g.items) {
            if (routeIsActive(pathname, resolveSidebarItemHref(item, userId))) return g.id;
        }
    }
    return 'gestion';
}

function shellHeroInitialsBusiness(name: string) {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
    return (parts[0]?.charAt(0) || '?').toUpperCase();
}

export default function AppShell({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const [user, setUser] = useState<any>(() => (typeof window !== 'undefined' ? readShellCache()?.user ?? null : null));
    const [profile, setProfile] = useState<any>(() => (typeof window !== 'undefined' ? readShellCache()?.profile ?? null : null));
    const [isAdmin, setIsAdmin] = useState(() => {
        if (typeof window === 'undefined') return false;
        const p = readShellCache()?.profile as { is_admin?: boolean } | null | undefined;
        return Boolean(p?.is_admin);
    });
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const { loading: adminMenuLoading, gate: adminMenuGate, showAdminBlock } = usePlatformAdminMenuAccess(user?.id);
    const showAdminInSidebar = Boolean(isAdmin || showAdminBlock);
    const adminNavGateProp: PlatformAdminNavGate | null | undefined = adminMenuLoading
        ? isAdmin
            ? undefined
            : null
        : adminMenuGate ?? undefined;
    const [avatarUploading, setAvatarUploading] = useState(false);
    const [businessAvatarUploading, setBusinessAvatarUploading] = useState(false);
    const fetchWithTimeout = async (input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 45000): Promise<Response> => {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), timeoutMs);
        try {
            return await fetch(input, { ...init, signal: controller.signal });
        } finally {
            window.clearTimeout(timer);
        }
    };

    const loadProfile = async (uid: string, sessionUser: Record<string, unknown>) => {
        const [{ data: prof }, { data: adminRow }] = await Promise.all([
            supabaseLive
                .from('profiles')
                .select('id, full_name, first_name, last_name, nickname, phone, avatar_url, is_admin, content_creator_badge_at')
                .eq('id', uid)
                .maybeSingle(),
            supabaseLive.from('admin_users').select('user_id').eq('user_id', uid).maybeSingle(),
        ]);
        setProfile(prof);
        setIsAdmin(Boolean((prof as any)?.is_admin || adminRow?.user_id));
        if (prof && sessionUser && (sessionUser as { id?: string }).id === uid) {
            writeShellCache(sessionUser as { id: string; email?: string | null }, prof as Record<string, unknown>);
        }
    };

    /** Mientras haya sesión en el shell, marcamos actividad para que en Mensajes se vea en línea/desconectado. */
    useDmPresenceHeartbeat(Boolean(user?.id));

    useEffect(() => {
        const load = async () => {
            const { data } = await supabase.auth.getUser();
            if (!data?.user) {
                clearShellCache();
                setUser(null);
                setProfile(null);
                setIsAdmin(false);
                return;
            }
            setUser(data.user);
            const { data: sess } = await supabase.auth.getSession();
            const tok = sess.session?.access_token;
            if (tok) {
                try {
                    await fetchWithTimeout('/api/auth/ensure-profile', {
                        method: 'POST',
                        headers: { authorization: `Bearer ${tok}` },
                    });
                } catch {
                    /* noop */
                }
            }
            await loadProfile(data.user.id, data.user as unknown as Record<string, unknown>);
        };
        void load();

        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange((event, session) => {
            if (event === 'SIGNED_OUT') {
                clearShellCache();
                setUser(null);
                setProfile(null);
                setIsAdmin(false);
            } else if (session?.user) {
                setUser(session.user);
                if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
                    void loadProfile(session.user.id, session.user as unknown as Record<string, unknown>);
                }
            }
        });

        return () => subscription.unsubscribe();
    }, []);

    useEffect(() => {
        setSidebarOpen(false);
    }, [pathname]);

    useEffect(() => {
        if (!sidebarOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setSidebarOpen(false);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [sidebarOpen]);

    /**
     * Navegación más fluida en móvil: prefetch en idle de destinos frecuentes.
     * Muchos links del sidebar están ocultos al inicio y no siempre entran al prefetch automático del viewport.
     */
    useEffect(() => {
        const hotRoutes = [
            '/dashboard',
            '/mensajes',
            '/gomart',
            '/dashboard/notificaciones',
            '/dashboard/perfil',
            '/dashboard/negocios',
            '/dashboard/registro-regalos',
            '/dashboard/recompensas',
            '/live/go',
        ];
        let cancelled = false;
        const run = () => {
            if (cancelled) return;
            for (const href of hotRoutes) {
                router.prefetch(href).catch(() => {
                    /* best effort */
                });
            }
        };
        const ric = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number })
            .requestIdleCallback;
        let idleId: number | null = null;
        let timeoutId: ReturnType<typeof setTimeout> | null = null;
        if (typeof ric === 'function') {
            idleId = ric(run, { timeout: 1600 });
        } else {
            timeoutId = setTimeout(run, 450);
        }
        return () => {
            cancelled = true;
            if (idleId != null && typeof window.cancelIdleCallback === 'function') {
                window.cancelIdleCallback(idleId);
            }
            if (timeoutId) clearTimeout(timeoutId);
        };
    }, [router, user?.id]);

    useEffect(() => {
        if (typeof document === 'undefined') return;
        if (!sidebarOpen) return;
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = prev;
        };
    }, [sidebarOpen]);

    const handleLogout = async () => {
        clearShellCache();
        await supabase.auth.signOut();
        window.location.href = '/';
    };

    useEffect(() => {
        if (!user?.id) return;
        const onProfileSync = (e: Event) => {
            const d = (e as CustomEvent<Record<string, unknown>>).detail;
            if (!d || typeof d.id !== 'string' || d.id !== user.id) return;
            setProfile((p: Record<string, unknown> | null) => {
                const merged = { ...(p || {}), ...d };
                writeShellCache(user as { id: string; email?: string | null }, merged);
                return merged;
            });
        };
        window.addEventListener('gp_profile_updated', onProfileSync as EventListener);
        return () => window.removeEventListener('gp_profile_updated', onProfileSync as EventListener);
    }, [user]);

    const handleAvatarUpload = async (file: File) => {
        if (!user) return;
        setAvatarUploading(true);
        try {
            const { data: session } = await supabase.auth.getSession();
            const token = session.session?.access_token;
            if (!token) throw new Error('No token');

            const form = new FormData();
            form.append('files', file);
            form.append('purpose', 'avatar');

            const res = await fetchWithTimeout('/api/social/upload', {
                method: 'POST',
                headers: { authorization: `Bearer ${token}` },
                body: form,
            });
            const data = await res.json();
            if (res.ok && data.urls?.[0]) {
                const newAvatarUrl = data.urls[0];
                await supabase.from('profiles').update({ avatar_url: newAvatarUrl }).eq('id', user.id);
                setProfile((p: any) => {
                    const newProfile = { ...p, avatar_url: newAvatarUrl };
                    writeShellCache(user as { id: string; email?: string | null }, newProfile);
                    window.dispatchEvent(new CustomEvent('gp_profile_updated', { detail: newProfile }));
                    return newProfile;
                });
            } else {
                alert(data.error || 'Error subiendo foto de perfil');
            }
        } catch (e: any) {
            logClientUiIssue({ eventType: 'ui_shell_avatar_upload_error' });
            alert(e.message || 'Error al subir imagen');
        } finally {
            setAvatarUploading(false);
        }
    };

    const { activeBusinessProfile, refreshProfiles } = useBusinessProfile();

    /** Sincroniza modo empresa en la misma caché del shell que el perfil personal (logo inmediato al recargar). */
    useEffect(() => {
        if (!user?.id || !profile) return;
        const biz = activeBusinessProfile
            ? {
                  id: activeBusinessProfile.id,
                  name: activeBusinessProfile.name,
                  handle: activeBusinessProfile.handle,
                  avatar_url: activeBusinessProfile.avatar_url,
                  avatar_ring_color: activeBusinessProfile.avatar_ring_color ?? null,
              }
            : null;
        writeShellCache(user as { id: string; email?: string | null }, profile as Record<string, unknown>, biz);
    }, [
        user?.id,
        profile,
        activeBusinessProfile?.id,
        activeBusinessProfile?.name,
        activeBusinessProfile?.handle,
        activeBusinessProfile?.avatar_url,
        activeBusinessProfile?.avatar_ring_color,
    ]);

    const handleBusinessAvatarUpload = async (file: File) => {
        if (!activeBusinessProfile?.id) return;
        setBusinessAvatarUploading(true);
        try {
            const { data: session } = await supabase.auth.getSession();
            const token = session.session?.access_token;
            if (!token) throw new Error('Inicia sesión de nuevo');

            const form = new FormData();
            form.append('files', file);
            // No usar purpose=avatar: en /api/social/upload eso escribe en el perfil personal (auth).
            const res = await fetchWithTimeout('/api/social/upload', {
                method: 'POST',
                headers: { authorization: `Bearer ${token}` },
                body: form,
            });
            const data = await res.json();
            if (!res.ok || !data.urls?.[0]) {
                alert(data.error || 'No se pudo subir la imagen');
                return;
            }
            const url = data.urls[0] as string;
            const patch = await fetchWithTimeout(`/api/business-profiles/${activeBusinessProfile.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({ avatar_url: url }),
            });
            const pj = await patch.json();
            if (!patch.ok) {
                alert(pj.error || 'No se pudo guardar el logo del negocio');
                return;
            }
            await refreshProfiles();
        } catch (e: any) {
            logClientUiIssue({ eventType: 'ui_shell_business_avatar_upload_error' });
            alert(e.message || 'Error al subir imagen del negocio');
        } finally {
            setBusinessAvatarUploading(false);
        }
    };

    const isActive = (href: string) => routeIsActive(pathname, href);
    const adminMenuDefaultOpen = isAdminSectionPath(pathname);

    const displayName = profile?.nickname || profile?.full_name || user?.email?.split('@')[0] || 'Usuario';
    const isContentCreator = hasContentCreatorBadge(profile);

    const mobileHeaderName = activeBusinessProfile?.name ?? displayName;
    const mobileHeaderInitial = (mobileHeaderName || '?').trim().charAt(0).toUpperCase() || '?';
    const mobileHeaderAvatarUrl = activeBusinessProfile?.avatar_url ?? profile?.avatar_url ?? null;
    const mobileProfileHref =
        user?.id &&
        (activeBusinessProfile?.handle
            ? `/negocio/${encodeURIComponent(
                  String(activeBusinessProfile.handle).replace(/^@+/, '').trim().toLowerCase()
              )}`
            : `/perfil/${encodeURIComponent(user.id)}`);

    if (typeof window !== 'undefined') {
        (window as any).__gp_is_admin = showAdminInSidebar;
    }

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col">
            <AdminThemeBridge />
            <BusinessActingModeBanner />
            <header className="md:hidden sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-gray-200 shrink-0">
                <div className="flex items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
                    <div className="flex items-center gap-2 min-w-0 sm:gap-3">
                        <button
                            type="button"
                            onClick={() => setSidebarOpen(true)}
                            className="p-2 hover:bg-gray-100 rounded-lg shrink-0"
                            aria-label="Abrir panel de navegación"
                        >
                            <PanelLeft className="w-5 h-5 text-gray-600" strokeWidth={2.25} />
                        </button>
                        <GoPocketLiveLogo size="sm" />
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                        {user?.id ? (
                            <>
                                <NotificationCenterLazy
                                    userId={user.id}
                                    businessProfileId={activeBusinessProfile?.id ?? null}
                                    dropdownAlign="right"
                                    triggerClassName="h-9 w-9 bg-gray-50 ring-gray-200/80 shrink-0"
                                />
                                {mobileProfileHref ? (
                                    <Link
                                        href={mobileProfileHref}
                                        className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full adm-gradient-br text-xs font-bold ring-2 ring-gray-100 shadow-sm touch-manipulation"
                                        aria-label={`Ir al perfil de ${mobileHeaderName}`}
                                    >
                                        {mobileHeaderAvatarUrl ? (
                                            <img src={mobileHeaderAvatarUrl} alt="" className="h-full w-full object-cover" />
                                        ) : (
                                            mobileHeaderInitial
                                        )}
                                    </Link>
                                ) : null}
                            </>
                        ) : (
                            <Link
                                href="/register"
                                className="shrink-0 rounded-full adm-bg-solid px-3 py-1.5 text-xs font-bold shadow-sm transition-colors touch-manipulation"
                            >
                                REGÍSTRATE
                            </Link>
                        )}
                    </div>
                </div>
            </header>

            <div className="flex flex-1 min-h-0">
                <aside className="hidden md:flex flex-col w-[15.5rem] min-w-[15.5rem] max-w-[15.5rem] bg-white border-r border-gray-200 shrink-0 h-[100dvh] max-h-[100dvh] sticky top-0 overflow-hidden z-30">
                    <SidebarContent
                        userId={user?.id || profile?.id}
                        displayName={displayName}
                        nickname={profile?.nickname}
                        avatarUrl={profile?.avatar_url}
                        isContentCreator={isContentCreator}
                        activeBusinessProfile={activeBusinessProfile}
                        showAdminInSidebar={showAdminInSidebar}
                        adminNavGate={adminNavGateProp}
                        adminMenuDefaultOpen={adminMenuDefaultOpen}
                        isActive={isActive}
                        onLogout={handleLogout}
                        onAvatarUpload={handleAvatarUpload}
                        avatarUploading={avatarUploading}
                        onBusinessAvatarUpload={handleBusinessAvatarUpload}
                        businessAvatarUploading={businessAvatarUploading}
                    />
                </aside>

                <main className="flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-hidden bg-[#F0F2F5] scrollbar-discrete">
                    {children}
                    <CameraOBSPanelLazy />
                </main>
            </div>

            {/* Móvil: menú lateral (overlay absoluto + panel con altura al contenido; evita flex+h-full que deja un bloque blanco vacío tapando la lista). */}
            <div
                className={`md:hidden fixed inset-0 z-50 overflow-hidden transition-[visibility] duration-0 ${sidebarOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none'}`}
                role="dialog"
                aria-modal={sidebarOpen}
                aria-hidden={!sidebarOpen}
            >
                <button
                    type="button"
                    className={`absolute inset-0 z-0 border-0 cursor-default bg-black/40 transition-opacity duration-200 ${sidebarOpen ? 'opacity-100' : 'opacity-0'}`}
                    aria-label="Cerrar menú"
                    tabIndex={sidebarOpen ? 0 : -1}
                    onClick={() => setSidebarOpen(false)}
                />
                <aside
                    className={`absolute left-0 top-0 z-10 flex h-[100dvh] max-h-[100dvh] min-h-0 w-[min(100%,17rem)] max-w-[90vw] flex-col overflow-hidden overscroll-y-contain border-r border-gray-200 bg-white shadow-2xl touch-pan-y transition-transform duration-300 ease-out pb-[env(safe-area-inset-bottom,0px)] ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
                >
                    <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between gap-2 border-b border-gray-100 bg-white px-3 py-3 sm:px-4">
                        <GoPocketLiveLogo size="sm" />
                        <div className="flex shrink-0 items-center gap-1">
                            {user?.id ? (
                                <NotificationCenterLazy
                                    userId={user.id}
                                    businessProfileId={activeBusinessProfile?.id ?? null}
                                    dropdownAlign="right"
                                    triggerClassName="h-9 w-9 bg-gray-50 ring-gray-200/80 shrink-0"
                                />
                            ) : null}
                            <button
                                type="button"
                                onClick={() => setSidebarOpen(false)}
                                className="rounded-lg p-2 hover:bg-gray-100"
                                aria-label="Cerrar"
                            >
                                <X className="h-5 w-5 text-gray-500" />
                            </button>
                        </div>
                    </div>
                    <SidebarContent
                        userId={user?.id || profile?.id}
                        displayName={displayName}
                        nickname={profile?.nickname}
                        avatarUrl={profile?.avatar_url}
                        isContentCreator={isContentCreator}
                        activeBusinessProfile={activeBusinessProfile}
                        showAdminInSidebar={showAdminInSidebar}
                        adminNavGate={adminNavGateProp}
                        adminMenuDefaultOpen={adminMenuDefaultOpen}
                        isActive={isActive}
                        onLogout={handleLogout}
                        onNavigate={() => setSidebarOpen(false)}
                        onAvatarUpload={handleAvatarUpload}
                        avatarUploading={avatarUploading}
                        onBusinessAvatarUpload={handleBusinessAvatarUpload}
                        businessAvatarUploading={businessAvatarUploading}
                    />
                </aside>
            </div>
        </div>
    );
}

function DashboardNavAccordion({
    userId,
    isActive,
    onNavigate,
}: {
    userId?: string;
    isActive: (href: string) => boolean;
    onNavigate?: () => void;
}) {
    const pathname = usePathname();
    const suggestedOpenId = useMemo(() => sidebarGroupContainingPath(pathname, userId), [pathname, userId]);
    const [expandedId, setExpandedId] = useState<string>('');

    useEffect(() => {
        setExpandedId(suggestedOpenId);
    }, [suggestedOpenId]);

    const toggle = (id: string) => {
        setExpandedId((prev) => (prev === id ? '' : id));
    };

    return (
        <nav className="shrink-0 px-1.5 py-2 space-y-1 overflow-x-clip" aria-label="Menú del panel">

            {/* Botón "Iniciar Live" — solo visible en exploradores móviles iOS/Android.
                En PC desktop está oculto (md:hidden) porque ahí se usa el Studio completo. */}
            <a
                href="/live/go"
                onClick={onNavigate}
                className="md:hidden flex items-center justify-center gap-2.5 w-full rounded-xl bg-red-600 hover:bg-red-700 active:bg-red-800 text-white font-black text-sm py-3.5 px-4 shadow-lg shadow-red-600/30 transition-colors touch-manipulation mb-2"
            >
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-white animate-pulse" />
                Iniciar Live
            </a>

            {SIDEBAR_GROUPS.map((group) => {
                const open = expandedId === group.id;
                // "Tipos de Lives" (id: eventos) = herramientas de PC.
                // En exploradores móviles (iOS/Android) se ocultan porque
                // esos tipos de live no funcionan sin OBS/escritorio.
                // En PC desktop no cambia nada (md:block lo restaura).
                const mobileHidden = group.id === 'eventos' ? 'hidden md:block' : '';
                return (
                    <div
                        key={group.id}
                        className={`rounded-xl border border-gray-100 bg-white shadow-[0_1px_0_rgba(0,0,0,0.04)] overflow-x-clip ${mobileHidden}`}
                    >
                        <button
                            type="button"
                            onClick={() => toggle(group.id)}
                            className="w-full flex items-center justify-between gap-1.5 px-2 py-2 text-left bg-gray-50/95 hover:bg-gray-100/95 transition-colors"
                            aria-expanded={open}
                        >
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500 truncate">
                                {group.title}
                            </span>
                            <ChevronDown
                                className={`w-4 h-4 shrink-0 text-gray-400 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                                aria-hidden
                            />
                        </button>
                        {open ? (
                            <div className="flex flex-col gap-px py-1 px-1 border-t border-gray-100">
                                {group.items.map((item) => {
                                    const Icon = item.icon;
                                    const resolvedHref = resolveSidebarItemHref(item, userId);
                                    const active = isActive(resolvedHref);
                                    if (item.highlight) {
                                        return (
                                            <Link
                                                key={item.id}
                                                href={resolvedHref}
                                                onClick={onNavigate}
                                                className={[
                                                    'flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-all',
                                                    active
                                                        ? 'adm-gradient-r shadow-sm'
                                                        : 'text-gray-700 hover:bg-gray-50',
                                                ].join(' ')}
                                            >
                                                <Icon className="w-4 h-4 shrink-0" />
                                                <span className="flex-1 min-w-0 truncate">{item.label}</span>
                                                {active ? (
                                                    <ChevronRight className="w-3.5 h-3.5 opacity-90 shrink-0" />
                                                ) : null}
                                            </Link>
                                        );
                                    }
                                    return (
                                        <Link
                                            key={item.id}
                                            href={resolvedHref}
                                            onClick={onNavigate}
                                            className={[
                                                'flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all min-w-0',
                                                active
                                                    ? 'adm-link-active font-semibold'
                                                    : 'text-gray-600 hover:bg-gray-50',
                                            ].join(' ')}
                                        >
                                            <Icon
                                                className={`w-3.5 h-3.5 shrink-0 ${active ? 'adm-icon' : 'text-gray-400'}`}
                                            />
                                            <span className="flex-1 min-w-0 truncate">{item.label}</span>
                                            {active ? (
                                                <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-[var(--admin-p)]" />
                                            ) : null}
                                        </Link>
                                    );
                                })}
                            </div>
                        ) : null}
                    </div>
                );
            })}
        </nav>
    );
}

function SidebarContent({
    userId,
    displayName,
    nickname,
    avatarUrl,
    isContentCreator,
    activeBusinessProfile = null,
    showAdminInSidebar,
    adminNavGate,
    adminMenuDefaultOpen,
    isActive,
    onLogout,
    onNavigate,
    onAvatarUpload,
    avatarUploading,
    onBusinessAvatarUpload,
    businessAvatarUploading = false,
}: {
    userId?: string;
    displayName: string;
    nickname?: string | null;
    avatarUrl?: string | null;
    isContentCreator?: boolean;
    activeBusinessProfile?: BusinessProfile | null;
    showAdminInSidebar: boolean;
    adminNavGate?: PlatformAdminNavGate | null;
    adminMenuDefaultOpen: boolean;
    isActive: (href: string) => boolean;
    onLogout: () => void;
    onNavigate?: () => void;
    onAvatarUpload?: (file: File) => void;
    avatarUploading?: boolean;
    onBusinessAvatarUpload?: (file: File) => void;
    businessAvatarUploading?: boolean;
}) {
    const fileRef = useRef<HTMLInputElement>(null);
    const bp = activeBusinessProfile ?? null;
    const isCompanyShell = Boolean(bp);
    const heroName = isCompanyShell ? bp!.name : displayName;
    const personalHandleSlug = (nickname || displayName.replace(/\s+/g, '').toLowerCase()).replace(/^@+/, '');
    const heroAt = isCompanyShell ? `@${(bp!.handle || '').replace(/^@+/, '')}` : `@${personalHandleSlug}`;
    const heroAvatar = (isCompanyShell ? bp!.avatar_url : avatarUrl) || DEFAULT_AVATAR_IMAGE;
    const heroHref =
        isCompanyShell && bp
            ? `/negocio/${bp.handle.replace(/^@+/, '')}`
            : userId
              ? `/perfil/${encodeURIComponent(userId)}`
              : '#';
    const heroInitial = isCompanyShell ? shellHeroInitialsBusiness(bp!.name) : (displayName.trim().charAt(0).toUpperCase() || '?');
    const showCreatorBadge = !isCompanyShell && isContentCreator;
    const allowPersonalAvatarUpload = Boolean(userId && onAvatarUpload && !isCompanyShell);
    const allowBusinessAvatarUpload = Boolean(isCompanyShell && bp && onBusinessAvatarUpload);
    const avatarBusy = Boolean(avatarUploading || businessAvatarUploading);

    const openHeroFilePicker = () => {
        if (avatarBusy) return;
        if (allowPersonalAvatarUpload || allowBusinessAvatarUpload) fileRef.current?.click();
    };

    const companyShellRingStyle =
        isCompanyShell && bp
            ? getAvatarRingOuterStyle('default', normalizeAvatarRingColor(bp.avatar_ring_color ?? 'pink'))
            : undefined;

    const heroFileInput = (
        <input
            type="file"
            ref={fileRef}
            accept="image/*"
            className="hidden"
            onChange={(e) => {
                const file = e.target.files?.[0];
                if (file && isCompanyShell && onBusinessAvatarUpload) void onBusinessAvatarUpload(file);
                else if (file && onAvatarUpload) void onAvatarUpload(file);
                e.currentTarget.value = '';
            }}
        />
    );

    const heroOverlays = (
        <>
            {(allowPersonalAvatarUpload || allowBusinessAvatarUpload) ? (
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                    <Camera className="w-8 h-8 text-white drop-shadow-md" />
                </div>
            ) : null}
            {avatarBusy && (
                <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                    <Loader2 className="w-8 h-8 text-white animate-spin" />
                </div>
            )}
        </>
    );

    return (
        <div className="flex flex-col h-full min-h-0 flex-1">
            {heroFileInput}
            <div className="hidden md:block p-3 border-b border-gray-100 shrink-0">
                <div className="mb-4 flex items-start justify-between gap-2">
                    <Link href="/" className="block min-w-0" onClick={onNavigate}>
                        <GoPocketLiveLogo size="sm" />
                    </Link>
                    {userId ? (
                        <NotificationCenterLazy
                            userId={userId}
                            businessProfileId={bp?.id ?? null}
                            dropdownAlign="left"
                            triggerClassName="h-9 w-9"
                        />
                    ) : null}
                </div>
                <div className="flex flex-col gap-2">
                    {isCompanyShell && bp && companyShellRingStyle ? (
                        <div
                            onClick={openHeroFilePicker}
                            className={`relative w-full max-h-36 aspect-square flex shrink-0 items-center justify-center shadow-sm group rounded-2xl p-[3px] ${
                                allowBusinessAvatarUpload ? 'cursor-pointer hover:opacity-95' : 'cursor-default'
                            } ${avatarBusy ? 'opacity-50' : ''}`}
                            style={companyShellRingStyle}
                        >
                            <div className="relative w-full h-full min-h-0 rounded-[13px] bg-white p-[2px]">
                                <div
                                    className={`relative w-full h-full rounded-[11px] overflow-hidden flex items-center justify-center ${
                                        heroAvatar
                                            ? ''
                                            : 'adm-gradient-br text-3xl font-black'
                                    }`}
                                >
                                    {heroAvatar ? (
                                        <img src={heroAvatar} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                        heroInitial
                                    )}
                                    {heroOverlays}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div
                            onClick={openHeroFilePicker}
                            className={`relative w-full max-h-36 aspect-square rounded-xl flex shrink-0 items-center justify-center overflow-hidden shadow-sm group ${
                                isCompanyShell
                                    ? `adm-gradient-br text-3xl font-black ${
                                          allowBusinessAvatarUpload ? 'cursor-pointer hover:opacity-95' : 'cursor-default'
                                      }`
                                    : `bg-gradient-to-br from-gray-100 to-gray-200 text-gray-400 text-3xl font-bold ${userId ? 'cursor-pointer hover:opacity-95' : ''}`
                            } ${avatarBusy ? 'opacity-50' : ''}`}
                        >
                            {heroAvatar ? (
                                <img src={heroAvatar} alt="" className="w-full h-full object-cover" />
                            ) : (
                                heroInitial
                            )}
                            {heroOverlays}
                        </div>
                    )}
                    <div className="min-w-0 text-center pb-1">
                        <Link href={heroHref} className="group block" onClick={onNavigate}>
                            <div className="flex items-center justify-center gap-1.5 flex-wrap">
                                <p className="text-lg font-bold text-gray-900 truncate leading-tight group-hover:text-[var(--admin-p)] transition-colors">
                                    {heroName}
                                </p>
                                {showCreatorBadge ? <ContentCreatorBadgeIcon size="md" /> : null}
                            </div>
                            <p className="text-xs text-gray-500 font-medium mt-0.5 group-hover:underline">{heroAt}</p>
                            {isCompanyShell ? (
                                <p className="text-center text-[10px] text-gray-400 font-medium leading-tight mt-0.5">Empresa</p>
                            ) : null}
                        </Link>
                    </div>
                    {/* ProfileSwitcher — cambiar entre perfil personal y empresa */}
                    {userId && (
                        <div className="mt-2">
                            <ProfileSwitcher userAvatar={avatarUrl} userName={displayName} userId={userId} />
                        </div>
                    )}
                </div>
            </div>

            {/* Móvil: identidad + selector de perfil (el switcher solo estaba en md+, por eso no aparecía en iOS/Android) */}
            <div className="md:hidden shrink-0 border-b border-gray-100">
                <div className="flex items-center gap-3 p-3 pb-2">
                    <div
                        role={allowPersonalAvatarUpload || allowBusinessAvatarUpload ? 'button' : undefined}
                        tabIndex={allowPersonalAvatarUpload || allowBusinessAvatarUpload ? 0 : undefined}
                        onClick={openHeroFilePicker}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                openHeroFilePicker();
                            }
                        }}
                        className={`shrink-0 flex items-center justify-center ${
                            isCompanyShell && bp && companyShellRingStyle
                                ? `w-[54px] h-[54px] rounded-2xl p-[3px] ${
                                      allowPersonalAvatarUpload || allowBusinessAvatarUpload
                                          ? 'cursor-pointer active:opacity-90'
                                          : ''
                                  } ${avatarBusy ? 'opacity-60' : ''}`
                                : `w-12 h-12 rounded-xl overflow-hidden ${
                                      isCompanyShell
                                          ? 'adm-gradient-br'
                                          : 'bg-gray-200 text-gray-500'
                                  } ${allowPersonalAvatarUpload || allowBusinessAvatarUpload ? 'cursor-pointer active:opacity-90' : ''} ${
                                      avatarBusy ? 'opacity-60' : ''
                                  }`
                        } text-sm font-black`}
                        style={isCompanyShell && bp && companyShellRingStyle ? companyShellRingStyle : undefined}
                    >
                    {isCompanyShell && bp && companyShellRingStyle ? (
                        <div className="w-full h-full rounded-[11px] bg-white p-[2px]">
                            <div
                                className={`w-full h-full rounded-[9px] overflow-hidden flex items-center justify-center ${
                                    heroAvatar ? '' : 'adm-gradient-br'
                                }`}
                            >
                                {heroAvatar ? (
                                    <img src={heroAvatar} alt="" className="w-full h-full object-cover" />
                                ) : (
                                    <span className="flex items-center justify-center w-full h-full">{heroInitial}</span>
                                )}
                            </div>
                        </div>
                    ) : heroAvatar ? (
                        <img src={heroAvatar} alt="" className="w-full h-full object-cover" />
                    ) : (
                        <span className="flex items-center justify-center w-full h-full">{heroInitial}</span>
                    )}
                    </div>
                    <div className="min-w-0 flex-1">
                        <Link
                            href={heroHref}
                            onClick={onNavigate}
                            className="font-bold text-sm text-gray-900 truncate flex items-center gap-1.5"
                        >
                            <span className="truncate">{heroName}</span>
                            {showCreatorBadge ? <ContentCreatorBadgeIcon /> : null}
                        </Link>
                        <p className="text-xs text-gray-500 truncate">{heroAt}</p>
                        {isCompanyShell ? <p className="text-[10px] text-gray-400 font-medium leading-tight">Empresa</p> : null}
                    </div>
                </div>
                {userId ? (
                    <div className="px-3 pb-3 w-full min-w-0">
                        <ProfileSwitcher userAvatar={avatarUrl} userName={displayName} userId={userId} />
                    </div>
                ) : null}
            </div>

            {/* Una sola columna con scroll: evita huecos en blanco entre bloques y tapa menús */}
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-y-contain scrollbar-hide">
                <DashboardNavAccordion userId={userId} isActive={isActive} onNavigate={onNavigate} />

                <div className="shrink-0">
                    <DashboardCommunitiesRail />
                </div>

                <div className="shrink-0">
                    <MessagesSidebarRail />
                </div>

                <div className="shrink-0 border-t border-gray-100 bg-white px-2 pb-2 pt-2">
                    <p className="px-1 pb-1.5 text-[9px] font-extrabold uppercase tracking-widest text-gray-400">Publicidad</p>
                    <LiveSidebarAdLazy fetchContext="shell" columnSlots={1} className="border border-gray-100 shadow-sm" />
                </div>

                {showAdminInSidebar && (
                    <div className="shrink-0 px-2 pt-2 pb-1.5 border-t border-gray-100 bg-white overflow-visible">
                        <div className="px-1 pb-1.5">
                            <span className="text-[9px] font-extrabold uppercase tracking-widest text-gray-400">Admin</span>
                        </div>
                        <AdminCollapsibleMenuLazy
                            defaultOpen={adminMenuDefaultOpen}
                            onNavigate={onNavigate}
                            navGate={adminNavGate}
                        />
                    </div>
                )}
            </div>

            <div className="border-t border-gray-100 shrink-0 bg-white p-2">
                <button
                    type="button"
                    onClick={onLogout}
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-gray-500 hover:bg-red-50 hover:text-red-600 transition-all mt-0.5 text-left"
                >
                    <LogOut className="w-4.5 h-4.5 shrink-0" />
                    <span>Cerrar sesión</span>
                </button>
            </div>
        </div>
    );
}
