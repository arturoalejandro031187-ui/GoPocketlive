import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, FlatList, StyleSheet, TouchableOpacity,
  TextInput, Image, ActivityIndicator, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';

const PINK = '#E91E63';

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
  { id: 'curso', label: 'Cursos', icon: 'book-outline' as const },
] as const;

type StatusType = 'live' | 'upcoming' | 'replay';

interface EventCard {
  id: string;
  title: string;
  thumbnail_url: string | null;
  status: StatusType;
  event_type: string;
  price: number | null;
  viewer_count: number;
  scheduled_at: string | null;
  started_at: string | null;
  host_id: string;
  host_name: string;
  host_avatar: string | null;
}

function StatusBadge({ status }: { status: StatusType }) {
  const c = status === 'live' ? '#ef4444' : status === 'upcoming' ? '#f59e0b' : '#6b7280';
  const l = status === 'live' ? '🔴 EN VIVO' : status === 'upcoming' ? '🕐 PRÓXIMO' : '▶ REPLAY';
  return (
    <View style={[b.badge, { backgroundColor: c }]}>
      <Text style={b.text}>{l}</Text>
    </View>
  );
}
const b = StyleSheet.create({
  badge: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  text: { color: '#fff', fontSize: 8, fontWeight: '900' },
});

function EventCardItem({ item }: { item: EventCard }) {
  const router = useRouter();
  return (
    <TouchableOpacity onPress={() => router.push(`/evento/${item.id}`)} style={ec.card}>
      <View style={ec.thumbWrap}>
        {item.thumbnail_url
          ? <Image source={{ uri: item.thumbnail_url }} style={ec.thumb} />
          : <View style={[ec.thumb, ec.thumbPlaceholder]}>
              <Ionicons name="tv-outline" size={28} color="#d1d5db" />
            </View>
        }
        <View style={ec.badgeWrap}><StatusBadge status={item.status} /></View>
        {item.status === 'live' && (
          <View style={ec.viewers}>
            <Ionicons name="eye" size={10} color="#fff" />
            <Text style={ec.viewersText}>{item.viewer_count.toLocaleString()}</Text>
          </View>
        )}
      </View>
      <View style={ec.info}>
        <Text style={ec.title} numberOfLines={2}>{item.title}</Text>
        <Text style={ec.host} numberOfLines={1}>{item.host_name}</Text>
        <View style={ec.footer}>
          {item.price != null
            ? <Text style={ec.price}>${item.price.toLocaleString('es-MX')}</Text>
            : <Text style={ec.free}>Gratis</Text>}
        </View>
      </View>
    </TouchableOpacity>
  );
}
const ec = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 14, overflow: 'hidden', marginBottom: 12, elevation: 2, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 6 },
  thumbWrap: { position: 'relative' },
  thumb: { width: '100%', height: 160, backgroundColor: '#f3f4f6' },
  thumbPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  badgeWrap: { position: 'absolute', top: 8, left: 8 },
  viewers: { position: 'absolute', bottom: 8, right: 8, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  viewersText: { color: '#fff', fontSize: 9, fontWeight: '700' },
  info: { padding: 12 },
  title: { fontSize: 14, fontWeight: '700', color: '#1a1a1a', marginBottom: 4 },
  host: { fontSize: 12, color: '#6b7280', marginBottom: 6 },
  footer: { flexDirection: 'row', alignItems: 'center' },
  price: { fontSize: 14, fontWeight: '800', color: PINK },
  free: { fontSize: 13, fontWeight: '600', color: '#10b981' },
});

