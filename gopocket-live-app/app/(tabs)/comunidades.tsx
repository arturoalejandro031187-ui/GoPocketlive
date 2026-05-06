import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, FlatList, StyleSheet, TouchableOpacity,
  Image, ActivityIndicator, RefreshControl, TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/lib/store/authStore';

const PINK = '#E91E63';

interface Community {
  id: string;
  name: string;
  description: string | null;
  cover_url: string | null;
  member_count: number;
  is_member?: boolean;
}

function CommunityCard({ item, onPress }: { item: Community; onPress: () => void }) {
  return (
    <TouchableOpacity style={c.card} onPress={onPress} activeOpacity={0.85}>
      {/* Cover */}
      <View style={c.cover}>
        {item.cover_url
          ? <Image source={{ uri: item.cover_url }} style={c.coverImg} />
          : <View style={[c.coverImg, c.coverPlaceholder]}>
              <Ionicons name="people" size={32} color="#fff" />
            </View>
        }
        {item.is_member && (
          <View style={c.memberBadge}>
            <Text style={c.memberBadgeText}>✓ Miembro</Text>
          </View>
        )}
      </View>
      {/* Info */}
      <View style={c.info}>
        <Text style={c.name} numberOfLines={1}>{item.name}</Text>
        {item.description ? (
          <Text style={c.desc} numberOfLines={2}>{item.description}</Text>
        ) : null}
        <View style={c.footer}>
          <Ionicons name="people-outline" size={13} color="#9ca3af" />
          <Text style={c.count}>{item.member_count.toLocaleString()} miembros</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

export default function ComunidadesScreen() {
  const { session } = useAuthStore();
  const router = useRouter();
  const [communities, setCommunities] = useState<Community[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('communities')
      .select('id,name,description,cover_url,member_count')
      .order('member_count', { ascending: false })
      .limit(50);

    setCommunities((data as Community[]) ?? []);
  }, []);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const filtered = search
    ? communities.filter(c => c.name.toLowerCase().includes(search.toLowerCase()))
    : communities;

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.header}>
        <Text style={s.title}>Comunidades</Text>
        <View style={s.searchWrap}>
          <Ionicons name="search" size={16} color="#9ca3af" style={{ marginRight: 6 }} />
          <TextInput
            style={s.searchInput}
            placeholder="Buscar comunidades..."
            placeholderTextColor="#9ca3af"
            value={search}
            onChangeText={setSearch}
          />
        </View>
      </View>

      {loading
        ? <View style={s.center}><ActivityIndicator size="large" color={PINK} /></View>
        : <FlatList
            data={filtered}
            keyExtractor={i => i.id}
            numColumns={2}
            columnWrapperStyle={{ gap: 10 }}
            contentContainerStyle={s.list}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PINK} />}
            renderItem={({ item }) => (
              <CommunityCard
                item={item}
                onPress={() => router.push(`/comunidad/${item.id}`)}
              />
            )}
            ListEmptyComponent={
              <View style={s.empty}>
                <Ionicons name="people-outline" size={48} color="#d1d5db" />
                <Text style={s.emptyText}>No se encontraron comunidades</Text>
              </View>
            }
          />
      }
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f3f4f6' },
  header: { backgroundColor: '#fff', padding: 16, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  title: { fontSize: 20, fontWeight: '800', color: '#1a1a1a', marginBottom: 10 },
  searchWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f3f4f6', borderRadius: 10, paddingHorizontal: 10, height: 40 },
  searchInput: { flex: 1, fontSize: 14, color: '#1a1a1a' },
  list: { padding: 12, gap: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 60 },
  empty: { alignItems: 'center', paddingTop: 60 },
  emptyText: { fontSize: 14, color: '#9ca3af', marginTop: 10 },
});

const c = StyleSheet.create({
  card: { flex: 1, backgroundColor: '#fff', borderRadius: 14, overflow: 'hidden', elevation: 2, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 6 },
  cover: { position: 'relative' },
  coverImg: { width: '100%', height: 80, backgroundColor: '#f3f4f6' },
  coverPlaceholder: { backgroundColor: PINK, alignItems: 'center', justifyContent: 'center' },
  memberBadge: { position: 'absolute', top: 6, right: 6, backgroundColor: '#10b981', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  memberBadgeText: { color: '#fff', fontSize: 8, fontWeight: '700' },
  info: { padding: 10 },
  name: { fontSize: 13, fontWeight: '700', color: '#1a1a1a', marginBottom: 3 },
  desc: { fontSize: 11, color: '#6b7280', lineHeight: 15, marginBottom: 6 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  count: { fontSize: 11, color: '#9ca3af' },
});
