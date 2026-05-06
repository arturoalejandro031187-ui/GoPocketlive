import { useEffect, useState, useCallback } from 'react';
import {
    View, Text, FlatList, TouchableOpacity, StyleSheet,
    Image, ActivityIndicator, ScrollView, RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/authContext';

const PINK = '#E91E63';

interface UserPresence {
    id: string;
    full_name: string | null;
    nickname: string | null;
    avatar_url: string | null;
    online: boolean;
    last_active_at: string | null;
}

interface Conversation {
    id: string;
    peer: {
        id: string;
        full_name: string | null;
        nickname: string | null;
        avatar_url: string | null;
    } | null;
    last_message_preview: string | null;
    last_message_at: string | null;
    unread_count: number;
    online?: boolean;
}

function Avatar({ url, name, size = 48, online }: {
    url: string | null; name: string | null; size?: number; online?: boolean;
}) {
    const initials = (name ?? '?').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
    return (
        <View style={{ width: size, height: size }}>
            {url ? (
                <Image source={{ uri: url }} style={{ width: size, height: size, borderRadius: size / 2 }} />
            ) : (
                <View style={[styles.avatarPlaceholder, { width: size, height: size, borderRadius: size / 2 }]}>
                    <Text style={[styles.avatarInitials, { fontSize: size * 0.35 }]}>{initials}</Text>
                </View>
            )}
            {online !== undefined && (
                <View style={[
                    styles.onlineDot,
                    { backgroundColor: online ? '#22c55e' : '#9ca3af' },
                    { width: size * 0.28, height: size * 0.28, borderRadius: size * 0.14, bottom: 0, right: 0 }
                ]} />
            )}
        </View>
    );
}

function timeAgo(iso: string | null): string {
    if (!iso) return '';
    const diff = Date.now() - new Date(iso).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1) return 'ahora';
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h`;
    return `${Math.floor(h / 24)}d`;
}

export default function ConversationsScreen() {
    const { user, signOut } = useAuth();
    const router = useRouter();

    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [onlineUsers, setOnlineUsers] = useState<UserPresence[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const loadData = useCallback(async () => {
        if (!user) return;
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) return;

            const headers = {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${session.access_token}`,
            };
            const API = process.env.EXPO_PUBLIC_API_URL ?? 'https://live.gopocket.com.mx';

            // Load conversations
            const convRes = await fetch(`${API}/api/dm/conversations?scope=personal`, { headers });
            if (convRes.ok) {
                const convData = await convRes.json();
                setConversations(convData.conversations ?? []);
            }

            // Load all users with presence
            const usersRes = await fetch(`${API}/api/dm/users`, { headers });
            if (usersRes.ok) {
                const usersData = await usersRes.json();
                const sorted = (usersData.users ?? []).sort((a: UserPresence, b: UserPresence) =>
                    (b.online ? 1 : 0) - (a.online ? 1 : 0)
                );
                setOnlineUsers(sorted);
            }
        } catch (e) {
            console.warn('loadData error', e);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user]);

    useFocusEffect(useCallback(() => { loadData(); }, [loadData]));

    const onRefresh = useCallback(() => {
        setRefreshing(true);
        loadData();
    }, [loadData]);

    const openChat = (conv: Conversation) => {
        if (!conv.peer) return;
        router.push({
            pathname: '/chat/[id]',
            params: {
                id: conv.id,
                peerName: conv.peer.full_name ?? conv.peer.nickname ?? 'Usuario',
                peerAvatar: conv.peer.avatar_url ?? '',
                peerId: conv.peer.id,
            },
        });
    };

    if (loading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" color={PINK} />
            </View>
        );
    }

    return (
        <FlatList
            data={conversations}
            keyExtractor={item => item.id}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[PINK]} />}
            ListHeaderComponent={
                <View>
                    {/* Online Users Strip */}
                    {onlineUsers.length > 0 && (
                        <View style={styles.onlineSection}>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.onlineScroll}>
                                {onlineUsers.map(u => (
                                    <TouchableOpacity key={u.id} style={styles.onlineUserItem}>
                                        <Avatar url={u.avatar_url} name={u.full_name ?? u.nickname} size={52} online={u.online} />
                                        <Text style={styles.onlineUserName} numberOfLines={1}>
                                            {u.nickname ?? u.full_name?.split(' ')[0] ?? 'Usuario'}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>
                        </View>
                    )}
                    <Text style={styles.sectionLabel}>Conversaciones</Text>
                </View>
            }
            renderItem={({ item }) => (
                <TouchableOpacity style={styles.convRow} onPress={() => openChat(item)} activeOpacity={0.7}>
                    <Avatar
                        url={item.peer?.avatar_url ?? null}
                        name={item.peer?.full_name ?? item.peer?.nickname ?? null}
                        size={52}
                        online={item.online}
                    />
                    <View style={styles.convInfo}>
                        <View style={styles.convTopRow}>
                            <Text style={styles.convName} numberOfLines={1}>
                                {item.peer?.full_name ?? item.peer?.nickname ?? 'Usuario'}
                            </Text>
                            <Text style={styles.convTime}>{timeAgo(item.last_message_at)}</Text>
                        </View>
                        <View style={styles.convBottomRow}>
                            <Text style={styles.convPreview} numberOfLines={1}>
                                {item.last_message_preview ?? 'Sin mensajes aún'}
                            </Text>
                            {item.unread_count > 0 && (
                                <View style={styles.unreadBadge}>
                                    <Text style={styles.unreadText}>
                                        {item.unread_count > 99 ? '99+' : item.unread_count}
                                    </Text>
                                </View>
                            )}
                        </View>
                    </View>
                </TouchableOpacity>
            )}
            ListEmptyComponent={
                <View style={styles.empty}>
                    <Ionicons name="chatbubble-ellipses-outline" size={64} color="#ddd" />
                    <Text style={styles.emptyTitle}>Sin conversaciones</Text>
                    <Text style={styles.emptySub}>Tus chats aparecerán aquí</Text>
                </View>
            }
            contentContainerStyle={{ flexGrow: 1, backgroundColor: '#f8f8f8' }}
        />
    );
}

