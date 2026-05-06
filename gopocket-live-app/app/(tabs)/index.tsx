import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, FlatList, StyleSheet, RefreshControl,
  TouchableOpacity, ActivityIndicator, Image, Alert, ScrollView, Share,
} from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Feather } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthStore, displayName } from '@/lib/store/authStore';
import { supabase } from '@/lib/supabase';
import { likePost, deletePost, Post, fetchNotificationUnreadCount } from '@/lib/api';
import { pickAndUploadStory, type StoryPickSource } from '@/lib/uploadStory';
import { MobileShellDrawer } from '@/components/MobileShellDrawer';
import { openLiveWebPath } from '@/lib/syncWebNavigation';
import { isPostVideoUrl } from '@/lib/postVideoUrl';
import { extractYouTubeIdsFromBody } from '@/lib/extractYouTubeId';
import { FeedYoutubeEmbedNative } from '@/components/FeedYoutubeEmbedNative';
import { useAdminAccent } from '@/lib/theme/adminAccent';

const PINK = '#E91E63';
/** Fondo del feed en web móvil (`app/(app-shell)/page.tsx` + AppShell main). */
const PAGE_BG = '#F0F2F5';
const CARD_BORDER = '#f3f4f6';
const API = process.env.EXPO_PUBLIC_API_URL ?? 'https://live.gopocket.com.mx';
/** Miniaturas del carril de historias: cuadradas 1:1 como la web móvil. */
const STORY_TILE = 76;

/** Misma secuencia lógica que EVENT_TYPES en la web móvil (subset + mismas claves `id`). */
const EVENT_TYPES = [
  { id: 'all', label: 'Todo', icon: 'flame-outline' as const },
  { id: 'venta_live', label: 'Ventas', icon: 'tv-outline' as const },
  { id: 'masterclass', label: 'Masterclass', icon: 'school-outline' as const },
  { id: 'servicio', label: 'Servicios', icon: 'briefcase-outline' as const },
  { id: 'podcast', label: 'Podcast', icon: 'mic-outline' as const },
  { id: 'concierto', label: 'Conciertos', icon: 'musical-notes-outline' as const },
  { id: 'rifa', label: 'Rifas', icon: 'ticket-outline' as const },
  { id: 'beneficencia', label: 'Beneficencia', icon: 'heart-outline' as const },
  { id: 'streamer', label: 'Streamers', icon: 'game-controller-outline' as const },
  { id: 'despacho', label: '21 Black', icon: 'briefcase-outline' as const },
  { id: 'curso', label: 'Cursos', icon: 'book-outline' as const },
] as const;

interface LiveEvent {
  id: string; title: string; thumbnail_url: string | null;
  status: string; viewer_count: number; host_id: string; event_type: string;
  host_avatar: string | null; host_name: string;
}

// ── Stories Bar (misma API que la web: GET /api/stories) ─────────────────────
type StoryFeedUserRow = {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  showVideoBadge: boolean;
};

