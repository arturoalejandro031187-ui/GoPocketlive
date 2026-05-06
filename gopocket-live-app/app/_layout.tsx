import 'react-native-url-polyfill/auto';
import { useCallback, useEffect, useRef } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { View, ActivityIndicator, Text, StyleSheet } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Linking from 'expo-linking';
import { supabase } from '@/lib/supabase';
import { hasProfileRecord, useAuthStore } from '@/lib/store/authStore';
import {
  registerForPushNotifications,
  handleNotificationTap,
  syncNotificationBadge,
} from '@/lib/notifications';
import { normalizeIncomingLink, navigateFromResolvedLink } from '@/lib/liveSiteLinks';

const PINK = '#E91E63';
const HEADER = {
  headerStyle: { backgroundColor: '#fff' },
  headerTintColor: PINK,
  headerBackTitle: 'Atrás',
};

// ── Auth redirect ─────────────────────────────────────────────────────────────
function AuthRedirect() {
  const { session, loading, profile } = useAuthStore();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    const inAuth = segments[0] === '(auth)';
    const inCompleteProfile = segments[0] === '(auth)' && segments[1] === 'complete-profile';
    if (!session && !inAuth) {
      router.replace('/(auth)/login');
      return;
    }
    if (!session) return;

    const hasRecord = hasProfileRecord(profile);
    if (!hasRecord && !inCompleteProfile) {
      router.replace('/(auth)/complete-profile');
      return;
    }
    if (hasRecord && inAuth) {
      router.replace('/(tabs)');
    }
  }, [session, loading, profile, segments, router]);

  return null;
}

/** Enlaces https del sitio live (y `gopocket-live://`) → pantallas nativas o navegador in-app. */
function LiveDeepLinkBootstrap() {
  const loading = useAuthStore(s => s.loading);
  const session = useAuthStore(s => s.session);
  const loadingRef = useRef(loading);
  const sessionRef = useRef(session);
  loadingRef.current = loading;
  sessionRef.current = session;
  const pending = useRef<string | null>(null);

  const tryConsume = useCallback(() => {
    if (loadingRef.current) return;
    if (!sessionRef.current) return;
    const raw = pending.current;
    if (!raw) return;
    pending.current = null;
    navigateFromResolvedLink(raw);
  }, []);

  useEffect(() => {
    const sub = Linking.addEventListener('url', ({ url }) => {
      pending.current = normalizeIncomingLink(url);
      tryConsume();
    });
    void Linking.getInitialURL().then((url) => {
      if (url) {
        pending.current = normalizeIncomingLink(url);
        tryConsume();
      }
    });
    return () => sub.remove();
  }, [tryConsume]);

  useEffect(() => {
    tryConsume();
  }, [loading, session, tryConsume]);

  return null;
}

// ── Root Layout ───────────────────────────────────────────────────────────────
export default function RootLayout() {
  const { setSession, loadProfile, setLoading, loading, session } = useAuthStore();
  const notifResponseListener = useRef<Notifications.EventSubscription | null>(null);
  const notifReceivedListener = useRef<Notifications.EventSubscription | null>(null);

  // ── Auth init with 5s timeout guard ──────────────────────────────────────
  useEffect(() => {
    let didFinish = false;

    // Safety: always resolve loading after 5 seconds max
    const timeout = setTimeout(() => {
      if (!didFinish) {
        console.warn('[Auth] Session timeout — forcing loading=false');
        setLoading(false);
      }
    }, 5000);

    supabase.auth.getSession()
      .then(({ data: { session } }) => {
        setSession(session);
        if (session?.user) {
          return loadProfile(session.user.id).finally(() => {
            didFinish = true;
            clearTimeout(timeout);
            setLoading(false);
          });
        } else {
          didFinish = true;
          clearTimeout(timeout);
          setLoading(false);
        }
      })
      .catch(() => {
        didFinish = true;
        clearTimeout(timeout);
        setLoading(false);
      });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setSession(session);
        if (session?.user) loadProfile(session.user.id);
      }
    );

    return () => {
      clearTimeout(timeout);
      subscription.unsubscribe();
    };
  }, []);

  // ── Push notifications (after auth) ──────────────────────────────────────
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) return;

    registerForPushNotifications(userId).catch(console.warn);
    syncNotificationBadge(userId).catch(console.warn);

    notifReceivedListener.current = Notifications.addNotificationReceivedListener(() => {
      syncNotificationBadge(userId).catch(console.warn);
    });
    notifResponseListener.current = Notifications.addNotificationResponseReceivedListener(handleNotificationTap);

    return () => {
      notifReceivedListener.current?.remove();
      notifResponseListener.current?.remove();
    };
  }, [session?.user?.id]);

  useEffect(() => {
    Notifications.getLastNotificationResponseAsync().then(response => {
      if (response && session?.user) handleNotificationTap(response);
    });
  }, [session?.user?.id]);

  // ── Loading screen while auth resolves ───────────────────────────────────
  if (loading) {
    return (
      <View style={s.loadingScreen}>
        <StatusBar style="dark" />
        <View style={s.logoCircle}>
          <Text style={s.logoText}>GP</Text>
        </View>
        <ActivityIndicator color={PINK} size="large" style={{ marginTop: 24 }} />
        <Text style={s.loadingText}>GoPocket Live</Text>
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="dark" backgroundColor="#fff" />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="evento/[id]"    options={{ headerShown: true, title: 'Evento',      ...HEADER }} />
          <Stack.Screen name="perfil/[id]"    options={{ headerShown: true, title: 'Perfil',      ...HEADER }} />
          <Stack.Screen name="comunidad/[id]" options={{ headerShown: true, title: 'Comunidad',   ...HEADER }} />
          <Stack.Screen name="post/[id]"      options={{ headerShown: true, title: 'Publicación', ...HEADER }} />
          <Stack.Screen name="mi-cuenta/monedero"       options={{ headerShown: true, title: 'Monedero',       ...HEADER }} />
          <Stack.Screen name="mi-cuenta/notificaciones" options={{ headerShown: true, title: 'Notificaciones', ...HEADER }} />
          <Stack.Screen name="mi-cuenta/ventas"         options={{ headerShown: true, title: 'Mis ventas',     ...HEADER }} />
          <Stack.Screen name="mi-cuenta/carrito"        options={{ headerShown: true, title: 'Carrito',        ...HEADER }} />
          <Stack.Screen name="mi-cuenta/pagos"          options={{ headerShown: true, title: 'Pagos',          ...HEADER }} />
          <Stack.Screen name="mi-cuenta/recompensas"    options={{ headerShown: true, title: 'Recompensas',    ...HEADER }} />
          <Stack.Screen name="mi-cuenta/canales"        options={{ headerShown: true, title: 'Mis canales',    ...HEADER }} />
        </Stack>
        <LiveDeepLinkBootstrap />
        <AuthRedirect />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const s = StyleSheet.create({
  loadingScreen: {
    flex: 1, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
  },
  logoCircle: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: PINK, alignItems: 'center', justifyContent: 'center',
    shadowColor: PINK, shadowOpacity: 0.4, shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 }, elevation: 8,
  },
  logoText: { color: '#fff', fontSize: 26, fontWeight: '900', letterSpacing: 1 },
  loadingText: {
    marginTop: 12, fontSize: 14, fontWeight: '600', color: '#9ca3af',
  },
});
