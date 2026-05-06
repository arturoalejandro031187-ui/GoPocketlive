import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity, Alert,
  Image, ActivityIndicator, RefreshControl, TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useAuthStore, displayName, profileFromApiPayload } from '@/lib/store/authStore';
import { supabase } from '@/lib/supabase';
import { fetchPosts, Post } from '@/lib/api';
import { openLiveWebPath } from '@/lib/syncWebNavigation';

const PINK = '#E91E63';

export default function PerfilScreen() {
  const { session, profile, loadProfile, setProfile } = useAuthStore();
  const router = useRouter();
  const name = displayName(profile, session?.user ?? null);
  const token = session?.access_token ?? null;

  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState({ posts: 0, followers: 0, following: 0 });
  const [savingProfile, setSavingProfile] = useState(false);
  const [editFirstName, setEditFirstName] = useState(profile?.first_name ?? '');
  const [editLastPaternal, setEditLastPaternal] = useState((profile?.last_name || '').trim().split(/\s+/).filter(Boolean)[0] || '');
  const [editLastMaternal, setEditLastMaternal] = useState((profile?.last_name || '').trim().split(/\s+/).filter(Boolean).slice(1).join(' '));
  const [editNickname, setEditNickname] = useState(profile?.nickname ?? '');
  const [editPhone, setEditPhone] = useState(profile?.phone ?? '');
  const loadMyPosts = useCallback(async () => {
    if (!session?.user?.id || !token) return;
    const res = await fetch(
      `${process.env.EXPO_PUBLIC_API_URL}/api/social/posts?userId=${session.user.id}&page=0`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const data = await res.json().catch(() => ({}));
    setPosts(data?.posts ?? []);
  }, [session?.user?.id, token]);

  const loadStats = useCallback(async () => {
    if (!session?.user?.id) return;
    const [postsRes, followRes] = await Promise.all([
      supabase.from('posts').select('id', { count: 'exact' }).eq('user_id', session.user.id),
      supabase.from('follows').select('follower_id,following_id', { count: 'exact' }).eq('following_id', session.user.id),
    ]);
    setStats({
      posts: postsRes.count ?? 0,
      followers: followRes.count ?? 0,
      following: 0,
    });
  }, [session?.user?.id]);

  useEffect(() => {
    Promise.all([loadMyPosts(), loadStats()]).finally(() => setLoading(false));
  }, [token]);

  useEffect(() => {
    setEditFirstName(profile?.first_name ?? '');
    setEditNickname(profile?.nickname ?? '');
    setEditPhone(profile?.phone ?? '');
    const parts = (profile?.last_name || '').trim().split(/\s+/).filter(Boolean);
    setEditLastPaternal(parts[0] || '');
    setEditLastMaternal(parts.slice(1).join(' '));
  }, [profile?.first_name, profile?.last_name, profile?.nickname, profile?.phone]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadMyPosts(), loadStats(), loadProfile(session?.user?.id ?? '')]);
    setRefreshing(false);
  };

  const handleEditAvatar = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true, aspect: [1, 1], quality: 0.8,
    });
    if (result.canceled || !result.assets[0]) return;
    // Upload to Supabase storage
    const uri = result.assets[0].uri;
    const filename = `avatar-${session?.user?.id}-${Date.now()}.jpg`;
    const blob = await (await fetch(uri)).blob();
    const { data, error } = await supabase.storage
      .from('avatars')
      .upload(filename, blob, { contentType: 'image/jpeg', upsert: true });
    if (error) return;
    const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(filename);
    await supabase.from('profiles').update({ avatar_url: urlData.publicUrl }).eq('id', session?.user?.id);
    setProfile({ ...profile!, avatar_url: urlData.publicUrl });
  };

  const saveProfile = async () => {
    if (!session?.access_token) return;
    if (!editFirstName.trim() || !editLastPaternal.trim() || !editLastMaternal.trim() || !editNickname.trim() || !editPhone.trim()) {
      Alert.alert('Error', 'Completa nombre(s), apellidos, apodo y teléfono.');
      return;
    }
    setSavingProfile(true);
    try {
      const res = await fetch(`${process.env.EXPO_PUBLIC_API_URL}/api/profile`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          first_name: editFirstName.trim(),
          last_name: `${editLastPaternal} ${editLastMaternal}`.trim(),
          nickname: editNickname.trim(),
          phone: editPhone.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        Alert.alert('Error', data?.error || 'No se pudo guardar el perfil.');
        return;
      }
      const merged = profileFromApiPayload(data?.profile as Record<string, unknown> | undefined);
      if (merged) setProfile(merged);
      else await loadProfile(session.user.id);
      Alert.alert('Listo', 'Perfil actualizado.');
    } catch {
      Alert.alert('Error', 'No se pudo guardar.');
    } finally {
      setSavingProfile(false);
    }
  };

  const initChar = name[0]?.toUpperCase() ?? 'U';

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PINK} />}
      >
        {/* Header row */}
        <View style={s.header}>
          <Text style={s.headerTitle}>Mi perfil</Text>
          <TouchableOpacity onPress={() => void openLiveWebPath('/dashboard/perfil')} style={s.editBtn}>
            <Ionicons name="create-outline" size={18} color={PINK} />
            <Text style={s.editBtnText}>Editar</Text>
          </TouchableOpacity>
        </View>

        {/* Profile hero */}
        <View style={s.hero}>
          <TouchableOpacity onPress={handleEditAvatar} style={s.avatarTouch}>
            {profile?.avatar_url
              ? <Image source={{ uri: profile.avatar_url }} style={s.avatar} />
              : <View style={s.avatarPlaceholder}><Text style={s.avatarChar}>{initChar}</Text></View>
            }
            <View style={s.cameraIcon}>
              <Ionicons name="camera" size={12} color="#fff" />
            </View>
          </TouchableOpacity>

          <Text style={s.name}>{name}</Text>
          {profile?.nickname && <Text style={s.nickname}>@{profile.nickname}</Text>}
          {profile?.bio && <Text style={s.bio}>{profile.bio}</Text>}

          {/* Stats row */}
          <View style={s.statsRow}>
            <View style={s.stat}>
              <Text style={s.statNum}>{stats.posts}</Text>
              <Text style={s.statLabel}>Posts</Text>
            </View>
            <View style={s.statDivider} />
            <View style={s.stat}>
              <Text style={s.statNum}>{stats.followers}</Text>
              <Text style={s.statLabel}>Seguidores</Text>
            </View>
            <View style={s.statDivider} />
            <View style={s.stat}>
              <Text style={s.statNum}>{stats.following}</Text>
              <Text style={s.statLabel}>Siguiendo</Text>
            </View>
          </View>
        </View>

        {/* Posts section */}
        <View style={s.postsSection}>
          <View style={s.editCard}>
            <Text style={s.editTitle}>Datos de registro</Text>
            <Text style={s.editHint}>Puedes actualizar nombre(s) y apellidos cuando quieras; guarda con el botón de abajo.</Text>

            <Text style={s.inputLabel}>Nombre(s)</Text>
            <TextInput style={s.input} value={editFirstName} onChangeText={setEditFirstName} />

            <Text style={s.inputLabel}>Apellido paterno</Text>
            <TextInput style={s.input} value={editLastPaternal} onChangeText={setEditLastPaternal} />

            <Text style={s.inputLabel}>Apellido materno</Text>
            <TextInput style={s.input} value={editLastMaternal} onChangeText={setEditLastMaternal} />

            <Text style={s.inputLabel}>Apodo</Text>
            <TextInput style={s.input} value={editNickname} onChangeText={setEditNickname} autoCapitalize="none" />

            <Text style={s.inputLabel}>Correo electrónico</Text>
            <TextInput style={[s.input, s.inputLocked]} editable={false} value={session?.user?.email ?? ''} />

            <Text style={s.inputLabel}>Teléfono</Text>
            <TextInput style={s.input} value={editPhone} onChangeText={setEditPhone} keyboardType="phone-pad" />

            <TouchableOpacity onPress={saveProfile} disabled={savingProfile} style={[s.saveBtn, savingProfile && { opacity: 0.65 }]}>
              {savingProfile ? <ActivityIndicator color="#fff" /> : <Text style={s.saveBtnText}>Guardar perfil</Text>}
            </TouchableOpacity>
          </View>

          <View style={s.postsHeader}>
            <Ionicons name="grid-outline" size={16} color="#6b7280" />
            <Text style={s.postsHeaderText}>Mis publicaciones</Text>
          </View>

          {loading
            ? <ActivityIndicator color={PINK} style={{ margin: 24 }} />
            : posts.length === 0
              ? <View style={s.empty}>
                  <Ionicons name="document-text-outline" size={40} color="#d1d5db" />
                  <Text style={s.emptyText}>Aún no tienes publicaciones</Text>
                </View>
              : posts.map(post => (
                  <TouchableOpacity
                    key={post.id}
                    style={s.postItem}
                    onPress={() => router.push(`/post/${post.id}`)}
                  >
                    {post.body ? <Text style={s.postBody} numberOfLines={3}>{post.body}</Text> : null}
                    {post.images?.length > 0 && (
                      <Image source={{ uri: post.images[0] }} style={s.postImage} />
                    )}
                    <View style={s.postFooter}>
                      <Text style={s.postTime}>{formatTime(post.created_at)}</Text>
                      <View style={s.postStats}>
                        <Ionicons name="heart" size={12} color={post.liked_by_me ? '#ef4444' : '#9ca3af'} />
                        <Text style={s.postStatNum}>{post.reaction_count}</Text>
                        <Ionicons name="chatbubble-outline" size={12} color="#9ca3af" />
                        <Text style={s.postStatNum}>{post.comment_count}</Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                ))
          }
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function formatTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'Ahora';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f3f4f6' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  headerTitle: { fontSize: 20, fontWeight: '800', color: '#1a1a1a' },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#fff0f5', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  editBtnText: { fontSize: 13, fontWeight: '700', color: PINK },
  hero: { backgroundColor: '#fff', alignItems: 'center', paddingVertical: 28, paddingHorizontal: 24, marginBottom: 8 },
  avatarTouch: { position: 'relative', marginBottom: 14 },
  avatar: { width: 90, height: 90, borderRadius: 45, borderWidth: 3, borderColor: PINK },
  avatarPlaceholder: { width: 90, height: 90, borderRadius: 45, backgroundColor: PINK, alignItems: 'center', justifyContent: 'center' },
  avatarChar: { color: '#fff', fontSize: 36, fontWeight: '900' },
  cameraIcon: { position: 'absolute', bottom: 0, right: 0, width: 24, height: 24, borderRadius: 12, backgroundColor: PINK, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
  name: { fontSize: 20, fontWeight: '800', color: '#1a1a1a', marginBottom: 2 },
  nickname: { fontSize: 14, color: '#9ca3af', marginBottom: 6 },
  bio: { fontSize: 14, color: '#4b5563', textAlign: 'center', lineHeight: 20, marginBottom: 16 },
  statsRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f9fafb', borderRadius: 14, paddingVertical: 14, paddingHorizontal: 20, gap: 20, width: '100%' },
  stat: { flex: 1, alignItems: 'center' },
  statNum: { fontSize: 18, fontWeight: '800', color: '#1a1a1a' },
  statLabel: { fontSize: 11, color: '#9ca3af', marginTop: 1 },
  statDivider: { width: 1, height: 32, backgroundColor: '#e5e7eb' },
  postsSection: { backgroundColor: '#fff' },
  editCard: { margin: 14, borderWidth: 1, borderColor: '#f0f0f0', borderRadius: 14, padding: 14, backgroundColor: '#fafafa' },
  editTitle: { fontSize: 14, fontWeight: '800', color: '#111827' },
  editHint: { fontSize: 11, color: '#6b7280', marginTop: 2, marginBottom: 8 },
  inputLabel: { fontSize: 12, color: '#374151', fontWeight: '700', marginTop: 6, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: '#111827', backgroundColor: '#fff' },
  inputLocked: { backgroundColor: '#f3f4f6', color: '#6b7280' },
  saveBtn: { marginTop: 12, borderRadius: 10, backgroundColor: PINK, alignItems: 'center', justifyContent: 'center', paddingVertical: 12 },
  saveBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  postsHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  postsHeaderText: { fontSize: 13, fontWeight: '700', color: '#6b7280', textTransform: 'uppercase', letterSpacing: 0.5 },
  empty: { alignItems: 'center', paddingVertical: 40 },
  emptyText: { fontSize: 14, color: '#9ca3af', marginTop: 10 },
  postItem: { padding: 16, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  postBody: { fontSize: 14, color: '#1f2937', lineHeight: 21, marginBottom: 8 },
  postImage: { width: '100%', height: 160, borderRadius: 10, marginBottom: 8, backgroundColor: '#f3f4f6' },
  postFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  postTime: { fontSize: 11, color: '#9ca3af' },
  postStats: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  postStatNum: { fontSize: 11, color: '#9ca3af' },
});
