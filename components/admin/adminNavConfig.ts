import type { LucideIcon } from 'lucide-react';
import { LayoutDashboard, Shield, Percent, Radio, Wallet, Megaphone, ShieldAlert, Store, Users } from 'lucide-react';

export type AdminNavEntry = {
    href: string;
    label: string;
    description: string;
    Icon: LucideIcon;
};

/**
 * Todas las entradas del panel de administración de la app Live (plataforma).
 * La administración de una comunidad concreta sigue en /comunidad/[id]/admin.
 */
export const ADMIN_PLATFORM_NAV: AdminNavEntry[] = [
    {
        href: '/dashboard/admin',
        label: 'Inicio del panel',
        description: 'Resumen y acceso al menú de administración',
        Icon: LayoutDashboard,
    },
    {
        href: '/dashboard/admin/usuarios',
        label: 'Usuarios y GoCoins',
        description: 'Listado, seguidores, sanciones, saldo GoCoins y compras',
        Icon: Users,
    },
    {
        href: '/dashboard/admin/verificaciones',
        label: 'Verificaciones y creadores',
        description: 'INE, insignias, solicitudes y tasas IVA/ISR',
        Icon: Shield,
    },
    {
        href: '/dashboard/admin/monetizacion',
        label: 'Monetización',
        description: 'Comisión de plataforma y tesorería',
        Icon: Percent,
    },
    {
        href: '/dashboard/admin/lives',
        label: 'Admin Lives',
        description: 'Sesiones en vivo y supervisión operativa',
        Icon: Radio,
    },
    {
        href: '/dashboard/admin/tienda-digital',
        label: 'Tienda Digital (Skins)',
        description: 'Administra marcos, emojis y animaciones globales',
        Icon: Store,
    },
    {
        href: '/dashboard/monedero',
        label: 'Monedero y cuenta maestra',
        description: 'Saldo, liberaciones y vista de administrador',
        Icon: Wallet,
    },
    {
        href: '/dashboard/admin/publicidad',
        label: 'Publicidad',
        description: 'Campañas, aprobación, reportes y modelo de cobro',
        Icon: Megaphone,
    },
    {
        href: '/dashboard/admin/moderacion',
        label: 'Moderación de contenido',
        description: 'Publicaciones denunciadas, eliminar y descartar reportes',
        Icon: ShieldAlert,
    },
];

export function isAdminSectionPath(pathname: string | null): boolean {
    if (!pathname) return false;
    if (pathname.startsWith('/dashboard/admin')) return true;
    if (pathname === '/dashboard/monedero') return true;
    return false;
}
