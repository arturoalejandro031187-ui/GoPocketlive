/**
 * Misma estructura que `SIDEBAR_GROUPS` en `components/layout/AppShell.tsx`,
 * serializada para el menú lateral nativo (iconos Ionicons por nombre).
 */
export const SIDEBAR_HREF_MY_PUBLIC_PROFILE = '__MY_PUBLIC_PROFILE__';

export type ShellNavItem = {
  id: string;
  label: string;
  href: string;
  /** Nombre de glifo Ionicons (outline donde aplique). */
  icon: string;
};

export type ShellNavGroup = {
  id: string;
  title: string;
  items: ShellNavItem[];
};

export const MOBILE_SHELL_NAV_GROUPS: ShellNavGroup[] = [
  {
    id: 'principal',
    title: 'Principal',
    items: [
      { id: 'inicio', label: 'Inicio', href: '/', icon: 'home-outline' },
      { id: 'registro-regalos', label: 'Registro de Regalos', href: '/dashboard/registro-regalos', icon: 'gift-outline' },
      { id: 'feed', label: 'Feed Social', href: '/dashboard', icon: 'newspaper-outline' },
      { id: 'gomart', label: 'GoMart', href: '/gomart', icon: 'storefront-outline' },
      { id: 'perfil-publico', label: 'Perfil público', href: SIDEBAR_HREF_MY_PUBLIC_PROFILE, icon: 'person-circle-outline' },
      { id: 'mensajes', label: 'Mensajes', href: '/mensajes', icon: 'mail-outline' },
      { id: 'crear-comunidad', label: 'Crear comunidad', href: '/dashboard/comunidades/crear', icon: 'people-outline' },
      { id: 'admin-comunidades', label: 'Mis comunidades', href: '/dashboard/comunidades', icon: 'shield-outline' },
      { id: 'empresas', label: 'Mis Empresas', href: '/dashboard/negocios', icon: 'business-outline' },
    ],
  },
  {
    id: 'gestion',
    title: 'Gestión',
    items: [
      { id: 'tienda-emojis', label: 'Tienda de Emojis', href: '/dashboard/tienda-emojis', icon: 'happy-outline' },
      { id: 'tienda-lives', label: 'Tienda de Lives', href: '/dashboard/tienda-lives', icon: 'storefront-outline' },
      { id: 'almacen-videos', label: 'Almacén de vídeos (R2)', href: '/dashboard/almacen-videos', icon: 'hardware-chip-outline' },
      { id: 'canal-videos', label: 'Canal de videos', href: '/dashboard/canal-videos', icon: 'tv-outline' },
      { id: 'mis-canales', label: 'Mis canales (×6)', href: '/dashboard/mis-canales', icon: 'albums-outline' },
      { id: 'fotos', label: 'Fotos', href: '/dashboard/fotos', icon: 'images-outline' },
    ],
  },
  {
    id: 'eventos',
    title: 'Tipos de Lives',
    items: [
      { id: 'venta-live', label: 'Venta Live', href: '/dashboard/venta-live', icon: 'cart-outline' },
      { id: 'masterclass', label: 'Masterclass', href: '/dashboard/masterclass', icon: 'school-outline' },
      { id: 'servicio', label: 'Servicio', href: '/dashboard/servicio', icon: 'briefcase-outline' },
      { id: 'podcast', label: 'Podcast / Radio', href: '/dashboard/podcast', icon: 'mic-outline' },
      { id: 'conciertos', label: 'Concierto / Evento', href: '/dashboard/conciertos', icon: 'musical-notes-outline' },
      { id: 'rifa', label: 'Rifa / Sorteo', href: '/dashboard/rifa', icon: 'ticket-outline' },
      { id: 'beneficencia', label: 'Beneficencia', href: '/dashboard/beneficencia', icon: 'heart-outline' },
      { id: 'streamer', label: 'Streamer', href: '/dashboard/streamer', icon: 'game-controller-outline' },
      { id: 'despacho', label: '21 Black', href: '/dashboard/despacho', icon: 'diamond-outline' },
    ],
  },
  {
    id: 'finanzas',
    title: 'Finanzas',
    items: [
      { id: 'pagos', label: 'Tienda GoCoins', href: '/dashboard/pagos', icon: 'card-outline' },
      { id: 'monedero', label: 'Pagos liberados', href: '/dashboard/monedero', icon: 'cash-outline' },
    ],
  },
    {
        id: 'cuenta',
        title: 'Mi cuenta',
        items: [
            { id: 'perfil', label: 'Perfil', href: '/dashboard/perfil', icon: 'person-outline' },
            { id: 'recompensas', label: 'Programa de recompensas', href: '/dashboard/recompensas', icon: 'trophy-outline' },
            { id: 'notificaciones', label: 'Avisos y push', href: '/dashboard/notificaciones', icon: 'notifications-outline' },
            { id: 'publicidad', label: 'Publicidad', href: '/dashboard/publicidad', icon: 'megaphone-outline' },
        ],
    },
  {
    id: 'soporte',
    title: 'Soporte',
    items: [{ id: 'ayuda', label: 'Ayuda', href: '/dashboard/ayuda', icon: 'help-circle-outline' }],
  },
];