function StoriesBar({
  profile,
  name,
  token,
  currentUserId,
  feedTick = 0,
  onStoryUploaded,
}: {
  profile: any;
  name: string;
  token: string | null;
  currentUserId: string | null;
  /** Se incrementa en pull-to-refresh del padre para recargar el carril. */
  feedTick?: number;
  onStoryUploaded?: () => void;
}) {
  const [rows, setRows] = useState<StoryFeedUserRow[]>([]);
  const [uploading, setUploading] = useState(false);

  const loadStoryFeed = useCallback(async () => {
    if (!token?.trim()) {
      setRows([]);
      return;
    }
    try {
      const base = API.replace(/\/$/, '');
      const res = await fetch(`${base}/api/stories?only_following=true`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.stories) {
        setRows([]);
        return;
      }
      const raw: any[] = json.stories || [];
      const byUser = new Map<string, { stories: any[]; profile: any }>();
      for (const s of raw) {
        const uid = s.user_id as string;
        if (!byUser.has(uid)) {
          byUser.set(uid, { stories: [], profile: s.profiles });
        }
        byUser.get(uid)!.stories.push(s);
      }
      const out: StoryFeedUserRow[] = [];
      for (const [userId, { stories: uStories, profile: prof }] of byUser) {
        const newest = uStories[0];
        const isVid = newest?.media_type === 'video';
        const coverUrl = isVid ? (newest?.thumbnail_url || null) : (newest?.media_url || null);
        out.push({
          userId,
          displayName: prof?.nickname || prof?.full_name || 'Usuario',
          avatarUrl: prof?.avatar_url ?? null,
          coverUrl,
          showVideoBadge: isVid && Boolean(newest?.thumbnail_url),
        });
      }
      out.sort((a, b) => {
        if (currentUserId) {
          if (a.userId === currentUserId) return -1;
          if (b.userId === currentUserId) return 1;
        }
        return 0;
      });
      setRows(out);
    } catch {
      setRows([]);
    }
  }, [token, currentUserId]);

  useEffect(() => {
    void loadStoryFeed();
  }, [loadStoryFeed, feedTick]);

  const runUpload = async (source: StoryPickSource) => {
    if (!token) return;
    setUploading(true);
    try {
      const r = await pickAndUploadStory(API, token, source);
      if (!r.ok) {
        if (r.error !== 'cancel') Alert.alert('Error', r.error);
        return;
      }
      Alert.alert('Listo', 'Tu historia se publicó.');
      await loadStoryFeed();
      onStoryUploaded?.();
    } finally {
      setUploading(false);
    }
  };

  const openStoryPicker = () => {
    if (!token) {
      Alert.alert('Sesión', 'Inicia sesión para publicar una historia.');
      return;
    }
    if (uploading) return;
    Alert.alert('Nueva historia', 'Elige cómo quieres añadirla', [
      { text: 'Galería (foto o video)', onPress: () => { void runUpload('library'); } },
      { text: 'Cámara — foto', onPress: () => { void runUpload('cameraPhoto'); } },
      { text: 'Cámara — video', onPress: () => { void runUpload('cameraVideo'); } },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  const openUserStoriesOnWeb = (userId: string) => {
    const base = API.replace(/\/$/, '');
    void WebBrowser.openBrowserAsync(`${base}/perfil/${encodeURIComponent(userId)}`);
  };

  const storyInitial = name.trim().charAt(0).toUpperCase() || 'T';

  return (
    <View style={st.cardOuter}>
      <View style={st.cardInner}>
        <View style={st.storiesRow}>
          <TouchableOpacity
            style={st.storyMineWrap}
            onPress={openStoryPicker}
            disabled={uploading}
            activeOpacity={0.88}
            accessibilityLabel="Añadir historia"
          >
            <View style={st.storySquare}>
              {profile?.avatar_url ? (
                <Image source={{ uri: profile.avatar_url }} style={st.storySquareImg} resizeMode="cover" />
              ) : (
                <View style={st.storySquarePh}>
                  <Text style={st.storySquarePhTxt}>{storyInitial}</Text>
                </View>
              )}
            </View>
            <View style={st.storyAddBtn} pointerEvents="none">
              {uploading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Ionicons name="add" size={22} color="#fff" />
              )}
            </View>
          </TouchableOpacity>

          {rows.length === 0 ? (
            <Text style={st.storiesEmpty}>Sigue a alguien para ver sus historias aquí</Text>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={st.storiesScroll}
              contentContainerStyle={st.storiesScrollContent}
            >
              {rows.map((item) => {
                const src = item.coverUrl || item.avatarUrl;
                const initial = item.displayName?.[0]?.toUpperCase() || 'U';
                return (
                  <TouchableOpacity
                    key={item.userId}
                    style={st.storyPeerCol}
                    onPress={() => openUserStoriesOnWeb(item.userId)}
                    activeOpacity={0.85}
                  >
                    <View style={st.storySquareOuter}>
                      <View style={st.storySquare}>
                        {src ? (
                          <Image source={{ uri: src }} style={st.storySquareImg} resizeMode="cover" />
                        ) : (
                          <View style={st.storySquarePhAlt}>
                            <Text style={st.storySquarePhTxtSm}>{initial}</Text>
                          </View>
                        )}
                      </View>
                      {item.showVideoBadge ? (
                        <View style={st.storyVideoBadge}>
                          <Ionicons name="play" size={9} color="#fff" />
                        </View>
                      ) : null}
                    </View>
                    <Text style={st.storyLabel} numberOfLines={1}>
                      {item.displayName.split(' ')[0]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>
      </View>
    </View>
  );
}

// ── Comunidades (paridad con HomeCommunitiesCarousel en web) ────────────────
type CommunityPreview = { id: string; name: string; cover_url: string | null; privacy: string };

function HomeCommunitiesStrip({ token }: { token: string | null }) {
  const router = useRouter();
  const { accent, accentSoft } = useAdminAccent();
  const [list, setList] = useState<CommunityPreview[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const base = API.replace(/\/$/, '');
        const headers: Record<string, string> = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch(`${base}/api/communities?suggested=1&limit=16`, { headers });
        const data = await res.json().catch(() => ({}));
        if (!cancelled) setList(Array.isArray(data.communities) ? data.communities : []);
      } catch {
        if (!cancelled) setList([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [token]);

  if (loading && list.length === 0) {
    return (
      <View style={com.card}>
        <View style={com.headerRow}>
          <Ionicons name="people" size={18} color={accent} />
          <Text style={com.title}>Comunidades</Text>
        </View>
        <Text style={com.loadingTxt}>Cargando comunidades…</Text>
      </View>
    );
  }
  if (list.length === 0) return null;

  return (
    <View style={com.card}>
      <View style={com.headerRow}>
        <Ionicons name="people" size={18} color={accent} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={com.title}>Comunidades</Text>
          <Text style={com.sub} numberOfLines={1}>Grupos públicos — explora o crea desde Comunidad</Text>
        </View>
        <TouchableOpacity onPress={() => router.push('/(tabs)/comunidades' as any)} style={[com.createBtn, { backgroundColor: accent }]}>
          <Text style={com.createBtnTxt}>Ver</Text>
        </TouchableOpacity>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={com.scroll}>
        {list.map((c) => (
          <TouchableOpacity
            key={c.id}
            style={com.tile}
            onPress={() => router.push(`/comunidad/${c.id}` as any)}
            activeOpacity={0.9}
          >
            <View style={[com.cover, { backgroundColor: accentSoft }]}>
              {c.cover_url
                ? <Image source={{ uri: c.cover_url }} style={com.coverImg} />
                : <View style={com.coverPh}><Ionicons name="people" size={28} color="rgba(255,255,255,0.85)" /></View>
              }
            </View>
            <Text style={com.tileName} numberOfLines={2}>{c.name}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

// ── Mini perfil (paridad web móvil: tarjeta “Tu perfil y muro”) ──────────────
function ProfileShortcutCard({ userId, name, avatarUrl }: { userId: string; name: string; avatarUrl: string | null }) {
  const router = useRouter();
  const initial = name[0]?.toUpperCase() || 'U';
  return (
    <TouchableOpacity
      style={psc.card}
      onPress={() => router.push(`/perfil/${userId}` as any)}
      activeOpacity={0.92}
    >
      <View style={psc.avatarWrap}>
        {avatarUrl
          ? <Image source={{ uri: avatarUrl }} style={psc.avatar} />
          : (
            <View style={psc.avatarPh}>
              <Text style={psc.avatarPhTxt}>{initial}</Text>
            </View>
          )
        }
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={psc.name} numberOfLines={1}>{name}</Text>
        <Text style={psc.hint}>Tu perfil y muro →</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color="#d1d5db" />
    </TouchableOpacity>
  );
}

// ── Filtros (misma jerarquía visual que web: barra blanca bajo el header) ───
function FilterPillsRow({ filter, onFilter }: { filter: string; onFilter: (f: string) => void }) {
  return (
    <View style={fp.bar}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={fp.scroll}>
        {EVENT_TYPES.map((item) => {
          const active = filter === item.id;
          const iconName =
            item.id === 'all' ? (active ? ('flame' as const) : item.icon) : item.icon;
          return (
            <TouchableOpacity key={item.id} onPress={() => onFilter(item.id)} style={[fp.pill, active && fp.pillActive]}>
              <Ionicons name={iconName as any} size={14} color={active ? '#fff' : '#374151'} />
              <Text style={[fp.label, active && fp.labelActive]}>{item.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

// ── Lives (paridad web móvil: tarjetas cuadradas + badge, no solo círculo) ───
function LiveEnVivoSection({ lives }: { lives: LiveEvent[] }) {
  const router = useRouter();
  if (lives.length === 0) return null;
  return (
    <View style={ls.cardOuter}>
      <View style={ls.cardInner}>
        <View style={ls.header}>
          <View style={ls.liveIndicator} />
          <Text style={ls.headerText}>En vivo</Text>
          <View style={ls.countBadge}><Text style={ls.countText}>{lives.length}</Text></View>
        </View>
        <FlatList
          data={lives}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyExtractor={i => i.id}
          contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 12, gap: 8 }}
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => router.push(`/evento/${item.id}` as any)}
              style={ls.item}
              activeOpacity={0.9}
            >
              <View style={ls.thumbSquare}>
                {item.thumbnail_url
                  ? <Image source={{ uri: item.thumbnail_url }} style={ls.thumbImg} />
                  : <View style={ls.thumbPh}><Ionicons name="radio" size={22} color="#f87171" /></View>
                }
              </View>
              <Text style={ls.itemTitle} numberOfLines={2}>{item.title}</Text>
            </TouchableOpacity>
          )}
        />
      </View>
    </View>
  );
}

// ── Create Post Box ───────────────────────────────────────────────────────────
function CreatePostBox({ profile, name, onPress }: { profile: any; name: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={cp.wrapOuter} onPress={onPress} activeOpacity={0.85}>
      <View style={cp.wrap}>
      <View style={cp.avatar}>
        {profile?.avatar_url
          ? <Image source={{ uri: profile.avatar_url }} style={cp.avatarImg} />
          : <View style={cp.avatarBg}><Text style={cp.avatarChar}>{name[0]?.toUpperCase()}</Text></View>
        }
      </View>
      <View style={cp.input}>
        <Text style={cp.placeholder}>¿Qué quieres compartir hoy?</Text>
      </View>
      <Ionicons name="image-outline" size={20} color={PINK} />
      </View>
    </TouchableOpacity>
  );
}

// ── Post Card ─────────────────────────────────────────────────────────────────
function postPublicUrl(post: Post): string {
  const base = API.replace(/\/$/, '');
  const nick = post.profiles?.nickname?.replace(/^@+/, '')?.trim();
  const seg = nick || post.user_id;
  return `${base}/perfil/${encodeURIComponent(seg)}/p/${encodeURIComponent(post.id)}`;
}

function PostCard({ post, currentUserId, token, onDelete, onLikeToggle }: {
  post: Post; currentUserId: string | null; token: string;
  onDelete: (id: string) => void; onLikeToggle: (id: string, liked: boolean, count: number) => void;
}) {
  const router = useRouter();
  const [liked, setLiked] = useState(post.liked_by_me);
  const [count, setCount] = useState(post.reaction_count);
  const [liking, setLiking] = useState(false);

  const authorName = post.profiles?.nickname || post.profiles?.full_name || 'Usuario';
  const avatar = post.profiles?.avatar_url;
  const isOwn = currentUserId === post.user_id;

  const sharePost = async () => {
    const url = postPublicUrl(post);
    try {
      await Share.share({ message: url, url });
    } catch {
      /* usuario canceló */
    }
  };

  const handleLike = async () => {
    if (!token || liking) return;
    setLiking(true);
    const newLiked = !liked; const newCount = newLiked ? count + 1 : count - 1;
    setLiked(newLiked); setCount(newCount);
    await likePost(post.id, token);
    onLikeToggle(post.id, newLiked, newCount);
    setLiking(false);
  };

  return (
    <View style={pc.cardOuter}>
      <View style={pc.card}>
      <View style={pc.row}>
        <TouchableOpacity onPress={() => router.push(`/perfil/${post.user_id}` as any)}>
          {avatar
            ? <Image source={{ uri: avatar }} style={pc.avatar} />
            : <View style={pc.avatarBg}><Text style={pc.avatarChar}>{authorName[0]?.toUpperCase()}</Text></View>
          }
        </TouchableOpacity>
        <View style={pc.authorInfo}>
          <Text style={pc.authorName} numberOfLines={1}>{authorName}</Text>
          <Text style={pc.time}>{formatTime(post.created_at)}</Text>
        </View>
        {isOwn && (
          <TouchableOpacity onPress={() => Alert.alert('Eliminar', '¿Estás seguro?', [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Eliminar', style: 'destructive', onPress: async () => { await deletePost(post.id, token); onDelete(post.id); } },
          ])} style={pc.deleteBtn}>
            <Ionicons name="trash-outline" size={15} color="#e11d48" />
          </TouchableOpacity>
        )}
      </View>
      {post.body ? <Text style={pc.body}>{post.body}</Text> : null}
      {extractYouTubeIdsFromBody(post.body).map((ytId) => (
        <FeedYoutubeEmbedNative key={`${post.id}-yt-${ytId}`} videoId={ytId} />
      ))}
      {post.images?.length > 0 && (
        <View style={pc.imagesWrap}>
          {post.images.slice(0, 4).map((img, i) =>
            isPostVideoUrl(img) ? (
              <Video
                key={`v-${i}-${img}`}
                source={{ uri: img }}
                style={[pc.image, post.images.length === 1 && pc.imageFull]}
                useNativeControls
                resizeMode={ResizeMode.COVER}
                shouldPlay={false}
                isMuted
                isLooping={false}
              />
            ) : (
              <Image key={`i-${i}`} source={{ uri: img }} style={[pc.image, post.images.length === 1 && pc.imageFull]} />
            ),
          )}
        </View>
      )}
      <View style={pc.actions}>
        <TouchableOpacity onPress={handleLike} style={pc.actionBtn} disabled={liking}>
          <Ionicons name={liked ? 'heart' : 'heart-outline'} size={20} color={liked ? '#e11d48' : '#9ca3af'} />
          <Text style={[pc.actionCount, liked && { color: '#e11d48' }]}>{count}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.push(`/post/${post.id}` as any)} style={pc.actionBtn}>
          <Ionicons name="chatbubble-outline" size={19} color="#9ca3af" />
          <Text style={pc.actionCount}>{post.comment_count}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={pc.actionBtn} onPress={() => void sharePost()}>
          <Ionicons name="share-social-outline" size={19} color="#9ca3af" />
        </TouchableOpacity>
      </View>
      </View>
    </View>
  );
}

function formatTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'Ahora'; if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

// ── Main Home Screen ──────────────────────────────────────────────────────────
export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { session, profile, signOut } = useAuthStore();
  const token = session?.access_token ?? null;
  const userId = session?.user?.id ?? null;
  const name = displayName(profile, session?.user ?? null);
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [unreadNotif, setUnreadNotif] = useState(0);

  const handleLine =
    profile?.nickname && String(profile.nickname).trim()
      ? `@${String(profile.nickname).replace(/^@+/, '')}`
      : (session?.user?.email ?? '');

  const refreshUnread = useCallback(async () => {
    if (!token) {
      setUnreadNotif(0);
      return;
    }
    const n = await fetchNotificationUnreadCount(token);
    setUnreadNotif(n);
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      void refreshUnread();
    }, [refreshUnread])
  );

  const [posts, setPosts] = useState<Post[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [lives, setLives] = useState<LiveEvent[]>([]);
  const [filter, setFilter] = useState('all');
  const [storyFeedTick, setStoryFeedTick] = useState(0);

  const loadLives = useCallback(async () => {
    let q = supabase
      .from('live_sessions')
      .select('id,title,thumbnail_url,status,viewer_count,host_id,event_type')
      .in('status', ['active', 'live'])
      .order('viewer_count', { ascending: false })
      .limit(10);
    if (filter !== 'all') q = (q as any).eq('event_type', filter);
    const { data } = await q;
    const rows = (data ?? []) as any[];
    const hostIds = [...new Set(rows.map(r => r.host_id).filter(Boolean))];
    let pMap: Record<string, { avatar_url: string | null; name: string }> = {};
    if (hostIds.length) {
      const { data: profs } = await supabase.from('profiles').select('id,avatar_url,nickname,full_name').in('id', hostIds);
      (profs ?? []).forEach((p: any) => { pMap[p.id] = { avatar_url: p.avatar_url, name: p.nickname || p.full_name || 'Anónimo' }; });
    }
    setLives(rows.map(r => ({ ...r, host_avatar: pMap[r.host_id]?.avatar_url ?? null, host_name: pMap[r.host_id]?.name ?? 'Anónimo' })));
  }, [filter]);

  const loadPosts = useCallback(async (p: number, reset = false) => {
    try {
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(`${API}/api/social/posts?page=${p}&mode=global`, {
        headers, signal: controller.signal,
      });
      clearTimeout(timeoutId);
      const data = await res.json().catch(() => ({ posts: [], hasMore: false }));
      setPosts(prev => reset ? (data?.posts ?? []) : [...prev, ...(data?.posts ?? [])]);
      setHasMore(data?.hasMore ?? false);
      setPage(p);
    } catch {
      if (reset) { setPosts([]); setHasMore(false); }
    }
  }, [token]);

  useEffect(() => {
    setLoading(true);
    Promise.all([loadPosts(0, true), loadLives()]).finally(() => setLoading(false));
  }, [token, filter]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadPosts(0, true), loadLives()]);
    setStoryFeedTick((n) => n + 1);
    await refreshUnread();
    setRefreshing(false);
  };

  const onEndReached = async () => {
    if (!hasMore || loadingMore) return;
    setLoadingMore(true);
    await loadPosts(page + 1);
    setLoadingMore(false);
  };

  const ListHeader = () => (
    <View style={{ paddingBottom: 8 }}>
      <StoriesBar
        profile={profile}
        name={name}
        token={token}
        currentUserId={userId}
        feedTick={storyFeedTick}
        onStoryUploaded={onRefresh}
      />
      <HomeCommunitiesStrip token={token} />
      {userId ? (
        <ProfileShortcutCard userId={userId} name={name} avatarUrl={profile?.avatar_url ?? null} />
      ) : null}
      <LiveEnVivoSection lives={lives} />
      {userId ? (
        <CreatePostBox
          profile={profile}
          name={name}
          onPress={() => {
            if (!userId) {
              Alert.alert('Sesión', 'Inicia sesión para publicar en el muro.');
              return;
            }
            void openLiveWebPath('/');
          }}
        />
      ) : null}
      <View style={h.feedHeader}>
        <Ionicons name="flame" size={18} color="#ef4444" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={h.feedHeaderText}>Muro global</Text>
          <Text style={h.feedHeaderSub}>Todas las publicaciones de la comunidad y los muros de perfil</Text>
        </View>
      </View>
    </View>
  );

  if (loading) return <View style={s.safe}><View style={s.center}><ActivityIndicator size="large" color={PINK} /></View></View>;

  return (
    <View style={s.safe}>
      {/* Cabecera alineada con AppShell móvil web: menú + marca + notif + avatar */}
      <View style={[h.header, { paddingTop: Math.max(insets.top, 8) }]}>
        <View style={h.headerLeft}>
          <TouchableOpacity
            style={h.menuBtn}
            onPress={() => setDrawerOpen(true)}
            accessibilityLabel="Abrir menú"
          >
            <Feather name="sidebar" size={22} color="#4b5563" />
          </TouchableOpacity>
          <View style={h.logoMark}>
            <View style={h.logoDot}>
              <Ionicons name="radio" size={14} color="#fff" />
            </View>
            <Text style={h.logoText}>
              <Text style={h.logoDark}>GoPocket </Text>
              <Text style={h.logoPink}>Live</Text>
            </Text>
          </View>
        </View>
        <View style={h.actions}>
          <TouchableOpacity
            style={h.notifWrap}
            onPress={() => router.push('/mi-cuenta/notificaciones' as any)}
            accessibilityLabel="Notificaciones"
          >
            <Ionicons name="notifications-outline" size={20} color="#4b5563" />
            {unreadNotif > 0 ? (
              <View style={h.notifBadge}>
                <Text style={h.notifBadgeTxt}>{unreadNotif > 9 ? '9+' : String(unreadNotif)}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push('/(tabs)/perfil' as any)} style={h.avatarBtn}>
            {profile?.avatar_url
              ? <Image source={{ uri: profile.avatar_url }} style={h.headerAvatar} />
              : <View style={h.headerAvatarBg}><Text style={h.headerAvatarChar}>{name[0]?.toUpperCase()}</Text></View>
            }
          </TouchableOpacity>
        </View>
      </View>

      <FilterPillsRow filter={filter} onFilter={setFilter} />

      <FlatList
        data={posts}
        keyExtractor={item => item.id}
        renderItem={({ item }) => (
          <PostCard post={item} currentUserId={userId} token={token ?? ''}
            onDelete={id => setPosts(p => p.filter(x => x.id !== id))}
            onLikeToggle={(id, liked, count) => setPosts(p => p.map(x => x.id === id ? { ...x, liked_by_me: liked, reaction_count: count } : x))}
          />
        )}
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={
          <View style={s.empty}>
            <Ionicons name="people-outline" size={48} color="#d1d5db" />
            <Text style={s.emptyText}>Aún no hay publicaciones</Text>
            <Text style={s.emptySubtext}>¡Sé el primero en compartir algo!</Text>
          </View>
        }
        ListFooterComponent={loadingMore ? <ActivityIndicator color={PINK} style={{ margin: 16 }} /> : null}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PINK} />}
        onEndReached={onEndReached}
        onEndReachedThreshold={0.3}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      />

      <MobileShellDrawer
        visible={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        router={router}
        token={token}
        userId={userId}
        displayName={name}
        handleLine={handleLine}
        avatarUrl={profile?.avatar_url ?? null}
        onSignOut={signOut}
      />
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PAGE_BG },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: PAGE_BG },
  empty: { alignItems: 'center', paddingTop: 60, paddingBottom: 20 },
  emptyText: { fontSize: 16, fontWeight: '700', color: '#9ca3af', marginTop: 12 },
  emptySubtext: { fontSize: 13, color: '#d1d5db', marginTop: 4 },
});
const h = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 10,
    backgroundColor: '#fff',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e5e7eb',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 },
  menuBtn: { padding: 8, borderRadius: 8 },
  logoMark: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoDot: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: PINK,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: { fontSize: 17, fontWeight: '900' },
  logoDark: { color: '#111827' },
  logoPink: { color: PINK },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  iconBtn: { padding: 8 },
  notifWrap: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  notifBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifBadgeTxt: { color: '#fff', fontSize: 9, fontWeight: '900' },
  avatarBtn: { marginLeft: 2 },
  headerAvatar: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: '#f3f4f6' },
  headerAvatarBg: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: PINK,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#f3f4f6',
  },
  headerAvatarChar: { color: '#fff', fontSize: 14, fontWeight: '800' },
  feedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: '#fff',
    marginBottom: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  feedHeaderText: { fontSize: 13, fontWeight: '800', color: '#111827', textTransform: 'uppercase', letterSpacing: 0.6 },
  feedHeaderSub: { fontSize: 10, color: '#9ca3af', fontWeight: '600', marginTop: 2 },
});
const st = StyleSheet.create({
  cardOuter: { marginTop: 4, marginBottom: 10 },
  cardInner: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  storiesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 12,
    minHeight: STORY_TILE + 28,
  },
  /** Contenedor de “tu” historia + botón + superpuesto */
  storyMineWrap: {
    width: STORY_TILE,
    height: STORY_TILE + 8,
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  storySquareOuter: {
    position: 'relative',
    width: STORY_TILE,
    height: STORY_TILE,
  },
  storySquare: {
    width: STORY_TILE,
    height: STORY_TILE,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: '#f3f4f6',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#e5e7eb',
  },
  storySquareImg: { width: '100%', height: '100%' },
  storySquarePh: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fbcfe8',
  },
  storySquarePhAlt: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fce7f3',
  },
  storySquarePhTxt: { fontSize: 28, fontWeight: '800', color: '#be185d' },
  storySquarePhTxtSm: { fontSize: 22, fontWeight: '800', color: '#db2777' },
  storyAddBtn: {
    position: 'absolute',
    bottom: 0,
    left: '50%',
    marginLeft: -19,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#db2777',
    borderWidth: 3,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  storiesEmpty: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
    color: '#9ca3af',
    lineHeight: 18,
    paddingRight: 4,
    alignSelf: 'center',
  },
  storiesScroll: { flex: 1, maxHeight: STORY_TILE + 22 },
  storiesScrollContent: { alignItems: 'flex-start', gap: 12, paddingRight: 8, paddingBottom: 2 },
  storyPeerCol: { width: STORY_TILE, alignItems: 'center' },
  storyVideoBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.85)',
  },
  storyLabel: {
    fontSize: 10,
    color: '#6b7280',
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 4,
    width: STORY_TILE,
  },
});
const ls = StyleSheet.create({
  cardOuter: { marginBottom: 10 },
  cardInner: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#f3f4f6',
    paddingTop: 10,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, marginBottom: 8 },
  liveIndicator: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#ef4444' },
  headerText: { flex: 1, fontSize: 11, fontWeight: '800', color: '#374151', letterSpacing: 1.2, textTransform: 'uppercase' },
  countBadge: { backgroundColor: '#fef2f2', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
  countText: { fontSize: 10, color: '#ef4444', fontWeight: '800' },
  item: { width: 104, alignItems: 'flex-start', padding: 8, borderRadius: 12, backgroundColor: '#f9fafb' },
  thumbSquare: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#e5e7eb',
    borderWidth: 1,
    borderColor: '#fecaca',
    marginBottom: 6,
  },
  thumbImg: { width: '100%', height: '100%' },
  thumbPh: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 88 },
  itemTitle: { fontSize: 10, color: '#1f2937', fontWeight: '700', lineHeight: 13 },
});
const com = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: 10,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#f3f4f6',
  },
  title: { fontSize: 13, fontWeight: '800', color: '#111827' },
  sub: { fontSize: 10, color: '#9ca3af', marginTop: 1 },
  createBtn: {
    backgroundColor: PINK,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  createBtnTxt: { color: '#fff', fontSize: 11, fontWeight: '800' },
  scroll: { paddingHorizontal: 10, paddingVertical: 10, gap: 10 },
  tile: { width: 148, marginRight: 4 },
  cover: {
    width: '100%',
    aspectRatio: 16 / 10,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#fbcfe8',
    borderWidth: 1,
    borderColor: '#f3f4f6',
  },
  coverImg: { width: '100%', height: '100%' },
  coverPh: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 72 },
  tileName: { marginTop: 6, fontSize: 11, fontWeight: '800', color: '#111827', lineHeight: 14 },
  loadingTxt: { padding: 16, textAlign: 'center', color: '#6b7280', fontSize: 13 },
});
const psc = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#f3f4f6',
    padding: 14,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  avatarWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#fff',
    backgroundColor: '#fce7f3',
  },
  avatar: { width: '100%', height: '100%' },
  avatarPh: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PINK,
  },
  avatarPhTxt: { color: '#fff', fontSize: 16, fontWeight: '800' },
  name: { fontSize: 14, fontWeight: '700', color: '#111827' },
  hint: { fontSize: 11, color: '#9ca3af', marginTop: 2 },
});
const fp = StyleSheet.create({
  bar: {
    backgroundColor: 'rgba(255,255,255,0.98)',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e5e7eb',
    paddingVertical: 8,
  },
  scroll: { paddingHorizontal: 16, alignItems: 'center', flexDirection: 'row' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#f3f4f6',
    marginRight: 8,
  },
  pillActive: { backgroundColor: '#111827' },
  label: { fontSize: 12, fontWeight: '700', color: '#374151' },
  labelActive: { color: '#fff' },
});
const cp = StyleSheet.create({
  wrapOuter: { marginBottom: 10 },
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  avatar: { flexShrink: 0 },
  avatarImg: { width: 38, height: 38, borderRadius: 19 },
  avatarBg: { width: 38, height: 38, borderRadius: 19, backgroundColor: PINK, alignItems: 'center', justifyContent: 'center' },
  avatarChar: { color: '#fff', fontWeight: '700', fontSize: 16 },
  input: { flex: 1, backgroundColor: '#f3f4f6', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9 },
  placeholder: { color: '#9ca3af', fontSize: 14 },
});
const pc = StyleSheet.create({
  cardOuter: { marginBottom: 12 },
  card: {
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  avatar: { width: 40, height: 40, borderRadius: 20, marginRight: 10 },
  avatarBg: { width: 40, height: 40, borderRadius: 20, backgroundColor: PINK, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  avatarChar: { color: '#fff', fontWeight: '700', fontSize: 16 },
  authorInfo: { flex: 1 },
  authorName: { fontWeight: '700', fontSize: 14, color: '#1a1a1a' },
  time: { fontSize: 11, color: '#9ca3af', marginTop: 1 },
  deleteBtn: { padding: 4 },
  body: { fontSize: 15, color: '#1f2937', lineHeight: 22, marginBottom: 10 },
  imagesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 2, marginBottom: 10, borderRadius: 12, overflow: 'hidden' },
  image: { width: 140, height: 140, backgroundColor: '#f3f4f6' },
  imageFull: { width: '100%', height: 240 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#f3f4f6' },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  actionCount: { fontSize: 13, color: '#9ca3af', fontWeight: '600' },
});
