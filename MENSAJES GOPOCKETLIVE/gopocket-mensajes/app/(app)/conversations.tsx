import { useEffect, useState, useCallback } from 'react';
import {
    View, Text, FlatList, TouchableOpacity, StyleSheet,
    Platform, ActivityIndicator, RefreshControl, Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useNavigation } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/authContext';

interface Conversation {
    id: string;
    other_user: {
        id: string;
        full_name: string | null;
        nickname: string | null;
        avatar_url: string | null;
    };
    last_message: string | null;
    last_message_at: string | null;
    unread_count: number;
}

const PINK = '#E91E63';

export default function ConversationsScreen() {
    const { user, signOut } = useAuth();
    const router = useRouter();
    const navigation = useNavigation();
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        navigation.setOptions({
            title: 'Mensajes',
            headerRight: () => (
                <TouchableOpacity onPress={signOut} style={{ marginRight: 16 }}>
                    <Text style={{ color: 'rgba(255,255,255,0.9)', fontSize: 14, fontWeight: '600' }}>
                        Salir
                    </Text>
                </TouchableOpacity>
            ),
        });
    }, []);

    const fetchConversations = useCallback(async () => {
        if (!user) return;
        const { data, error } = await supabase.rpc('get_conversations_for_user', {
            p_user_id: user.id,
        });
        if (!error && data) setConversations(data as Conversation[]);
        setLoading(false);
        setRefreshing(false);
    }, [user]);

    useFocusEffect(useCallback(() => {
        fetchConversations();

        // Real-time: new message → refresh list
        const channel = supabase
            .channel('dm_realtime')
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'direct_messages',
            }, () => fetchConversations())
            .subscribe();

        return () => { supabase.removeChannel(channel); };
    }, [fetchConversations]));

    const timeLabel = (iso: string | null) => {
        if (!iso) return '';
        const d = new Date(iso);
        const now = new Date();
        const diffMs = now.getTime() - d.getTime();
        const diffH = diffMs / 3_600_000;
        if (diffH < 1) return `${Math.floor(diffMs / 60_000)}m`;
        if (diffH < 24) return `${Math.floor(diffH)}h`;
        return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short' });
    };

    if (loading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator color={PINK} size="large" />
            </View>
        );
    }

    if (!loading && conversations.length === 0) {
        return (
            <View style={styles.center}>
                <Text style={styles.emptyIcon}>💬</Text>
                <Text style={styles.emptyTitle}>Aún no hay mensajes</Text>
                <Text style={styles.emptySub}>Tus conversaciones aparecerán aquí</Text>
            </View>
        );
    }

    return (
        <FlatList
            data={conversations}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.list}
            refreshControl={
                <RefreshControl
                    refreshing={refreshing}
                    onRefresh={() => { setRefreshing(true); fetchConversations(); }}
                    colors={[PINK]}
                    tintColor={PINK}
                />
            }
            renderItem={({ item }) => {
                const name = item.other_user.nickname
                    ? `@${item.other_user.nickname.replace(/^@+/, '')}`
                    : item.other_user.full_name ?? 'Usuario';
                const initial = (item.other_user.full_name ?? item.other_user.nickname ?? 'U')[0]?.toUpperCase();

                return (
                    <TouchableOpacity
                        style={styles.row}
                        onPress={() => router.push(`/(app)/chat/${item.id}`)}
                        activeOpacity={0.7}
                    >
                        {/* Avatar */}
                        <View style={styles.avatarWrap}>
                            {item.other_user.avatar_url ? (
                                <Image source={{ uri: item.other_user.avatar_url }} style={styles.avatar} />
                            ) : (
                                <View style={[styles.avatar, styles.avatarFallback]}>
                                    <Text style={styles.avatarInitial}>{initial}</Text>
                                </View>
                            )}
                            {item.unread_count > 0 && (
                                <View style={styles.badge}>
                                    <Text style={styles.badgeText}>
                                        {item.unread_count > 99 ? '99+' : item.unread_count}
                                    </Text>
                                </View>
                            )}
                        </View>

                        {/* Content */}
                        <View style={styles.content}>
                            <View style={styles.rowTop}>
                                <Text style={[styles.name, item.unread_count > 0 && styles.nameBold]} numberOfLines={1}>
                                    {name}
                                </Text>
                                <Text style={styles.time}>{timeLabel(item.last_message_at)}</Text>
                            </View>
                            <Text
                                style={[styles.preview, item.unread_count > 0 && styles.previewBold]}
                                numberOfLines={1}
                            >
                                {item.last_message ?? 'Sin mensajes aún'}
                            </Text>
                        </View>
                    </TouchableOpacity>
                );
            }}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
        />
    );
}

const styles = StyleSheet.create({
    center: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#fff',
        gap: 8,
    },
    emptyIcon: { fontSize: 52, marginBottom: 8 },
    emptyTitle: { fontSize: 18, fontWeight: '800', color: '#1a1a1a' },
    emptySub: { fontSize: 14, color: '#888' },
    list: { backgroundColor: '#fff' },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: '#fff',
        gap: 12,
    },
    avatarWrap: { position: 'relative' },
    avatar: { width: 52, height: 52, borderRadius: 26 },
    avatarFallback: {
        backgroundColor: PINK,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarInitial: { color: '#fff', fontWeight: '800', fontSize: 20 },
    badge: {
        position: 'absolute',
        top: -2,
        right: -2,
        backgroundColor: PINK,
        borderRadius: 10,
        minWidth: 20,
        height: 20,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 4,
        borderWidth: 1.5,
        borderColor: '#fff',
    },
    badgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
    content: { flex: 1 },
    rowTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 },
    name: { fontSize: 15, color: '#1a1a1a', fontWeight: '600', flex: 1, marginRight: 8 },
    nameBold: { fontWeight: '800' },
    time: { fontSize: 12, color: '#aaa', fontWeight: '500' },
    preview: { fontSize: 13, color: '#aaa', fontWeight: '400' },
    previewBold: { color: '#555', fontWeight: '700' },
    separator: { height: 1, backgroundColor: '#f0f0f0', marginLeft: 80 },
});
