import { useEffect, useState, useCallback } from 'react';
import {
    View, Text, FlatList, TouchableOpacity, StyleSheet,
    Image, ActivityIndicator, RefreshControl, Modal,
    TextInput, Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/authContext';

const PINK = '#E91E63';

interface Story {
    id: string;
    user_id: string;
    user_name: string | null;
    user_avatar: string | null;
    media_url: string | null;
    caption: string | null;
    created_at: string;
    viewed: boolean;
}

export default function StoriesScreen() {
    const { user } = useAuth();
    const [stories, setStories] = useState<Story[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [selected, setSelected] = useState<Story | null>(null);

    const loadStories = useCallback(async () => {
        if (!user) return;
        try {
            // Show stories from the last 24 hours
            const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
            const { data, error } = await supabase
                .from('stories')
                .select(`
                    id, user_id, media_url, caption, created_at,
                    author:profiles!user_id (
                        full_name, nickname, avatar_url
                    )
                `)
                .gte('created_at', since)
                .order('created_at', { ascending: false });

            if (!error && data) {
                setStories(data.map((s: any) => ({
                    id: s.id,
                    user_id: s.user_id,
                    user_name: s.author?.full_name ?? s.author?.nickname ?? 'Usuario',
                    user_avatar: s.author?.avatar_url ?? null,
                    media_url: s.media_url,
                    caption: s.caption,
                    created_at: s.created_at,
                    viewed: false,
                })));
            }
        } catch (e) {
            console.warn('loadStories error', e);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user]);

    useFocusEffect(useCallback(() => { loadStories(); }, [loadStories]));

    if (loading) {
        return <View style={styles.center}><ActivityIndicator size="large" color={PINK} /></View>;
    }

    // Group by user
    const byUser = stories.reduce<Record<string, Story[]>>((acc, s) => {
        if (!acc[s.user_id]) acc[s.user_id] = [];
        acc[s.user_id].push(s);
        return acc;
    }, {});

    const userGroups = Object.values(byUser);

    return (
        <View style={{ flex: 1, backgroundColor: '#f8f8f8' }}>
            {/* My story add button */}
            <View style={styles.myStorySection}>
                <TouchableOpacity style={styles.addStoryBtn}>
                    <View style={styles.addStoryAvatar}>
                        <Ionicons name="add" size={32} color={PINK} />
                    </View>
                    <Text style={styles.myStoryLabel}>Tu historia</Text>
                </TouchableOpacity>
                <Text style={styles.sectionTitle}>Historias recientes</Text>
            </View>

            {userGroups.length === 0 ? (
                <View style={styles.empty}>
                    <Ionicons name="images-outline" size={64} color="#ddd" />
                    <Text style={styles.emptyTitle}>Sin historias</Text>
                    <Text style={styles.emptySub}>Las historias de tus contactos aparecerán aquí</Text>
                </View>
            ) : (
                <FlatList
                    data={userGroups}
                    keyExtractor={(_, i) => i.toString()}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadStories(); }} colors={[PINK]} />
                    }
                    renderItem={({ item: group }) => {
                        const first = group[0];
                        return (
                            <TouchableOpacity
                                style={styles.storyRow}
                                onPress={() => setSelected(first)}
                                activeOpacity={0.8}
                            >
                                <View style={styles.storyRing}>
                                    {first.user_avatar ? (
                                        <Image source={{ uri: first.user_avatar }} style={styles.storyAvatar} />
                                    ) : (
                                        <View style={[styles.storyAvatar, styles.storyAvatarPlaceholder]}>
                                            <Text style={styles.storyInitials}>
                                                {(first.user_name ?? '?').charAt(0).toUpperCase()}
                                            </Text>
                                        </View>
                                    )}
                                </View>
                                <View style={styles.storyInfo}>
                                    <Text style={styles.storyUserName}>{first.user_name}</Text>
                                <Text style={styles.storyCount}>
                                        {group.length} {group.length === 1 ? 'historia' : 'historias'}
                                    </Text>
                                </View>
                                <Ionicons name="chevron-forward" size={20} color="#ccc" />
                            </TouchableOpacity>
                        );
                    }}
                />
            )}

            {/* Story viewer modal */}
            <Modal visible={!!selected} animationType="fade" onRequestClose={() => setSelected(null)}>
                <View style={styles.storyModal}>
                    <TouchableOpacity style={styles.storyClose} onPress={() => setSelected(null)}>
                        <Ionicons name="close" size={24} color="#fff" />
                    </TouchableOpacity>
                    {selected && (
                        <>
                            <View style={styles.storyViewerHeader}>
                                {selected.user_avatar ? (
                                    <Image source={{ uri: selected.user_avatar }} style={styles.storyViewerAvatar} />
                                ) : (
                                    <View style={[styles.storyViewerAvatar, { backgroundColor: PINK, alignItems: 'center', justifyContent: 'center' }]}>
                                        <Text style={{ color: '#fff', fontSize: 16, fontWeight: '800' }}>
                                            {(selected.user_name ?? '?').charAt(0)}
                                        </Text>
                                    </View>
                                )}
                                <Text style={styles.storyViewerName}>{selected.user_name}</Text>
                            </View>
                            {selected.media_url ? (
                                <Image source={{ uri: selected.media_url }} style={styles.storyMedia} resizeMode="contain" />
                            ) : (
                                <View style={styles.storyTextCard}>
                                    <Text style={styles.storyCaption}>{selected.caption ?? ''}</Text>
                                </View>
                            )}
                            {selected.caption && selected.media_url && (
                                <View style={styles.storyCaptionBar}>
                                    <Text style={styles.storyCaptionText}>{selected.caption}</Text>
                                </View>
                            )}
                        </>
                    )}
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    myStorySection: {
        backgroundColor: '#fff',
        padding: 16,
        flexDirection: 'row',
        alignItems: 'center',
        borderBottomWidth: 1,
        borderBottomColor: '#eee',
        gap: 16,
    },
    addStoryBtn: { alignItems: 'center', gap: 4 },
    addStoryAvatar: {
        width: 60, height: 60, borderRadius: 30,
        backgroundColor: '#f0f0f0',
        borderWidth: 2, borderColor: PINK, borderStyle: 'dashed',
        alignItems: 'center', justifyContent: 'center',
    },
    addIcon: { fontSize: 28, color: PINK, fontWeight: '300' },
    myStoryLabel: { fontSize: 11, color: '#666', fontWeight: '600' },
    sectionTitle: { fontSize: 16, fontWeight: '800', color: '#1a1a1a', flex: 1 },
    storyRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#f5f5f5',
        gap: 12,
    },
    storyRing: {
        padding: 2,
        borderRadius: 34,
        borderWidth: 2.5,
        borderColor: PINK,
    },
    storyAvatar: { width: 56, height: 56, borderRadius: 28 },
    storyAvatarPlaceholder: {
        backgroundColor: PINK,
        alignItems: 'center',
        justifyContent: 'center',
    },
    storyInitials: { color: '#fff', fontSize: 22, fontWeight: '700' },
    storyInfo: { flex: 1 },
    storyUserName: { fontSize: 15, fontWeight: '700', color: '#1a1a1a' },
    storyCount: { fontSize: 12, color: '#aaa', marginTop: 2 },
    storyArrow: { fontSize: 24, color: '#ccc' },
    empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 80 },
    emptyEmoji: { fontSize: 64, marginBottom: 16 },
    emptyTitle: { fontSize: 18, fontWeight: '800', color: '#333', marginBottom: 6 },
    emptySub: { fontSize: 14, color: '#aaa', textAlign: 'center', paddingHorizontal: 40 },
    // Story viewer modal
    storyModal: { flex: 1, backgroundColor: '#000' },
    storyClose: {
        position: 'absolute', top: 48, right: 20, zIndex: 10,
        width: 36, height: 36, borderRadius: 18,
        backgroundColor: 'rgba(0,0,0,0.5)',
        alignItems: 'center', justifyContent: 'center',
    },
    storyCloseText: { color: '#fff', fontSize: 16 },
    storyViewerHeader: {
        flexDirection: 'row', alignItems: 'center',
        position: 'absolute', top: 48, left: 16, zIndex: 10, gap: 10,
    },
    storyViewerAvatar: { width: 36, height: 36, borderRadius: 18 },
    storyViewerName: { color: '#fff', fontWeight: '700', fontSize: 15 },
    storyMedia: { flex: 1, width: '100%' },
    storyTextCard: {
        flex: 1, alignItems: 'center', justifyContent: 'center',
        backgroundColor: PINK, padding: 40,
    },
    storyCaption: { color: '#fff', fontSize: 22, fontWeight: '700', textAlign: 'center' },
    storyCaptionBar: {
        position: 'absolute', bottom: 0, left: 0, right: 0,
        backgroundColor: 'rgba(0,0,0,0.5)', padding: 20,
    },
    storyCaptionText: { color: '#fff', fontSize: 15 },
});
