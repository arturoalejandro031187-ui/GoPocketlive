import { useEffect, useState, useRef, useCallback } from 'react';
import {
    View, Text, FlatList, TextInput, TouchableOpacity, StyleSheet,
    KeyboardAvoidingView, Platform, ActivityIndicator, Image, Keyboard,
} from 'react-native';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/authContext';
import { SafeAreaView } from 'react-native-safe-area-context';

interface Message {
    id: string;
    sender_id: string;
    body: string;
    created_at: string;
    is_read: boolean;
}

const PINK = '#E91E63';

export default function ChatScreen() {
    const { id: conversationId } = useLocalSearchParams<{ id: string }>();
    const { user } = useAuth();
    const navigation = useNavigation();
    const [messages, setMessages] = useState<Message[]>([]);
    const [loading, setLoading] = useState(true);
    const [body, setBody] = useState('');
    const [sending, setSending] = useState(false);
    const [otherUser, setOtherUser] = useState<{ name: string; avatar: string | null } | null>(null);
    const listRef = useRef<FlatList<Message>>(null);

    // ── Load conversation metadata ───────────────────────────────────────────
    useEffect(() => {
        const load = async () => {
            if (!user || !conversationId) return;

            // Fetch participant info
            const { data: participants } = await supabase
                .from('conversation_participants')
                .select('user_id, profiles(full_name, nickname, avatar_url)')
                .eq('conversation_id', conversationId)
                .neq('user_id', user.id)
                .limit(1);

            if (participants?.[0]) {
                const p = participants[0].profiles as any;
                const name = p?.nickname
                    ? `@${p.nickname.replace(/^@+/, '')}`
                    : p?.full_name ?? 'Usuario';
                setOtherUser({ name, avatar: p?.avatar_url ?? null });
                navigation.setOptions({ title: name });
            }

            // Fetch messages
            const { data: msgs } = await supabase
                .from('direct_messages')
                .select('*')
                .eq('conversation_id', conversationId)
                .order('created_at', { ascending: true });

            if (msgs) setMessages(msgs as Message[]);
            setLoading(false);

            // Mark as read
            await supabase
                .from('direct_messages')
                .update({ is_read: true })
                .eq('conversation_id', conversationId)
                .neq('sender_id', user.id)
                .eq('is_read', false);
        };
        load();
    }, [conversationId, user]);

    // ── Real-time subscription ───────────────────────────────────────────────
    useEffect(() => {
        if (!conversationId) return;

        const channel = supabase
            .channel(`chat_${conversationId}`)
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'direct_messages',
                filter: `conversation_id=eq.${conversationId}`,
            }, (payload) => {
                const msg = payload.new as Message;
                setMessages(prev => [...prev, msg]);
                setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
                // Mark as read immediately if we're in the chat
                if (msg.sender_id !== user?.id) {
                    supabase
                        .from('direct_messages')
                        .update({ is_read: true })
                        .eq('id', msg.id);
                }
            })
            .subscribe();

        return () => { supabase.removeChannel(channel); };
    }, [conversationId, user]);

    // ── Send ─────────────────────────────────────────────────────────────────
    const send = async () => {
        const text = body.trim();
        if (!text || !user || !conversationId) return;
        setBody('');
        setSending(true);
        Keyboard.dismiss();

        await supabase.from('direct_messages').insert({
            conversation_id: conversationId,
            sender_id: user.id,
            body: text,
        });
        setSending(false);
    };

    const formatTime = (iso: string) =>
        new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

    if (loading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator color={PINK} size="large" />
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.root} edges={['bottom']}>
            <KeyboardAvoidingView
                style={styles.flex}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                keyboardVerticalOffset={90}
            >
                <FlatList
                    ref={listRef}
                    data={messages}
                    keyExtractor={item => item.id}
                    contentContainerStyle={styles.messageList}
                    onLayout={() => listRef.current?.scrollToEnd({ animated: false })}
                    ListEmptyComponent={
                        <View style={styles.emptyChat}>
                            <Text style={styles.emptyChatText}>Di hola 👋</Text>
                        </View>
                    }
                    renderItem={({ item }) => {
                        const isMe = item.sender_id === user?.id;
                        return (
                            <View style={[styles.bubbleWrap, isMe ? styles.meWrap : styles.themWrap]}>
                                <View style={[styles.bubble, isMe ? styles.meBubble : styles.themBubble]}>
                                    <Text style={[styles.bubbleText, isMe ? styles.meText : styles.themText]}>
                                        {item.body}
                                    </Text>
                                </View>
                                <Text style={[styles.bubbleTime, isMe ? styles.meTime : styles.themTime]}>
                                    {formatTime(item.created_at)}
                                    {isMe && (
                                        <Text style={{ color: item.is_read ? '#80cbc4' : '#bbb' }}>
                                            {' '}✓{item.is_read ? '✓' : ''}
                                        </Text>
                                    )}
                                </Text>
                            </View>
                        );
                    }}
                />

                {/* Input bar */}
                <View style={styles.inputBar}>
                    <TextInput
                        style={styles.input}
                        placeholder="Escribe un mensaje..."
                        placeholderTextColor="#aaa"
                        value={body}
                        onChangeText={setBody}
                        multiline
                        maxLength={2000}
                        returnKeyType="default"
                    />
                    <TouchableOpacity
                        style={[styles.sendBtn, !body.trim() && styles.sendDisabled]}
                        onPress={send}
                        disabled={!body.trim() || sending}
                        activeOpacity={0.8}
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
    root: { flex: 1, backgroundColor: '#f8f8f8' },
    flex: { flex: 1 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f8f8f8' },
    messageList: { padding: 16, gap: 6 },
    emptyChat: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 60 },
    emptyChatText: { fontSize: 18, color: '#bbb', fontWeight: '600' },
    bubbleWrap: { maxWidth: '78%', marginBottom: 2 },
    meWrap: { alignSelf: 'flex-end', alignItems: 'flex-end' },
    themWrap: { alignSelf: 'flex-start', alignItems: 'flex-start' },
    bubble: {
        borderRadius: 18,
        paddingVertical: 10,
        paddingHorizontal: 14,
    },
    meBubble: { backgroundColor: PINK, borderBottomRightRadius: 4 },
    themBubble: { backgroundColor: '#fff', borderBottomLeftRadius: 4, borderWidth: 1, borderColor: '#efefef' },
    bubbleText: { fontSize: 15, lineHeight: 21 },
    meText: { color: '#fff' },
    themText: { color: '#1a1a1a' },
    bubbleTime: { fontSize: 10, marginTop: 3, paddingHorizontal: 2 },
    meTime: { color: '#aaa', textAlign: 'right' },
    themTime: { color: '#bbb' },
    inputBar: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        paddingHorizontal: 12,
        paddingVertical: 10,
        backgroundColor: '#fff',
        borderTopWidth: 1,
        borderColor: '#efefef',
        gap: 8,
    },
    input: {
        flex: 1,
        backgroundColor: '#f5f5f5',
        borderRadius: 22,
        paddingHorizontal: 16,
        paddingVertical: Platform.OS === 'ios' ? 10 : 8,
        fontSize: 15,
        color: '#1a1a1a',
        maxHeight: 120,
        borderWidth: 1,
        borderColor: '#ebebeb',
    },
    sendBtn: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: PINK,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: PINK,
        shadowOpacity: 0.4,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 3 },
        elevation: 4,
    },
    sendDisabled: { backgroundColor: '#ddd', shadowOpacity: 0 },
    sendIcon: { color: '#fff', fontSize: 18 },
});
