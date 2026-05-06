import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  Image, ActivityIndicator, RefreshControl,
} from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/lib/store/authStore';
import { isPostVideoUrl } from '@/lib/postVideoUrl';

const PINK = '#E91E63';
const API = process.env.EXPO_PUBLIC_API_URL ?? 'https://live.gopocket.com.mx';

function isPostVideoUrl(url: string): boolean {
  const raw = String(url || '').toLowerCase();
  const path = raw.split('?')[0] || raw;
  return /\.(mp4|webm|ogg|ogv)$/.test(path);
}

function isPostVideoPosterUrl(url: string): boolean {
  return /(?:\?|&)gpVideoPoster=1(?:&|$)/i.test(String(url || ''));
}

function stripVideoPosterSidecar(urls: string[]): string[] {
  if (urls.length < 2) return urls;
  const first = urls[0] || '';
  if (!isPostVideoUrl(first)) return urls;
  return urls.filter((u, i) => !(i > 0 && isPostVideoPosterUrl(u)));
}

function getPostVideoPosterUrl(rawImages: string[], videoUrl: string): string | null {
  const v = String(videoUrl || '');
  for (let i = 0; i < rawImages.length - 1; i++) {
    if (String(rawImages[i] || '') !== v) continue;
    const next = String(rawImages[i + 1] || '').trim();
    if (isPostVideoPosterUrl(next)) return next;
  }
  return null;
}

function profileWallPostThumbMeta(images: unknown): { thumbUrl: string; isVideo: boolean } | null {
  const full = (Array.isArray(images) ? images : [])
    .map((x) => String(x || '').trim())
    .filter(Boolean);
  if (!full.length) return null;
  const first = full[0];
  if (isPostVideoUrl(first)) {
    const poster = getPostVideoPosterUrl(full, first);
    return { thumbUrl: poster || first, isVideo: true };
  }
  const stripped = stripVideoPosterSidecar(full);
  const vis = stripped[0];
  if (!vis || isPostVideoPosterUrl(vis)) return null;
  if (isPostVideoUrl(vis)) {
    const poster = getPostVideoPosterUrl(full, vis);
    return { thumbUrl: poster || vis, isVideo: true };
  }
  return { thumbUrl: vis, isVideo: false };
}

interface LiveProfile {
  id: string; full_name: string | null; nickname: string | null;
  avatar_url: string | null; bio: string | null;
  avatar_ring_color: string | null;
  follower_count: number; following_count: number; post_count: number;
  is_following: boolean;
}

