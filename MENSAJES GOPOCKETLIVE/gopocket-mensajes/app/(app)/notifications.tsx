import { useEffect, useState, useCallback } from 'react';
import {
    View, Text, FlatList, TouchableOpacity, StyleSheet,
    Image, ActivityIndicator, RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { supabase, supabaseLive } from '@/lib/supabase';
import { useAuth } from '@/lib/authContext';
import { fetchConversations, type Conversation } from '@/lib/api';

const PINK = '#E91E63';

function timeAgo(iso: string | null): string {
    if (!iso) return '';
    const diff = Date.now() - new Date(iso).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1) return 'ahora';
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h} h`;
    return `${Math.floor(h / 24)} días`;
}

export default function NotificationsScreen() {
    const { user } = useAuth();
    const router = useRouter();
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const loadData = useCallback(async () => {
        if (!user) return;
        try {
            // Use the same authenticated REST API that powers the chat screen
            const convs = await fetchConversations('personal');
            // Show all conversations that have messages, sorted by most recent
            const withMessages = convs
                .filter(c => c.last_message_preview || c.unread_count > 0)
                .sort((a, b) =>
                    new Date(b.last_message_at ?? 0).getTime() -
                    new Date(a.last_message_at ?? 0).getTime()
                );
            setConversations(withMessages);
        } catch (e) {
            console.warn('loadNotifications error', e);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user]);

    useFocusEffect(useCallback(() => {
        loadData();
        // Clear the bell badge when user opens this screen
        import('@/lib/notifications').then(({ clearBadge }) => clearBadge());
    }, [loadData]));

    // Real-time: inject JWT then listen to dm_messages
    useEffect(() => {
        if (!user) return;

        let channelRef: any = null;

        const setup = async () => {
            // Inject the user's JWT so Supabase realtime accepts the subscription
            const { data: sessionData } = await supabase.auth.getSession();
            const token = sessionData?.session?.access_token;
            if (token) supabaseLive.realtime.setAuth(token);

            channelRef = supabaseLive
                .channel(`notifications-screen-${user.id}`)
                .on('postgres_changes', {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'dm_messages',
                }, (payload: any) => {
                    if (payload.new?.sender_id === user.id) return;
                    loadData();
                })
                .subscribe();
        };

        setup();
        return () => { if (channelRef) supabaseLive.removeChannel(channelRef); };
    }, [user, loadData]);

    if (loading) {
        return <View style={styles.center}><ActivityIndicator size="large" color={PINK} /></View>;
    }

    return (
        <FlatList
            data={conversations}
            keyExtractor={item => item.id}
            refreshControl={
                <RefreshControl
                    refreshing={refreshing}
                    onRefresh={() => { setRefreshing(true); loadData(); }}
                    colors={[PINK]}
                />
            }
            renderItem={({ item }) => {
                const peerName = item.peer?.full_name ?? item.peer?.nickname ?? 'Usuario';
                const peerAvatar = item.peer?.avatar_url ?? null;
                const initials = peerName.charAt(0).toUpperCase();
                const isUnread = item.unread_count > 0;

                return (
                    <TouchableOpacity
                        style={[styles.notifRow, isUnread && styles.notifUnread]}
                        activeOpacity={0.7}
                        onPress={() => {
                            router.push({
                                pathname: '/chat/[id]',
                                params: {
                                    id: item.id,
                                    peerName,
                                    peerAvatar: peerAvatar ?? '',
                                    peerId: item.peer?.id ?? '',
                                },
                            });
                        }}
                    >
                        {/* Avatar */}
                        <View style={styles.avatarWrap}>
                            {peerAvatar ? (
                                <Image source={{ uri: peerAvatar }} style={styles.avatar} />
                            ) : (
                                <View style={styles.avatarPlaceholder}>
                                    <Text style={styles.avatarInitials}>{initials}</Text>
                                </View>
                            )}
                            <View style={styles.notifIcon}>
                                <Ionicons name="chatbubble" size={10} color={PINK} />
                            </View>
                        </View>

                        {/* Content */}
                        <View style={styles.notifInfo}>
                            <View style={styles.topRow}>
                                <Text style={styles.notifSender} numberOfLines={1}>{peerName}</Text>
                                <Text style={styles.notifTime}>{timeAgo(item.last_message_at)}</Text>
                            </View>
                            <Text style={styles.notifText} numberOfLines={2}>
                                {item.last_message_preview ?? 'Toca para ver el mensaje'}
                            </Text>
                        </View>

                        {/* Unread badge */}
                        {isUnread && (
                            <View style={styles.unreadBadge}>
                                <Text style={styles.unreadText}>
                                    {item.unread_count > 99 ? '99+' : item.unread_count}
                                </Text>
                            </View>
                        )}
                    </TouchableOpacity>
                );
            }}
            ListEmptyComponent={
                <View style={styles.empty}>
                    <Ionicons name="notifications-outline" size={64} color="#ddd" />
                    <Text style={styles.emptyTitle}>Sin notificaciones</Text>
                    <Text style={styles.emptySub}>Aquí verás tus mensajes y avisos</Text>
                </View>
            }
            contentContainerStyle={{ flexGrow: 1, backgroundColor: '#f8f8f8' }}
        />
    );
}

const styles = StyleSheet.create({
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    notifRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff',
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: '#f5f5f5',
        gap: 12,
    },
    notifUnread: { backgroundColor: '#fff5f8' },
    avatarWrap: { position: 'relative', width: 52, height: 52 },
    avatar: { width: 52, height: 52, borderRadius: 26 },
    avatarPlaceholder: {
        width: 52, height: 52, borderRadius: 26,
        backgroundColor: PINK, alignItems: 'center', justifyContent: 'center',
    },
    avatarInitials: { color: '#fff', fontWeight: '800', fontSize: 20 },
    notifIcon: {
        position: 'absolute', bottom: 0, right: 0,
        width: 20, height: 20, borderRadius: 10,
        backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center',
        borderWidth: 1, borderColor: '#eee',
    },
    notifInfo: { flex: 1 },
    topRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 },
    notifSender: { fontSize: 14, fontWeight: '700', color: '#1a1a1a', flex: 1 },
    notifText: { fontSize: 13, color: '#666', lineHeight: 18 },
    notifTime: { fontSize: 11, color: '#aaa', marginLeft: 8 },
    unreadBadge: {
        backgroundColor: PINK,
        borderRadius: 10,
        minWidth: 22,
        height: 22,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 6,
    },
    unreadText: { color: '#fff', fontSize: 11, fontWeight: '900' },
    empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 80 },
    emptyTitle: { fontSize: 18, fontWeight: '800', color: '#333', marginBottom: 6, marginTop: 16 },
    emptySub: { fontSize: 14, color: '#aaa' },
});