export default function ExplorarScreen() {
  const [events, setEvents] = useState<EventCard[]>([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadEvents = useCallback(async () => {
    let q = supabase
      .from('live_sessions')
      .select('id,title,thumbnail_url,status,event_type,price,viewer_count,host_id,started_at,scheduled_at:created_at')
      .in('status', ['active', 'live', 'ended', 'scheduled'])
      .order('created_at', { ascending: false })
      .limit(60);
    if (filter !== 'all') q = q.eq('event_type', filter);

    const { data } = await q;
    const rows = data ?? [];

    // Get host profiles
    const hostIds = [...new Set(rows.map((r: any) => r.host_id).filter(Boolean))];
    let profileMap: Record<string, { display_name: string; avatar_url: string | null }> = {};
    if (hostIds.length) {
      const { data: profs } = await supabase
        .from('profiles')
        .select('id,full_name,nickname,avatar_url')
        .in('id', hostIds);
      (profs ?? []).forEach((p: any) => {
        profileMap[p.id] = { display_name: p.nickname || p.full_name || 'Anónimo', avatar_url: p.avatar_url };
      });
    }

    const mapped: EventCard[] = rows.map((r: any) => ({
      id: r.id,
      title: r.title || 'Sin título',
      thumbnail_url: r.thumbnail_url,
      status: r.status === 'live' || r.status === 'active' ? 'live'
        : r.status === 'scheduled' ? 'upcoming' : 'replay',
      event_type: r.event_type || 'venta_live',
      price: r.price ?? null,
      viewer_count: r.viewer_count || 0,
      scheduled_at: r.scheduled_at,
      started_at: r.started_at,
      host_id: r.host_id,
      host_name: profileMap[r.host_id]?.display_name ?? 'Anónimo',
      host_avatar: profileMap[r.host_id]?.avatar_url ?? null,
    }));

    mapped.sort((a, b) => {
      const ord = { live: 0, upcoming: 1, replay: 2 };
      return ord[a.status] - ord[b.status];
    });

    setEvents(mapped);
  }, [filter]);

  useEffect(() => {
    setLoading(true);
    loadEvents().finally(() => setLoading(false));
  }, [loadEvents]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadEvents();
    setRefreshing(false);
  };

  const filtered = search
    ? events.filter(e => e.title.toLowerCase().includes(search.toLowerCase()))
    : events;

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      {/* Header */}
      <View style={s.header}>
        <Text style={s.headerTitle}>Explorar eventos</Text>
        <View style={s.searchWrap}>
          <Ionicons name="search" size={16} color="#9ca3af" style={s.searchIcon} />
          <TextInput
            style={s.searchInput}
            placeholder="Buscar eventos, masterclasses..."
            placeholderTextColor="#9ca3af"
            value={search}
            onChangeText={setSearch}
          />
        </View>
      </View>

      {/* Category Pills */}
      <FlatList
        data={EVENT_TYPES as any}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={i => i.id}
        contentContainerStyle={s.pills}
        renderItem={({ item }) => {
          const active = filter === item.id;
          return (
            <TouchableOpacity
              onPress={() => setFilter(item.id)}
              style={[s.pill, active && s.pillActive]}
            >
              <Ionicons name={item.icon as any} size={13} color={active ? '#fff' : '#6b7280'} />
              <Text style={[s.pillText, active && s.pillTextActive]}>{item.label}</Text>
            </TouchableOpacity>
          );
        }}
      />

      {/* Events Grid */}
      {loading
        ? <View style={s.center}><ActivityIndicator color={PINK} size="large" /></View>
        : <FlatList
            data={filtered}
            keyExtractor={i => i.id}
            renderItem={({ item }) => <EventCardItem item={item} />}
            contentContainerStyle={s.list}
            numColumns={1}
            showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PINK} />}
            ListEmptyComponent={
              <View style={s.empty}>
                <Ionicons name="tv-outline" size={48} color="#d1d5db" />
                <Text style={s.emptyText}>No hay eventos en esta categoría</Text>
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
  headerTitle: { fontSize: 20, fontWeight: '800', color: '#1a1a1a', marginBottom: 10 },
  searchWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f3f4f6', borderRadius: 10, paddingHorizontal: 10, height: 40 },
  searchIcon: { marginRight: 6 },
  searchInput: { flex: 1, fontSize: 14, color: '#1a1a1a' },
  pills: { paddingHorizontal: 12, paddingVertical: 8, gap: 6 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, backgroundColor: '#f3f4f6' },
  pillActive: { backgroundColor: '#1a1a1a' },
  pillText: { fontSize: 12, fontWeight: '600', color: '#6b7280' },
  pillTextActive: { color: '#fff' },
  list: { padding: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 60 },
  empty: { alignItems: 'center', paddingTop: 60 },
  emptyText: { fontSize: 14, color: '#9ca3af', marginTop: 10 },
});
