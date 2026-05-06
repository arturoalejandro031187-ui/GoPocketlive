import * as WebBrowser from 'expo-web-browser';
import type { Router } from 'expo-router';
import { getLiveSiteOrigin } from '@/lib/liveSiteLinks';
import { SIDEBAR_HREF_MY_PUBLIC_PROFILE } from '@/lib/shellNavGroups';

function siteBase(): string {
  return getLiveSiteOrigin().replace(/\/+$/, '');
}

export type ResolvedNav = { kind: 'native'; path: string } | { kind: 'web'; url: string };

/**
 * Misma lógica que el menú lateral web (`AppShell` / `MobileShellDrawer`):
 * rutas con pantalla nativa → `expo-router`; el resto → sitio live en el navegador integrado.
 */
export function resolveSidebarHref(href: string, userId: string | null): ResolvedNav {
  const base = siteBase();
  if (href === SIDEBAR_HREF_MY_PUBLIC_PROFILE) {
    if (!userId) return { kind: 'web', url: `${base}/login` };
    return { kind: 'native', path: `/perfil/${encodeURIComponent(userId)}` };
  }
  if (href === '/' || href === '/dashboard') {
    return { kind: 'native', path: '/(tabs)' };
  }
  if (href.startsWith('/perfil/')) return { kind: 'native', path: href };
  if (href.startsWith('/comunidad/')) return { kind: 'native', path: href };
  if (href.startsWith('/evento/')) return { kind: 'native', path: href };
  if (href === '/dashboard/pagos') return { kind: 'native', path: '/mi-cuenta/pagos' };
  if (href === '/dashboard/monedero') return { kind: 'native', path: '/mi-cuenta/monedero' };
  if (href === '/dashboard/perfil') return { kind: 'native', path: '/(tabs)/perfil' };
  if (href === '/dashboard/notificaciones') return { kind: 'native', path: '/mi-cuenta/notificaciones' };
  if (href === '/dashboard/recompensas') return { kind: 'native', path: '/mi-cuenta/recompensas' };
  if (href === '/dashboard/carrito') return { kind: 'native', path: '/mi-cuenta/carrito' };
  if (href === '/dashboard/ventas') return { kind: 'native', path: '/mi-cuenta/ventas' };
  const path = href.startsWith('/') ? href : `/${href}`;
  return { kind: 'web', url: `${base}${path}` };
}

export async function followSidebarHref(
  router: Router,
  href: string,
  userId: string | null,
  options?: { onBeforeNavigate?: () => void }
): Promise<void> {
  options?.onBeforeNavigate?.();
  const t = resolveSidebarHref(href, userId);
  if (t.kind === 'native') {
    router.push(t.path as any);
    return;
  }
  await WebBrowser.openBrowserAsync(t.url);
}

/** Abre una ruta en el sitio (p. ej. `/` para el home con composer como en web móvil). */
export async function openLiveWebPath(path: string): Promise<void> {
  const base = siteBase();
  const p = path.startsWith('/') ? path : `/${path}`;
  await WebBrowser.openBrowserAsync(`${base}${p}`);
}