export default function PublicProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuthStore();
  const token = session?.access_token ?? null;
  const [profile, setProfile] = useState<LiveProfile | null>(null);
  const [posts, setPosts] = useState<any[]>([]);
  const [photoPosts, setPhotoPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [following, setFollowing] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);
  const router = useRouter();

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const uid = encodeURIComponent(id);
      const [profRes, postsRes, photosRes] = await Promise.all([
        fetch(`${API}/api/profile?userId=${uid}`, { headers }),
        fetch(`${API}/api/social/posts?userId=${uid}&page=0&mode=profile`, { headers }),
        fetch(`${API}/api/social/posts?userId=${uid}&page=0&mode=profile&has_images=1`, { headers }),
      ]);
      const profData = await profRes.json().catch(() => null);
      const postsData = await postsRes.json().catch(() => ({ posts: [] }));
      const photosData = await photosRes.json().catch(() => ({ posts: [] }));
      if (profData) { setProfile(profData); setFollowing(profData.is_following ?? false); }
      setPosts(postsData?.posts ?? []);
      setPhotoPosts(photosData?.posts ?? []);
    } catch (e) { console.warn('[PublicProfile] load error:', e); }
  }, [id, token]);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  const handleFollow = async () => {
    if (!token || !id || followLoading) return;
    setFollowLoading(true);
    try {
      const method = following ? 'DELETE' : 'POST';
      await fetch(`${API}/api/social/follow/${id}`, {
        method, headers: { Authorization: `Bearer ${token}` },
      });
      setFollowing(!following);
      setProfile(p => p ? { ...p, follower_count: p.follower_count + (following ? -1 : 1) } : p);
    } finally { setFollowLoading(false); }
  };

  if (loading) return <View style={s.center}><ActivityIndicator size="large" color={PINK} /></View>;
  if (!profile) return <View style={s.center}><Text style={s.notFound}>Perfil no encontrado</Text></View>;

  const name = profile.nickname || profile.full_name || 'Usuario';
  const initChar = name[0]?.toUpperCase() ?? 'U';
  const isOwnProfile = session?.user?.id === id;

  return (
    <ScrollView style={s.safe} refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={PINK} />}>
      {/* Cover gradient */}
      <View style={s.cover} />

      {/* Avatar + info */}
      <View style={s.hero}>
        <View style={[s.avatarRing, { borderColor: profile.avatar_ring_color ?? PINK }]}>
          {profile.avatar_url
            ? <Image source={{ uri: profile.avatar_url }} style={s.avatar} />
            : <View style={s.avatarBg}><Text style={s.avatarChar}>{initChar}</Text></View>
          }
        </View>
        <Text style={s.name}>{name}</Text>
        {profile.nickname && <Text style={s.handle}>@{profile.nickname}</Text>}
        {profile.bio && <Text style={s.bio}>{profile.bio}</Text>}

        {/* Stats */}
        <View style={s.statsRow}>
          {[['posts', profile.post_count], ['seguidores', profile.follower_count], ['siguiendo', profile.following_count]].map(([label, val]) => (
            <View key={label as string} style={s.stat}>
              <Text style={s.statNum}>{val}</Text>
              <Text style={s.statLabel}>{label}</Text>
            </View>
          ))}
        </View>

        {/* Action buttons */}
        {!isOwnProfile && (
          <View style={s.btnRow}>
            <TouchableOpacity
              style={[s.followBtn, following && s.followingBtn]}
              onPress={handleFollow} disabled={followLoading}
            >
              {followLoading
                ? <ActivityIndicator size="small" color={following ? '#6b7280' : '#fff'} />
                : <Text style={[s.followBtnText, following && s.followingBtnText]}>
                    {following ? 'Siguiendo' : 'Seguir'}
                  </Text>
              }
            </TouchableOpacity>
            <TouchableOpacity style={s.msgBtn}>
              <Ionicons name="chatbubble-outline" size={18} color="#6b7280" />
              <Text style={s.msgBtnText}>Mensaje</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Fotos del muro (misma API que la web: has_images + mode=profile) */}
      <View style={s.photosSection}>
        <View style={s.photosHeader}>
          <Ionicons name="images-outline" size={16} color="#6b7280" />
          <Text style={s.photosHeaderText}>Fotos</Text>
        </View>
        {photoPosts.length === 0 ? (
          <View style={s.photosEmpty}>
            <Text style={s.photosEmptyText}>Sin fotos en el muro público.</Text>
          </View>
        ) : (
          <View style={s.photoGrid}>
            {photoPosts.map((post) => {
              const meta = profileWallPostThumbMeta(post.images);
              if (!meta) return null;
              return (
                <TouchableOpacity
                  key={post.id}
                  style={s.photoCell}
                  onPress={() => router.push(`/post/${post.id}` as any)}
                  activeOpacity={0.85}
                >
                  {meta.isVideo && isPostVideoUrl(meta.thumbUrl) ? (
                    <Video
                      source={{ uri: meta.thumbUrl }}
                      style={s.photoThumb}
                      resizeMode={ResizeMode.COVER}
                      isMuted
                      shouldPlay={false}
                      isLooping={false}
                      useNativeControls={false}
                    />
                  ) : (
                    <Image source={{ uri: meta.thumbUrl }} style={s.photoThumb} />
                  )}
                  {meta.isVideo ? (
                    <View style={s.photoVideoBadge} pointerEvents="none">
                      <View style={s.photoVideoBadgeInner}>
                        <Ionicons name="play" size={14} color="#fff" />
                      </View>
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>

      {/* Posts */}
      <View style={s.postsSection}>
        <View style={s.postsHeader}>
          <Ionicons name="grid-outline" size={15} color="#6b7280" />
          <Text style={s.postsHeaderText}>Publicaciones</Text>
        </View>
        {posts.length === 0
          ? <View style={s.empty}><Text style={s.emptyText}>Sin publicaciones aún</Text></View>
          : posts.map(post => (
            <TouchableOpacity key={post.id} style={s.postItem} onPress={() => router.push(`/post/${post.id}` as any)}>
              {post.body ? <Text style={s.postBody} numberOfLines={3}>{post.body}</Text> : null}
              {post.images?.[0] && <Image source={{ uri: post.images[0] }} style={s.postImg} />}
              <View style={s.postFooter}>
                <Ionicons name="heart" size={12} color={post.liked_by_me ? '#e11d48' : '#9ca3af'} />
                <Text style={s.postStat}>{post.reaction_count}</Text>
                <Ionicons name="chatbubble-outline" size={12} color="#9ca3af" />
                <Text style={s.postStat}>{post.comment_count}</Text>
              </View>
            </TouchableOpacity>
          ))
        }
      </View>
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f3f4f6' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 80 },
  notFound: { color: '#9ca3af', fontSize: 16 },
  cover: { height: 130, backgroundColor: PINK, opacity: 0.15 },
  hero: { backgroundColor: '#fff', alignItems: 'center', paddingHorizontal: 24, paddingBottom: 20, marginBottom: 8 },
  avatarRing: { width: 90, height: 90, borderRadius: 45, borderWidth: 3, padding: 3, marginTop: -40, marginBottom: 10 },
  avatar: { width: '100%', height: '100%', borderRadius: 40 },
  avatarBg: { width: '100%', height: '100%', borderRadius: 40, backgroundColor: PINK, alignItems: 'center', justifyContent: 'center' },
  avatarChar: { color: '#fff', fontSize: 32, fontWeight: '900' },
  name: { fontSize: 20, fontWeight: '800', color: '#1a1a1a', marginBottom: 2 },
  handle: { fontSize: 14, color: '#9ca3af', marginBottom: 6 },
  bio: { fontSize: 14, color: '#4b5563', textAlign: 'center', lineHeight: 20, marginBottom: 14 },
  statsRow: { flexDirection: 'row', gap: 24, marginBottom: 16 },
  stat: { alignItems: 'center' },
  statNum: { fontSize: 18, fontWeight: '800', color: '#1a1a1a' },
  statLabel: { fontSize: 11, color: '#9ca3af', textTransform: 'capitalize' },
  btnRow: { flexDirection: 'row', gap: 10 },
  followBtn: { backgroundColor: PINK, borderRadius: 12, paddingHorizontal: 28, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  followingBtn: { backgroundColor: '#f3f4f6', borderWidth: 1, borderColor: '#e5e7eb' },
  followBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  followingBtnText: { color: '#6b7280' },
  msgBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 12, paddingHorizontal: 18, paddingVertical: 10 },
  msgBtnText: { fontSize: 14, color: '#6b7280', fontWeight: '600' },
  photosSection: { backgroundColor: '#fff', marginBottom: 8 },
  photosHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  photosHeaderText: { fontSize: 12, fontWeight: '700', color: '#6b7280', textTransform: 'uppercase', letterSpacing: 0.5 },
  photosEmpty: { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 16 },
  photosEmptyText: { color: '#9ca3af', fontSize: 14 },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  photoCell: { width: '33.333%', aspectRatio: 1, padding: 0.5, position: 'relative' },
  photoThumb: { width: '100%', height: '100%', backgroundColor: '#e5e7eb' },
  photoVideoBadge: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoVideoBadgeInner: {
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  postsSection: { backgroundColor: '#fff' },
  postsHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  postsHeaderText: { fontSize: 12, fontWeight: '700', color: '#6b7280', textTransform: 'uppercase', letterSpacing: 0.5 },
  empty: { alignItems: 'center', paddingVertical: 40 },
  emptyText: { color: '#9ca3af', fontSize: 14 },
  postItem: { padding: 16, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  postBody: { fontSize: 14, color: '#1f2937', lineHeight: 21, marginBottom: 8 },
  postImg: { width: '100%', height: 180, borderRadius: 10, marginBottom: 8, backgroundColor: '#f3f4f6' },
  postFooter: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  postStat: { fontSize: 11, color: '#9ca3af', marginRight: 6 },
});
