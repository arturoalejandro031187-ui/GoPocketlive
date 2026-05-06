import { useEffect, useState, useRef, useCallback } from 'react';
import {
    View, Text, FlatList, TextInput, TouchableOpacity, StyleSheet,
    KeyboardAvoidingView, Platform, ActivityIndicator, Keyboard, Image,
} from 'react-native';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/authContext';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fetchMessages, sendMessage, sendPresenceHeartbeat, getPresence, type Message } from '@/lib/api';
import { clearBadge } from '@/lib/notifications';

const PINK = '#E91E63';

export default function ChatScreen() {
    const { id: conversationId, peerName, peerAvatar } = useLocalSearchParams<{ id: string; peerName: string; peerAvatar: string }>();
    const { user } = useAuth();
    const navigation = useNavigation();
    const [messages, setMessages] = useState<Message[]>([]);
    const [loading, setLoading] = useState(true);
    const [body, setBody] = useState('');
    const [sending, setSending] = useState(false);
    const [otherUserId, setOtherUserId] = useState<string | null>(null);
    const [isOnline, setIsOnline] = useState(false);
    const listRef = useRef<FlatList<Message>>(null);

    // ── Header & Initial Load ───────────────────────────────────────────────
    useEffect(() => {
        navigation.setOptions({
            headerStyle: {
                backgroundColor: '#ffffff',
            } as any,
            headerTintColor: PINK,
            headerTitle: () => (
                <View style={styles.headerRow}>
                    <View style={styles.headerAvatarWrap}>
                        {peerAvatar ? (
                            <Image source={{ uri: peerAvatar }} style={styles.headerAvatar} />
                        ) : (
                            <View style={[styles.headerAvatar, styles.avatarPlaceholder]}>
                                <Text style={styles.headerAvatarInitial}>{(peerName ?? 'U')[0]}</Text>
                            </View>
                        )}
                        <View style={[styles.headerOnlineDot, { backgroundColor: isOnline ? '#22c55e' : '#9ca3af' }]} />
                    </View>
                    <View>
                        <Text style={styles.headerName} numberOfLines={1}>{peerName ?? 'Chat'}</Text>
                        <Text style={[styles.headerStatus, isOnline && styles.headerStatusOnline]}>
                            {isOnline ? 'En línea' : 'Fuera de línea'}
                        </Text>
                    </View>
                </View>
            ),
        });
    }, [navigation, peerName, peerAvatar, isOnline]);

    useEffect(() => {
        const load = async () => {
            if (!user || !conversationId) return;

            // Clear system badge when opening a chat
            void clearBadge();

            const msgs = await fetchMessages(conversationId);
            setMessages(msgs);
            setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 200);

            const otherUser = msgs.find(m => m.sender_id !== user.id)?.sender;
            if (otherUser) setOtherUserId(otherUser.id);

            setLoading(false);
            
            // Mark as read
            try {
                await supabase
                    .from('messages')
                    .update({ is_read: true })
                    .eq('conversation_id', conversationId)
                    .eq('recipient_id', user.id)
                    .eq('is_read', false);
            } catch (e) {}
        };
        void load();
    }, [conversationId, user]);

    // ── Presence Polling ───────────────────────────────────────────────
    useEffect(() => {
        if (!user || !otherUserId) return;
        
        const checkPresence = async () => {
            const res = await getPresence([otherUserId]);
            if (res[otherUserId]) {
                setIsOnline(res[otherUserId].online);
            }
        };

        void checkPresence();
        const presTimer = setInterval(checkPresence, 15000);

        return () => clearInterval(presTimer);
    }, [user, otherUserId]);

    // ── Real-time ───────────────────────────────────────────────────────────
    useEffect(() => {
        if (!conversationId || !user) return;

        const channel = supabase
            .channel(`chat_${conversationId}`)
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'messages',
                filter: `conversation_id=eq.${conversationId}`,
            }, (payload) => {
                const msg = payload.new as Message;
                setMessages(prev => {
                    if (prev.find(m => m.id === msg.id)) return prev;
                    return [...prev, msg];
                });
                setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
                
                if (msg.sender_id !== user.id) {
                    supabase.from('messages').update({ is_read: true }).eq('id', msg.id);
                }
            })
            .subscribe();

        return () => { supabase.removeChannel(channel); };
    }, [conversationId, user]);

    // ── Send ─────────────────────────────────────────────────────────────────
    const send = async () => {
        const text = body.trim();
        if (!text || !user || !conversationId || sending) return;
        setBody('');
        setSending(true);

        const newMsg = await sendMessage(conversationId, text);
        if (newMsg) {
            setMessages(prev => {
                if (prev.find(m => m.id === newMsg.id)) return prev;
                return [...prev, newMsg];
            });
            setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
        }
        setSending(false);
    };

    const formatTime = (iso: string) =>
        new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

    if (loading) {
        return <View style={styles.center}><ActivityIndicator color={PINK} size="large" /></View>;
    }

    return (
        <SafeAreaView style={styles.root} edges={['bottom']}>
            <KeyboardAvoidingView
                style={styles.flex}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
            >
                <FlatList
                    ref={listRef}
                    data={messages}
                    keyExtractor={item => item.id}
                    contentContainerStyle={styles.messageList}
                    onLayout={() => listRef.current?.scrollToEnd({ animated: false })}
                    ListEmptyComponent={
                        <View style={styles.emptyChat}>
                            <Text style={styles.emptyChatText}>Inicia la conversación 👋</Text>
                        </View>
                    }
                    renderItem={({ item, index }) => {
                        const isMe = item.sender_id === user?.id;
                        const isFirstInSeries = index === 0 || messages[index - 1].sender_id !== item.sender_id;
                        
                        return (
                            <View style={[styles.bubbleWrap, isMe ? styles.meWrap : styles.themWrap, { marginTop: isFirstInSeries ? 12 : 3 }]}>
                                <View style={[styles.bubble, isMe ? styles.meBubble : styles.themBubble]}>
                                    <Text style={[styles.bubbleText, isMe ? styles.meText : styles.themText]}>
                                        {item.body}
                                    </Text>
                                    <View style={styles.bubbleFooter}>
                                        <Text style={[styles.bubbleTime, isMe ? styles.meTime : styles.themTime]}>
                                            {formatTime(item.created_at)}
                                        </Text>
                                        {isMe && (
                                            <Text style={[styles.check, item.is_read && styles.checkRead]}>
                                                {item.is_read ? '✓✓' : '✓'}
                                            </Text>
                                        )}
                                    </View>
                                </View>
                            </View>
                        );
                    }}
                />

                <View style={styles.inputBar}>
                    <TextInput
                        style={styles.input}
                        placeholder="Escribe un mensaje..."
                        placeholderTextColor="#aaa"
                        value={body}
                        onChangeText={setBody}
                        multiline
                        maxLength={2000}
                    />
                    <TouchableOpacity
                        style={[styles.sendBtn, !body.trim() && styles.sendDisabled]}
                        onPress={send}
                        disabled={!body.trim() || sending}
                    >
                        {sending
                            ? <ActivityIndicator color="#fff" size="small" />
                            : <Text style={styles.sendIcon}>➤</Text>
                        }
                    </TouchableOpacity>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: '#fcfcfc' },
    flex: { flex: 1 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    headerAvatarWrap: { position: 'relative' },
    headerAvatar: { width: 34, height: 34, borderRadius: 17 },
    avatarPlaceholder: { backgroundColor: '#eee', alignItems: 'center', justifyContent: 'center' },
    headerAvatarInitial: { color: PINK, fontWeight: '800', fontSize: 16 },
    headerOnlineDot: {
        position: 'absolute', bottom: 0, right: 0,
        width: 10, height: 10, borderRadius: 5,
        borderWidth: 2, borderColor: '#fff',
    },
    headerName: { fontSize: 15, fontWeight: '700', color: '#1a1a1a' },
    headerStatus: { fontSize: 10, color: '#8e8e93' },
    headerStatusOnline: { color: '#22c55e' },
    messageList: { padding: 16, paddingTop: 8, paddingBottom: 24, flexGrow: 1 },
    emptyChat: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 100 },
    emptyChatText: { fontSize: 16, color: '#bbb', fontWeight: '500' },
    bubbleWrap: { maxWidth: '82%' },
    meWrap: { alignSelf: 'flex-end' },
    themWrap: { alignSelf: 'flex-start' },
    bubble: { borderRadius: 16, paddingVertical: 8, paddingHorizontal: 12, elevation: 1, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } },
    meBubble: { backgroundColor: PINK, borderTopRightRadius: 4 },
    themBubble: { backgroundColor: '#fff', borderTopLeftRadius: 4, borderWidth: 1, borderColor: '#eee' },
    bubbleText: { fontSize: 15, lineHeight: 21 },
    meText: { color: '#fff' },
    themText: { color: '#222' },
    bubbleFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', marginTop: 2, gap: 4 },
    bubbleTime: { fontSize: 10 },
    meTime: { color: 'rgba(255,255,255,0.7)' },
    themTime: { color: '#bbb' },
    check: { fontSize: 11, color: 'rgba(255,255,255,0.5)' },
    checkRead: { color: '#a5f3bc' },
    inputBar: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 12, paddingVertical: 10, backgroundColor: '#fff', borderTopWidth: 1, borderColor: '#eee', gap: 10 },
    input: { flex: 1, backgroundColor: '#f8f8f8', borderRadius: 24, paddingHorizontal: 16, paddingVertical: 10, fontSize: 15, color: '#1a1a1a', maxHeight: 120, borderWidth: 1, borderColor: '#eee' },
    sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: PINK, alignItems: 'center', justifyContent: 'center' },
    sendDisabled: { backgroundColor: '#eee' },
    sendIcon: { color: '#fff', fontSize: 18, marginLeft: 2 },
});

