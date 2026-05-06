import 'react-native-url-polyfill/auto';
import { useEffect, useRef, useState } from 'react';
import { Slot, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { registerForPushNotifications } from '@/lib/notifications';
import { AuthContext } from '@/lib/authContext';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Platform } from 'react-native';

export default function RootLayout() {
    const [session, setSession] = useState<Session | null>(null);
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const router = useRouter();
    const segments = useSegments();
    const notifListener = useRef<Notifications.EventSubscription>();
    const responseListener = useRef<Notifications.EventSubscription>();

    // ── Auth bootstrap ───────────────────────────────────────────────────────
    useEffect(() => {
        supabase.auth.getSession().then(({ data: { session } }) => {
            setSession(session);
            setUser(session?.user ?? null);
            setLoading(false);
        });

        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            setSession(session);
            setUser(session?.user ?? null);
        });

        return () => subscription.unsubscribe();
    }, []);

    // ── Route protection ─────────────────────────────────────────────────────
    useEffect(() => {
        if (loading) return;
        const inAuthGroup = segments[0] === '(auth)' || segments[0] === 'auth';
        
        if (!session && !inAuthGroup) {
            router.replace('/(auth)/login');
        } else if (session && inAuthGroup) {
            router.replace('/(app)/conversations');
        }
    }, [session, loading, segments]);

    // ── Push notifications (native only) ────────────────────────────────────
    useEffect(() => {
        if (!user || Platform.OS === 'web') return;

        registerForPushNotifications(user.id).then(token => {
            console.log('[push] Token registered:', token ?? 'FAILED - no token');
        });

        notifListener.current = Notifications.addNotificationReceivedListener(() => {});

        responseListener.current = Notifications.addNotificationResponseReceivedListener((response) => {
            const conversationId = response.notification.request.content.data?.conversationId as string | undefined;
            if (conversationId) {
                // Navigate to the chat when user taps the notification
                router.push({ pathname: '/(app)/chat/[id]', params: { id: conversationId, peerName: 'Mensaje', peerAvatar: '' } } as any);
            }
        });

        return () => {
            notifListener.current?.remove();
            responseListener.current?.remove();
        };
    }, [user]);

    // ── Auth methods ─────────────────────────────────────────────────────────
    const signIn = async (email: string, password: string) => {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        return { error: error?.message ?? null };
    };

    const signOut = async () => {
        if (user && Platform.OS !== 'web') {
            // Delete token from BOTH databases (token could be in either one)
            await Promise.allSettled([
                supabase.from('push_tokens').delete().eq('user_id', user.id),
                import('@/lib/supabase').then(({ supabaseLive }) =>
                    supabaseLive.from('push_tokens').delete().eq('user_id', user.id)
                ),
            ]);
        }
        await supabase.auth.signOut();
    };

    if (loading) return null;

    return (
        <GestureHandlerRootView style={{ flex: 1 }}>
            <SafeAreaProvider>
                <AuthContext.Provider value={{ session, user, loading, signIn, signOut }}>
                    <StatusBar style="light" />
                    <Slot />
                </AuthContext.Provider>
            </SafeAreaProvider>
        </GestureHandlerRootView>
    );
}