const styles = StyleSheet.create({
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    onlineSection: {
        backgroundColor: '#fff',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#f0f0f0',
    },
    onlineScroll: { paddingHorizontal: 16, gap: 16 },
    onlineUserItem: { alignItems: 'center', width: 64 },
    onlineUserName: { fontSize: 11, color: '#555', marginTop: 4, textAlign: 'center', width: 64 },
    onlineDot: {
        position: 'absolute',
        borderWidth: 2,
        borderColor: '#fff',
    },
    sectionLabel: {
        fontSize: 13,
        fontWeight: '700',
        color: '#888',
        paddingHorizontal: 16,
        paddingVertical: 10,
        backgroundColor: '#f8f8f8',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    convRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#f5f5f5',
        gap: 12,
    },
    avatarPlaceholder: {
        backgroundColor: PINK,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarInitials: { color: '#fff', fontWeight: '700' },
    convInfo: { flex: 1 },
    convTopRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 },
    convName: { fontSize: 15, fontWeight: '700', color: '#1a1a1a', flex: 1 },
    convTime: { fontSize: 12, color: '#aaa', marginLeft: 8 },
    convBottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    convPreview: { fontSize: 13, color: '#888', flex: 1 },
    unreadBadge: {
        backgroundColor: PINK,
        borderRadius: 10,
        minWidth: 20,
        height: 20,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 5,
        marginLeft: 8,
    },
    unreadText: { color: '#fff', fontSize: 11, fontWeight: '800' },
    empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 80 },
    emptyEmoji: { fontSize: 64, marginBottom: 16 },
    emptyTitle: { fontSize: 18, fontWeight: '800', color: '#333', marginBottom: 6 },
    emptySub: { fontSize: 14, color: '#aaa' },
});
