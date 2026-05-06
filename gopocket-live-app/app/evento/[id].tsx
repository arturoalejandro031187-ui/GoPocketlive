import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  Image, ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from '@/lib/supabase';

const PINK = '#E91E63';
const API = process.env.EXPO_PUBLIC_API_URL ?? 'https://live.gopocket.com.mx';

interface LiveSession {
  id: string; title: string; thumbnail_url: string | null;
  status: string; viewer_count: number; event_type: string;
  price: number | null; started_at: string | null;
  host_id: string; host_name: string; host_avatar: string | null;
}

function StatusBadge({ status }: { status: string }) {
  const cfg = status === 'live' || status === 'active'
    ? { color: '#ef4444', label: '🔴 EN VIVO' }
    : status === 'scheduled' ? { color: '#f59e0b', label: '🕐 PRÓXIMO' }
    : { color: '#6b7280', label: '▶ REPLAY' };
  return (
    <View style={[b.badge, { backgroundColor: cfg.color }]}>
      <Text style={b.text}>{cfg.label}</Text>
    </View>
  );
}
const b = StyleSheet.create({
  badge: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  text: { color: '#fff', fontSize: 8, fontWeight: '900' },
});

export default function EventoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const [session_, setSession_] = useState<LiveSession | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id) return;
    const { data } = await supabase
      .from('live_sessions')
      .select('id,title,thumbnail_url,status,viewer_count,event_type,price,started_at,host_id')
      .eq('id', id).maybeSingle();
    if (!data) return;
    const { data: prof } = await supabase
      .from('profiles').select('full_name,nickname,avatar_url').eq('id', (data as any).host_id).maybeSingle();
    setSession_({
      ...(data as any),
      host_name: (prof as any)?.nickname || (prof as any)?.full_name || 'Anónimo',
      host_avatar: (prof as any)?.avatar_url ?? null,
    });
  }, [id]);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  const sessionIdParam = typeof id === 'string' ? id : Array.isArray(id) ? id[0] : '';
  const openLiveInBrowser = useCallback(() => {
    const base = API.replace(/\/+$/, '');
    const sid = String(sessionIdParam || session_?.id || '').trim();
    if (!sid) return;
    void WebBrowser.openBrowserAsync(`${base}/live/${encodeURIComponent(sid)}`);
  }, [sessionIdParam, session_?.id]);

  if (loading) return <View style={s.center}><ActivityIndicator size="large" color={PINK} /></View>;
  if (!session_) return <View style={s.center}><Text style={s.notFound}>Evento no encontrado</Text></View>;

  const isLive = session_.status === 'live' || session_.status === 'active';

  return (
    <View style={s.safe}>
      {/* Thumbnail / video area */}
      <View style={s.videoArea}>
        {session_.thumbnail_url
          ? <Image source={{ uri: session_.thumbnail_url }} style={s.thumbnail} resizeMode="cover" />
          : <View style={s.thumbnailPlaceholder}>
              <Ionicons name="radio" size={48} color="#ef4444" />
              <Text style={s.placeholderText}>Sin vista previa</Text>
            </View>
        }
        <View style={s.videoOverlay}>
          <StatusBadge status={session_.status} />
          {isLive && (
            <View style={s.viewersBadge}>
              <Ionicons name="eye" size={12} color="#fff" />
              <Text style={s.viewersText}>{session_.viewer_count.toLocaleString()}</Text>
            </View>
          )}
        </View>
        {/* Misma sala que la web (`/live/[id]`) — reproductor LiveKit en el navegador integrado */}
        <TouchableOpacity style={s.watchBtn} activeOpacity={0.88} onPress={openLiveInBrowser}>
          <Ionicons name={isLive ? 'radio' : 'play-circle'} size={20} color="#fff" />
          <Text style={s.watchBtnText}>{isLive ? 'Ver en vivo' : 'Ver replay'}</Text>
        </TouchableOpacity>
      </View>

      {/* Details */}
      <View style={s.details}>
        <Text style={s.title}>{session_.title}</Text>

        {/* Host row */}
        <TouchableOpacity
          style={s.hostRow}
          onPress={() => router.push(`/perfil/${session_.host_id}` as any)}
        >
          {session_.host_avatar
            ? <Image source={{ uri: session_.host_avatar }} style={s.hostAvatar} />
            : <View style={[s.hostAvatar, s.hostAvatarBg]}><Text style={s.hostAvatarChar}>{session_.host_name[0]?.toUpperCase()}</Text></View>
          }
          <View>
            <Text style={s.hostName}>{session_.host_name}</Text>
            <Text style={s.hostSub}>Ver perfil →</Text>
          </View>
        </TouchableOpacity>

        {session_.price != null && (
          <View style={s.priceRow}>
            <Ionicons name="pricetag" size={16} color={PINK} />
            <Text style={s.price}>${session_.price.toLocaleString('es-MX')} MXN</Text>
          </View>
        )}

        {/* Actions */}
        <View style={s.actions}>
          <TouchableOpacity style={s.actionBtn}>
            <Ionicons name="heart-outline" size={22} color="#6b7280" />
            <Text style={s.actionLabel}>Me gusta</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.actionBtn}>
            <Ionicons name="share-social-outline" size={22} color="#6b7280" />
            <Text style={s.actionLabel}>Compartir</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.actionBtn}>
            <Ionicons name="bookmark-outline" size={22} color="#6b7280" />
            <Text style={s.actionLabel}>Guardar</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Info box */}
      <View style={s.infoBox}>
        <View style={s.infoRow}>
          <Ionicons name="calendar-outline" size={16} color="#9ca3af" />
          <Text style={s.infoText}>
            {session_.started_at
              ? new Date(session_.started_at).toLocaleDateString('es-MX', { day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' })
              : 'Fecha no disponible'
            }
          </Text>
        </View>
        <View style={s.infoRow}>
          <Ionicons name="layers-outline" size={16} color="#9ca3af" />
          <Text style={s.infoText}>{session_.event_type.replace('_', ' ')}</Text>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f3f4f6' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  notFound: { color: '#9ca3af', fontSize: 16 },
  videoArea: { position: 'relative', width: '100%', aspectRatio: 16/9, backgroundColor: '#0f0f0f' },
  thumbnail: { width: '100%', height: '100%' },
  thumbnailPlaceholder: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', gap: 8 },
  placeholderText: { color: '#9ca3af', fontSize: 14 },
  videoOverlay: { position: 'absolute', top: 10, left: 10, flexDirection: 'row', gap: 8, alignItems: 'center' },
  viewersBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  viewersText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  watchBtn: {
    position: 'absolute', bottom: 12, right: 12,
    backgroundColor: PINK, borderRadius: 20,
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 16, paddingVertical: 10,
    shadowColor: PINK, shadowOpacity: 0.5, shadowRadius: 8, elevation: 6,
  },
  watchBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  details: { backgroundColor: '#fff', padding: 16, marginBottom: 8 },
  title: { fontSize: 18, fontWeight: '800', color: '#1a1a1a', marginBottom: 12 },
  hostRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  hostAvatar: { width: 42, height: 42, borderRadius: 21 },
  hostAvatarBg: { backgroundColor: PINK, alignItems: 'center', justifyContent: 'center' },
  hostAvatarChar: { color: '#fff', fontWeight: '700', fontSize: 16 },
  hostName: { fontWeight: '700', fontSize: 14, color: '#1a1a1a' },
  hostSub: { fontSize: 12, color: PINK },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 14 },
  price: { fontSize: 18, fontWeight: '800', color: PINK },
  actions: { flexDirection: 'row', gap: 24 },
  actionBtn: { alignItems: 'center', gap: 4 },
  actionLabel: { fontSize: 11, color: '#6b7280' },
  infoBox: { backgroundColor: '#fff', padding: 16, gap: 10 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  infoText: { fontSize: 13, color: '#6b7280' },
});
