import { Tabs, usePathname, useRouter } from 'expo-router';
import { View, Text, StyleSheet, Platform, Pressable } from 'react-native';
import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { supabase, supabaseLive } from '@/lib/supabase';
import { useAuth } from '@/lib/authContext';
import { sendPresenceHeartbeat } from '@/lib/api';
import { setBadgeCount } from '@/lib/notifications';

const PINK = '#E91E63';

// ── Tab definitions ───────────────────────────────────────────────────────────
const TABS = [
    { name: 'conversations', route: '/(app)/conversations', icon: 'chatbubbles' as const },
    { name: 'stories',       route: '/(app)/stories',       icon: 'aperture' as const },
    { name: 'notifications', route: '/(app)/notifications', icon: 'notifications' as const },
    { name: 'settings',      route: '/(app)/settings',      icon: 'settings' as const },
];

// ── Facebook-style header with tabs in it ────────────────────────────────────
function MessengerHeader({ unreadCount }: { unreadCount: number }) {
    const router = useRouter();
    const pathname = usePathname();

    const activeTab = TABS.find(t => pathname.includes(t.name))?.name ?? 'conversations';

    return (
        <View style={hStyles.wrapper}>
            {/* Row 1: Brand name */}
            <View style={hStyles.titleRow}>
                <Text style={hStyles.title}>
                    <Text style={hStyles.go}>Go</Text>
                    <Text style={hStyles.pocket}>Pocket</Text>
                    <Text style={hStyles.live}>Live</Text>
                </Text>
            </View>

            {/* Row 2: Tab icons with pink underline indicator */}
            <View style={hStyles.tabRow}>
                {TABS.map(tab => {
                    const isFocused = activeTab === tab.name;
                    const isNotif = tab.name === 'notifications';
                    return (
                        <Pressable
                            key={tab.name}
                            onPress={() => router.replace(tab.route as any)}
                            style={hStyles.tabItem}
                            android_ripple={{ color: '#f5e6ec', radius: 30, borderless: true }}
                        >
                            <View style={hStyles.iconWrap}>
                                <Ionicons
                                    name={isFocused ? tab.icon : `${tab.icon}-outline` as any}
                                    size={26}
                                    color={isFocused ? PINK : '#8e8e93'}
                                />
                                {isNotif && unreadCount > 0 && (
                                    <View style={hStyles.badge}>
                                        <Text style={hStyles.badgeText}>
                                            {unreadCount > 99 ? '99+' : unreadCount}
                                        </Text>
                                    </View>
                                )}
                            </View>
                            {/* Pink underline on active tab */}
                            {isFocused && <View style={hStyles.indicator} />}
                        </Pressable>
                    );
                })}
            </View>
        </View>
    );
}

const hStyles = StyleSheet.create({
    wrapper: {
        backgroundColor: '#fff',
        borderBottomWidth: 1,
        borderBottomColor: '#ebebeb',
        elevation: 4,
        shadowColor: '#000',
        shadowOpacity: 0.06,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 3 },
        paddingTop: Platform.OS === 'android' ? 36 : 0,
    },
    titleRow: {
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: 4,
    },
    title: { fontSize: 22, letterSpacing: -0.5 },
    go:     { fontWeight: '900', color: '#1a1a1a' },
    pocket: { fontWeight: '900', color: PINK },
    live:   { fontWeight: '900', color: '#1a1a1a' },
    tabRow: {
        flexDirection: 'row',
    },
    tabItem: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 8,
        position: 'relative',
    },
    iconWrap: {
        width: 32,
        height: 32,
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
    },
    badge: {
        position: 'absolute',
        top: -4,
        right: -8,
        backgroundColor: PINK,
        borderRadius: 9,
        minWidth: 18,
        height: 18,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 4,
        borderWidth: 2,
        borderColor: '#fff',
    },
    badgeText: { color: '#fff', fontSize: 9, fontWeight: '900' },
    indicator: {
        position: 'absolute',
        bottom: 0,
        left: '10%',
        right: '10%',
        height: 3,
        backgroundColor: PINK,
        borderRadius: 2,
    },
});

// ── Root layout ───────────────────────────────────────────────────────────────
export default function AppLayout() {
    const { user } = useAuth();
    const [unreadCount, setUnreadCount] = useState(0);

    useEffect(() => {
        if (!user) return;

        void sendPresenceHeartbeat();
        const hbInterval = setInterval(() => void sendPresenceHeartbeat(), 30000);

        // Load initial unread count
        const loadInitialBadge = async () => {
            try {
                const { fetchConversations } = await import('@/lib/api');
                const convs = await fetchConversations('personal');
                const total = convs.reduce((sum, c) => sum + (c.unread_count ?? 0), 0);
                if (total > 0) { setUnreadCount(total); void setBadgeCount(total); }
            } catch (e) {}
        };
        void loadInitialBadge();

        // Real-time: new messages increment the badge
        const setupRealtime = async () => {
            const { data: sessionData } = await supabase.auth.getSession();
            const token = sessionData?.session?.access_token;
            if (token) supabaseLive.realtime.setAuth(token);

            const channel = supabaseLive
                .channel(`unread-badge-${user.id}`)
                .on('postgres_changes', {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'dm_messages',
                }, (payload: any) => {
                    if (payload.new?.sender_id === user.id) return;
                    setUnreadCount(c => {
                        const next = c + 1;
                        void setBadgeCount(next);
                        return next;
                    });
                })
                .subscribe();
            return channel;
        };

        let channelRef: any = null;
        setupRealtime().then(ch => { channelRef = ch; });

        const { data: { subscription: authSub } } = supabase.auth.onAuthStateChange((_e, session) => {
            if (session?.access_token) supabaseLive.realtime.setAuth(session.access_token);
        });

        return () => {
            clearInterval(hbInterval);
            authSub.unsubscribe();
            if (channelRef) supabaseLive.removeChannel(channelRef);
        };
    }, [user]);

    return (
        <Tabs
            screenOptions={{
                // ── Hide native bottom tab bar completely ───────────────────
                tabBarStyle: { display: 'none' },
                // ── Use our custom Messenger-style header ───────────────────
                header: () => <MessengerHeader unreadCount={unreadCount} />,
            }}
        >
            <Tabs.Screen name="conversations" />
            <Tabs.Screen name="stories" />
            <Tabs.Screen name="notifications" />
            <Tabs.Screen name="settings" />
        </Tabs>
    );
}
