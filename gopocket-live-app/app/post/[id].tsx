import { useEffect, useState, useRef } from 'react';
import {
  View, Text, FlatList, StyleSheet, TouchableOpacity,
  ActivityIndicator, TextInput, KeyboardAvoidingView, Platform, Image, Alert, Share,
} from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore, displayName } from '@/lib/store/authStore';
import { fetchComments, addComment, Comment } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { isPostVideoUrl } from '@/lib/postVideoUrl';
import { extractYouTubeIdsFromBody } from '@/lib/extractYouTubeId';
import { FeedYoutubeEmbedNative } from '@/components/FeedYoutubeEmbedNative';

const PINK = '#E91E63';
const API = process.env.EXPO_PUBLIC_API_URL ?? 'https://live.gopocket.com.mx';

interface PostDetail {
  id: string; user_id: string; body: string | null; images: string[];
  created_at: string; reaction_count: number;
  comment_count: number; liked_by_me: boolean;
  profiles: { full_name: string | null; nickname: string | null; avatar_url: string | null } | null;
}

function formatTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'Ahora'; if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

export default function PostDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, profile } = useAuthStore();
  const token = session?.access_token ?? null;
  const name = displayName(profile, session?.user ?? null);

  const [post, setPost] = useState<PostDetail | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);

  useEffect(() => {
    if (!id) return;
    Promise.all([
      supabase.from('posts')
        .select('id,user_id,body,images,created_at,reaction_count,comment_count,liked_by_me,profiles(full_name,nickname,avatar_url)')
        .eq('id', id).maybeSingle(),
      fetchComments(id, token),
    ]).then(([{ data }, cmts]) => {
      if (data) { setPost(data as any); setLiked((data as any).liked_by_me); setLikeCount((data as any).reaction_count); }
      setComments(cmts);
    }).finally(() => setLoading(false));
  }, [id, token]);

  const sharePost = async () => {
    if (!post) return;
    const base = API.replace(/\/$/, '');
    const nick = post.profiles?.nickname?.replace(/^@+/, '')?.trim();
    const seg = nick || post.user_id;
    const url = `${base}/perfil/${encodeURIComponent(seg)}/p/${encodeURIComponent(post.id)}`;
    try {
      await Share.share({ message: url, url });
    } catch {
      /* cancel */
    }
  };

  const handleSend = async () => {
    if (!body.trim() || !token || !id || sending) return;
    setSending(true);
    const comment = await addComment(id, body.trim(), token);
    if (comment) {
      setComments(prev => [comment, ...prev]);
      setPost(p => p ? { ...p, comment_count: p.comment_count + 1 } : p);
      setBody('');
    }
    setSending(false);
  };

  if (loading) return <View style={s.center}><ActivityIndicator size="large" color={PINK} /></View>;
  if (!post) return <View style={s.center}><Text style={s.notFound}>Publicación no encontrada</Text></View>;

  const authorName = post.profiles?.nickname || post.profiles?.full_name || 'Usuario';

  return (
    <KeyboardAvoidingView style={s.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <FlatList
        data={comments}
        keyExtractor={c => c.id}
        ListHeaderComponent={
          <View>
            {/* Post body */}
            <View style={s.postCard}>
              <View style={s.authorRow}>
                {post.profiles?.avatar_url
                  ? <Image source={{ uri: post.profiles.avatar_url }} style={s.avatar} />
                  : <View style={s.avatarBg}><Text style={s.avatarChar}>{authorName[0]?.toUpperCase()}</Text></View>
                }
                <View>
                  <Text style={s.authorName}>{authorName}</Text>
                  <Text style={s.time}>{formatTime(post.created_at)}</Text>
                </View>
              </View>
              {post.body ? <Text style={s.body}>{post.body}</Text> : null}
              {extractYouTubeIdsFromBody(post.body).map((ytId) => (
                <FeedYoutubeEmbedNative key={`yt-${ytId}`} videoId={ytId} />
              ))}
              {post.images?.map((img, i) =>
                isPostVideoUrl(img) ? (
                  <Video
                    key={`v-${i}`}
                    source={{ uri: img }}
                    style={s.image}
                    useNativeControls
                    resizeMode={ResizeMode.COVER}
                    shouldPlay={false}
                    isMuted
                    isLooping={false}
                  />
                ) : (
                  <Image key={`i-${i}`} source={{ uri: img }} style={s.image} />
                ),
              )}
              <View style={s.actions}>
                <TouchableOpacity style={s.actionBtn}>
                  <Ionicons name={liked ? 'heart' : 'heart-outline'} size={20} color={liked ? '#e11d48' : '#9ca3af'} />
                  <Text style={s.actionCount}>{likeCount}</Text>
                </TouchableOpacity>
                <View style={s.actionBtn}>
                  <Ionicons name="chatbubble-outline" size={19} color="#9ca3af" />
                  <Text style={s.actionCount}>{post.comment_count}</Text>
                </View>
                <TouchableOpacity style={s.actionBtn} onPress={() => void sharePost()}>
                  <Ionicons name="share-social-outline" size={19} color="#9ca3af" />
                </TouchableOpacity>
              </View>
            </View>
            <View style={s.commentsHeader}>
              <Ionicons name="chatbubbles-outline" size={15} color="#6b7280" />
              <Text style={s.commentsHeaderText}>Comentarios</Text>
            </View>
          </View>
        }
        renderItem={({ item }) => {
          const cName = item.profiles?.nickname || item.profiles?.full_name || 'Usuario';
          return (
            <View style={s.commentCard}>
              {item.profiles?.avatar_url
                ? <Image source={{ uri: item.profiles.avatar_url }} style={s.commentAvatar} />
                : <View style={[s.commentAvatar, { backgroundColor: PINK, alignItems: 'center', justifyContent: 'center' }]}>
                    <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>{cName[0]?.toUpperCase()}</Text>
                  </View>
              }
              <View style={s.commentBody}>
                <Text style={s.commentAuthor}>{cName}</Text>
                <Text style={s.commentText}>{item.body}</Text>
                <Text style={s.commentTime}>{formatTime(item.created_at)}</Text>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={<View style={s.empty}><Text style={s.emptyText}>Sin comentarios aún. ¡Sé el primero!</Text></View>}
        contentContainerStyle={{ paddingBottom: 80 }}
        showsVerticalScrollIndicator={false}
      />

      {/* Comment input */}
      {token && (
        <View style={s.inputBar}>
          <View style={s.inputAvatar}>
            {profile?.avatar_url
              ? <Image source={{ uri: profile.avatar_url }} style={s.inputAvatarImg} />
              : <View style={[s.inputAvatarImg, { backgroundColor: PINK, alignItems: 'center', justifyContent: 'center' }]}>
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>{name[0]?.toUpperCase()}</Text>
                </View>
            }
          </View>
          <TextInput
            style={s.input} placeholder="Escribe un comentario..."
            placeholderTextColor="#9ca3af" value={body} onChangeText={setBody}
            multiline returnKeyType="send" onSubmitEditing={handleSend}
          />
          <TouchableOpacity onPress={handleSend} disabled={!body.trim() || sending} style={s.sendBtn}>
            {sending
              ? <ActivityIndicator size="small" color={PINK} />
              : <Ionicons name="send" size={20} color={body.trim() ? PINK : '#d1d5db'} />
            }
          </TouchableOpacity>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f3f4f6' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  notFound: { color: '#9ca3af', fontSize: 16 },
  postCard: { backgroundColor: '#fff', padding: 16, marginBottom: 8 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  avatarBg: { width: 44, height: 44, borderRadius: 22, backgroundColor: PINK, alignItems: 'center', justifyContent: 'center' },
  avatarChar: { color: '#fff', fontWeight: '700', fontSize: 18 },
  authorName: { fontWeight: '700', fontSize: 15, color: '#1a1a1a' },
  time: { fontSize: 11, color: '#9ca3af' },
  body: { fontSize: 16, color: '#1f2937', lineHeight: 24, marginBottom: 12 },
  image: { width: '100%', height: 220, borderRadius: 12, marginBottom: 10, backgroundColor: '#f3f4f6' },
  actions: { flexDirection: 'row', gap: 20, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#f3f4f6' },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  actionCount: { fontSize: 13, color: '#9ca3af', fontWeight: '600' },
  commentsHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  commentsHeaderText: { fontSize: 12, fontWeight: '700', color: '#6b7280', textTransform: 'uppercase', letterSpacing: 0.5 },
  commentCard: { flexDirection: 'row', gap: 10, backgroundColor: '#fff', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f9fafb' },
  commentAvatar: { width: 34, height: 34, borderRadius: 17, flexShrink: 0 },
  commentBody: { flex: 1 },
  commentAuthor: { fontWeight: '700', fontSize: 13, color: '#1a1a1a', marginBottom: 2 },
  commentText: { fontSize: 14, color: '#374151', lineHeight: 20 },
  commentTime: { fontSize: 10, color: '#9ca3af', marginTop: 4 },
  empty: { alignItems: 'center', paddingVertical: 40 },
  emptyText: { color: '#9ca3af', fontSize: 14 },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#f0f0f0', paddingHorizontal: 12, paddingVertical: 10 },
  inputAvatar: {},
  inputAvatarImg: { width: 32, height: 32, borderRadius: 16 },
  input: { flex: 1, backgroundColor: '#f3f4f6', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, fontSize: 14, color: '#1a1a1a', maxHeight: 80 },
  sendBtn: { padding: 6 },
});
