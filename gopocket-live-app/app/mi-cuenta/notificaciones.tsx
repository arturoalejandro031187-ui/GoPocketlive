import { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '@/lib/store/authStore';
import {
  fetchNotifications,
  markNotificationRead,
  markNotificationsReadBatch,
  AppNotification,
} from '@/lib/api';
import * as Notifications from 'expo-notifications';
import { useAdminAccent } from '@/lib/theme/adminAccent';

const PINK = '#E91E63';

const TYPE_META: Record<string, { icon: keyof typeof Ionicons.glyphMap; color: string; label: string }> = {
  new_comment: { icon: 'chatbubble', color: '#3b82f6', label: 'Comentario' },
  new_like: { icon: 'heart', color: '#e11d48', label: 'Me gusta' },
  new_follower: { icon: 'person-add', color: PINK, label: 'Nuevo seguidor' },
  new_live: { icon: 'radio', color: '#ef4444', label: 'Live iniciado' },
  live_started: { icon: 'radio', color: '#ef4444', label: 'En vivo ahora' },
  social_follow: { icon: 'person-add', color: PINK, label: 'Nuevo seguidor' },
  social_post_like: { icon: 'heart', color: '#e11d48', label: 'Me gusta' },
  social_post_comment: { icon: 'chatbubble', color: '#3b82f6', label: 'Comentario' },
  gomart_listing_question: { icon: 'chatbubbles', color: '#db2777', label: 'GoMart' },
  gomart_listing_answer: { icon: 'chatbubbles', color: '#db2777', label: 'GoMart' },
  default: { icon: 'notifications', color: '#6b7280', label: 'Notificación' },
};

function kindOf(n: AppNotification): string {
  return String(n.data?.kind ?? n.kind ?? n.type ?? '').trim().toLowerCase();
}

function restTitle(title: string | null | undefined, actorName: string): string {
  const t = (title || '').trim();
  const a = actorName.trim();
  if (!a || !t) return t || '';
  const stripped = t.replace(new RegExp(`^\\s*${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`), '').trim();
  return stripped || t;
}

function formatTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'Ahora';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

export default function NotificacionesScreen() {
  const { accent, accentSoft } = useAdminAccent();
  const { session } = useAuthStore();
  const token = session?.access_token ?? null;
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    const notifs = await fetchNotifications(token);
    setNotifications(notifs);
    await Notifications.setBadgeCountAsync(0);
  }, [token]);

  useEffect(() => {
    void load().finally(() => setLoading(false));
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const handleRead = async (id: string) => {
    if (!token) return;
    await markNotificationRead(id, token);
    setNotifications((n) => n.map((x) => (x.id === id ? { ...x, is_read: true } : x)));
  };

  const markAllRead = async () => {
    if (!token) return;
    const ids = notifications.filter((n) => !n.is_read).map((n) => n.id);
    if (!ids.length) return;
    const ok = await markNotificationsReadBatch(ids, token);
    if (ok) setNotifications((n) => n.map((x) => ({ ...x, is_read: true })));
  };

  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color={accent} />
      </View>
    );
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <View style={s.safe}>
      {unreadCount > 0 && (
        <TouchableOpacity style={s.markAllBtn} onPress={() => void markAllRead()}>
          <Ionicons name="checkmark-done-outline" size={16} color={accent} />
          <Text style={[s.markAllText, { color: accent }]}>Marcar todas como leídas ({unreadCount})</Text>
        </TouchableOpacity>
      )}
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={accent} />}
        showsVerticalScrollIndicator={false}
      >
        {notifications.length === 0 ? (
          <View style={s.empty}>
            <Ionicons name="notifications-off-outline" size={52} color="#d1d5db" />
            <Text style={s.emptyText}>No tienes notificaciones aún</Text>
            <Text style={s.emptySubtext}>Likes, comentarios, GoMart y más aparecerán aquí.</Text>
          </View>
        ) : (
          notifications.map((n) => {
            const k = kindOf(n);
            const rawMeta = TYPE_META[k] ?? TYPE_META.default;
            const meta = k.startsWith('gomart_') ? { ...rawMeta, color: accent } : rawMeta;
            const actorName = String(n.data?.actor_name ?? '').trim();
            const actorAvatar = typeof n.data?.actor_avatar === 'string' ? n.data.actor_avatar.trim() : '';
            const titleLine = (n.title || '').trim();
            const tail = actorName ? restTitle(titleLine, actorName) : titleLine;
            const initial = (actorName[0] || titleLine[0] || '?').toUpperCase();

            return (
              <TouchableOpacity
                key={n.id}
                style={[s.card, !n.is_read && s.cardUnread, !n.is_read ? { backgroundColor: accentSoft } : null]}
                onPress={() => void handleRead(n.id)}
                activeOpacity={0.8}
              >
                <View style={s.avatarCol}>
                  {actorAvatar ? (
                    <Image source={{ uri: actorAvatar }} style={s.avatarImg} />
                  ) : (
                    <View style={[s.avatarPh, { backgroundColor: meta.color + '22' }]}>
                      <Text style={[s.avatarPhTxt, { color: meta.color }]}>{initial}</Text>
                    </View>
                  )}
                  <View style={[s.kindDot, { borderColor: meta.color }]}>
                    <Ionicons name={meta.icon} size={12} color={meta.color} />
                  </View>
                </View>
                <View style={s.content}>
                  <Text style={s.type}>{meta.label}</Text>
                  {actorName ? (
                    <Text style={s.titleRow}>
                      <Text style={s.actorName}>{actorName}</Text>
                      {tail ? <Text style={s.titleRest}> {tail}</Text> : null}
                    </Text>
                  ) : titleLine ? (
                    <Text style={s.titleOnly}>{titleLine}</Text>
                  ) : null}
                  {n.message ? (
                    <Text style={s.message} numberOfLines={4}>
                      {n.message}
                    </Text>
                  ) : null}
                  <Text style={s.time}>{formatTime(n.created_at)}</Text>
                </View>
                {!n.is_read && <View style={[s.unreadDot, { backgroundColor: accent }]} />}
              </TouchableOpacity>
            );
          })
        )}
        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f3f4f6' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  markAllText: { fontSize: 13, fontWeight: '600' },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f9fafb',
  },
  cardUnread: { backgroundColor: '#fff7f9' },
  avatarCol: { width: 48, height: 48, position: 'relative', flexShrink: 0, marginTop: 2 },
  avatarImg: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#f3f4f6' },
  avatarPh: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarPhTxt: { fontSize: 18, fontWeight: '900' },
  kindDot: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  content: { flex: 1, minWidth: 0 },
  type: {
    fontSize: 10,
    fontWeight: '800',
    color: '#9ca3af',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  titleRow: { fontSize: 14, lineHeight: 20, color: '#111' },
  actorName: { fontWeight: '800', color: '#111827' },
  titleRest: { fontWeight: '600', color: '#374151' },
  titleOnly: { fontSize: 14, fontWeight: '800', color: '#111827', marginBottom: 2 },
  message: { fontSize: 13, color: '#6b7280', lineHeight: 19, marginTop: 4, fontStyle: 'italic' },
  time: { fontSize: 11, color: '#9ca3af', marginTop: 6 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, flexShrink: 0, marginTop: 8 },
  empty: { alignItems: 'center', paddingTop: 80, paddingHorizontal: 32 },
  emptyText: { fontSize: 16, fontWeight: '700', color: '#9ca3af', marginTop: 16, textAlign: 'center' },
  emptySubtext: { fontSize: 13, color: '#d1d5db', marginTop: 6, textAlign: 'center', lineHeight: 18 },
});
