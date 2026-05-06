import type { LucideIcon } from 'lucide-react';
import {
    LayoutDashboard,
    Shield,
    Percent,
    Radio,
    Wallet,
    Megaphone,
    ShieldAlert,
    Store,
    Users,
    Smartphone,
    BarChart3,
    Trophy,
    Palette,
    Bot,
    UserCog,
} from 'lucide-react';

export type AdminNavEntry = {
    href: string;
    label: string;
    description: string;
    Icon: LucideIcon;
    /** Clave estable para permisos de empleados (`live_staff_menu_permissions.menu_key`). */
    menuKey: string;
    /** Solo dueños de plataforma / gestión de equipo (no solo permisos parciales). */
    requiresStaffManager?: boolean;
};

/**
 * Todas las entradas del panel de administración de la app Live (plataforma).
 * La administración de una comunidad concreta sigue en /comunidad/[id]/admin.
 */
export const ADMIN_PLATFORM_NAV: AdminNavEntry[] = [
    {
        href: '/dashboard/admin/equipo',
        label: 'Equipo y permisos',
        description: 'Asigna qué secciones del admin puede ver cada empleado',
        Icon: UserCog,
        menuKey: 'admin_equipo',
        requiresStaffManager: true,
    },
    {
        href: '/dashboard/admin',
        label: 'Inicio del panel',
        description: 'Resumen y acceso al menú de administración',
        Icon: LayoutDashboard,
        menuKey: 'admin_home',
    },
    {
        href: '/dashboard/admin/publicar-bots',
        label: 'Publicar como Bot',
        description: 'Sube fotos, videos o posts en nombre de cuentas secundarias',
        Icon: Bot,
        menuKey: 'admin_publicar_bots',
    },
    {
        href: '/dashboard/admin/apariencia',
        label: 'Apariencia del panel',
        description: 'Color de acento unificado (botones, textos y sombras del admin)',
        Icon: Palette,
        menuKey: 'admin_apariencia',
    },
    {
        href: '/dashboard/admin/usuarios',
        label: 'Usuarios y GoCoins',
        description: 'Listado, seguidores, sanciones, saldo GoCoins y compras',
        Icon: Users,
        menuKey: 'admin_usuarios',
    },
    {
        href: '/dashboard/admin/verificaciones',
        label: 'Verificaciones y creadores',
        description: 'INE, insignias, solicitudes y tasas IVA/ISR',
        Icon: Shield,
        menuKey: 'admin_verificaciones',
    },
    {
        href: '/dashboard/admin/monetizacion',
        label: 'Monetización',
        description: 'Comisión de plataforma y tesorería',
        Icon: Percent,
        menuKey: 'admin_monetizacion',
    },
    {
        href: '/dashboard/admin/lives',
        label: 'Admin Lives',
        description: 'Sesiones en vivo y supervisión operativa',
        Icon: Radio,
        menuKey: 'admin_lives',
    },
    {
        href: '/dashboard/admin/tienda-digital',
        label: 'Tienda Digital (Skins)',
        description: 'Administra marcos, emojis y animaciones globales',
        Icon: Store,
        menuKey: 'admin_tienda_digital',
    },
    {
        href: '/dashboard/admin/apps-movil',
        label: 'Apps móvil (APK)',
        description: 'Sube el APK Android y gestiona versiones para descarga y actualizaciones',
        Icon: Smartphone,
        menuKey: 'admin_apps_movil',
    },
    {
        href: '/dashboard/admin/analitica',
        label: 'Analítica web',
        description: 'Entradas, origen social, vistas de posts y navegación de invitados',
        Icon: BarChart3,
        menuKey: 'admin_analitica',
    },
    {
        href: '/dashboard/admin/recompensas',
        label: 'Programa de recompensas',
        description: 'Participantes, puntos y códigos de referido',
        Icon: Trophy,
        menuKey: 'admin_recompensas',
    },
    {
        href: '/dashboard/monedero',
        label: 'Monedero y cuenta maestra',
        description: 'Saldo, liberaciones y vista de administrador',
        Icon: Wallet,
        menuKey: 'admin_monedero',
    },
    {
        href: '/dashboard/admin/publicidad',
        label: 'Publicidad',
        description: 'Campañas, aprobación, reportes y modelo de cobro',
        Icon: Megaphone,
        menuKey: 'admin_publicidad',
    },
    {
        href: '/dashboard/admin/moderacion',
        label: 'Moderación de contenido',
        description: 'Publicaciones denunciadas, eliminar y descartar reportes',
        Icon: ShieldAlert,
        menuKey: 'admin_moderacion',
    },
];

/** Resuelve la clave de menú para una ruta del panel (null = no es sección con permiso explícito). */
export function adminMenuKeyForPathname(pathname: string | null): string | null {
    if (!pathname) return null;
    const sorted = [...ADMIN_PLATFORM_NAV].sort((a, b) => b.href.length - a.href.length);
    for (const e of sorted) {
        if (pathname === e.href || pathname.startsWith(`${e.href}/`)) return e.menuKey;
    }
    return null;
}

export function isAdminSectionPath(pathname: string | null): boolean {
    if (!pathname) return false;
    if (pathname.startsWith('/dashboard/admin')) return true;
    if (pathname === '/dashboard/monedero') return true;
    return false;
}

/** Estado de acceso al menú admin (cliente y filtrado de enlaces). */
export type PlatformAdminNavGate = {
    hasFullPlatformAdmin: boolean;
    staffMenuKeys: string[];
    canManageStaff: boolean;
    isGlobalAdmin: boolean;
};

/**
 * Entradas visibles del menú según rol: admins completos ven todo (excepto Equipo sin `canManageStaff`);
 * empleados solo ven `admin_home` + claves en `staffMenuKeys`.
 */
export function visibleAdminNavEntries(gate: PlatformAdminNavGate | null | undefined): AdminNavEntry[] {
    if (gate === undefined) return ADMIN_PLATFORM_NAV;
    if (gate === null) return [];
    if (gate.hasFullPlatformAdmin) {
        return ADMIN_PLATFORM_NAV.filter((e) => !e.requiresStaffManager || gate.canManageStaff);
    }
    const keys = new Set(gate.staffMenuKeys);
    keys.add('admin_home');
    return ADMIN_PLATFORM_NAV.filter(
        (e) =>
            (!e.requiresStaffManager || (e.requiresStaffManager && gate.canManageStaff)) && keys.has(e.menuKey),
    );
}

/** Si la ruta actual está permitida para el gate (rutas bajo admin o monedero). */
export function isPathAllowedForAdminGate(pathname: string | null, gate: PlatformAdminNavGate | null): boolean {
    if (!pathname || !gate) return true;
    const entries = visibleAdminNavEntries(gate);
    return entries.some((e) => {
        if (pathname === e.href) return true;
        // "Inicio del panel" es /dashboard/admin: NO usar prefijo o /dashboard/admin/equipo parecería permitido.
        if (e.href === '/dashboard/admin') return false;
        return pathname.startsWith(`${e.href}/`);
    });
}
