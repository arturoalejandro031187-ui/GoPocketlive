import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Share,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '@/lib/store/authStore';
import { fetchRewardsMe, postRewardsParticipate, type RewardsMePayload } from '@/lib/api';

const PINK = '#E91E63';

export default function RecompensasScreen() {
  const { session } = useAuthStore();
  const token = session?.access_token ?? null;
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [data, setData] = useState<RewardsMePayload | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    const res = await fetchRewardsMe(token);
    if (!res) {
      setData(null);
      setUnavailable(true);
      return;
    }
    setUnavailable(false);
    setData(res);
  }, [token]);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    void load().finally(() => setLoading(false));
  }, [load, token]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const participate = async () => {
    if (!token) return;
    setSaving(true);
    try {
      const ok = await postRewardsParticipate(token);
      if (!ok) {
        Alert.alert('Error', 'No se pudo activar tu participación. Revisa conexión o migración SQL en Live.');
        return;
      }
      await load();
    } finally {
      setSaving(false);
    }
  };

  const shareCode = async () => {
    const code = data?.enrollment?.referral_code;
    if (!code) return;
    try {
      await Share.share({
        message: `Únete a GoPocket Live con mi código de referido: ${code}`,
      });
    } catch {
      /* cancelado */
    }
  };

  if (!token) {
    return (
      <View style={s.center}>
        <Text style={s.muted}>Inicia sesión para ver recompensas.</Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color={PINK} />
      </View>
    );
  }

  if (unavailable || !data) {
    return (
      <ScrollView contentContainerStyle={s.emptyWrap} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PINK} />}>
        <Ionicons name="cloud-offline-outline" size={48} color="#d1d5db" />
        <Text style={s.emptyTitle}>Programa no disponible</Text>
        <Text style={s.emptySub}>
          Si acabas de publicar la app, ejecuta la migración SQL de recompensas en el proyecto Supabase Live y vuelve a
          intentar.
        </Text>
        <TouchableOpacity style={s.retryBtn} onPress={onRefresh}>
          <Text style={s.retryText}>Reintentar</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  const en = data.enrollment;

  return (
    <ScrollView
      style={s.safe}
      contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PINK} />}
    >
      <View style={s.hero}>
        <View style={s.heroIcon}>
          <Ionicons name="gift" size={28} color="#fff" />
        </View>
        <Text style={s.title}>Programa de recompensas</Text>
        <Text style={s.subtitle}>Puntos por retos y referidos. El canje de beneficios llegará en una fase posterior.</Text>
      </View>

      <View style={s.card}>
        <Text style={s.label}>Tus puntos</Text>
        <Text style={s.points}>{en.total_points}</Text>
        {!en.participating ? (
          <TouchableOpacity
            style={[s.cta, saving && s.ctaDisabled]}
            onPress={() => void participate()}
            disabled={saving}
            activeOpacity={0.85}
          >
            {saving ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="sparkles" size={18} color="#fff" />
                <Text style={s.ctaText}>Deseo participar</Text>
              </>
            )}
          </TouchableOpacity>
        ) : (
          <View style={s.badgeOk}>
            <Ionicons name="checkmark-circle" size={16} color="#059669" />
            <Text style={s.badgeOkText}>
              Participando
              {en.participating_at ? ` · ${new Date(en.participating_at).toLocaleDateString('es-MX')}` : ''}
            </Text>
          </View>
        )}
      </View>

      <View style={s.card}>
        <Text style={s.label}>Código de referido</Text>
        <Text style={s.code}>{en.referral_code}</Text>
        <TouchableOpacity style={s.outlineBtn} onPress={() => void shareCode()} activeOpacity={0.85}>
          <Ionicons name="share-outline" size={18} color={PINK} />
          <Text style={s.outlineBtnText}>Compartir código</Text>
        </TouchableOpacity>
      </View>

      <Text style={s.sectionTitle}>Retos</Text>
      {data.challenges.map((c) => {
        const pct = Math.min(100, (c.progress / Math.max(1, c.goal)) * 100);
        return (
          <View key={c.id} style={s.challenge}>
            <Text style={s.chTitle}>
              {c.id}. {c.title}{' '}
              <Text style={s.chPts}>+{c.points} pts</Text>
            </Text>
            <Text style={s.chDesc}>{c.description}</Text>
            <View style={s.barBg}>
              <View style={[s.barFill, { width: `${pct}%` }, c.completed && s.barFillDone]} />
            </View>
            <Text style={s.chMeta}>
              {c.progress} / {c.goal}
              {c.completed ? ' · Hecho' : ''}
            </Text>
          </View>
        );
      })}
      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f3f4f6' },
  content: { padding: 16, paddingBottom: 24 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  muted: { color: '#6b7280', fontSize: 15 },
  emptyWrap: { flexGrow: 1, padding: 24, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { marginTop: 16, fontSize: 18, fontWeight: '800', color: '#111827' },
  emptySub: { marginTop: 8, fontSize: 14, color: '#6b7280', textAlign: 'center', lineHeight: 20 },
  retryBtn: { marginTop: 20, paddingHorizontal: 20, paddingVertical: 12, backgroundColor: PINK, borderRadius: 12 },
  retryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  hero: { marginBottom: 16 },
  heroIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: PINK,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: { fontSize: 22, fontWeight: '900', color: '#111827' },
  subtitle: { marginTop: 6, fontSize: 13, color: '#6b7280', lineHeight: 18 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  label: { fontSize: 11, fontWeight: '800', color: '#9ca3af', letterSpacing: 0.5 },
  points: { fontSize: 32, fontWeight: '900', color: '#111827', marginTop: 4 },
  cta: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: PINK,
    paddingVertical: 14,
    borderRadius: 14,
    minHeight: 48,
  },
  ctaDisabled: { opacity: 0.6 },
  ctaText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  badgeOk: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  badgeOkText: { fontSize: 13, fontWeight: '600', color: '#059669' },
  code: { marginTop: 8, fontSize: 20, fontWeight: '900', letterSpacing: 2, color: '#111827' },
  outlineBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: PINK,
    paddingVertical: 12,
    borderRadius: 12,
    minHeight: 44,
  },
  outlineBtnText: { color: PINK, fontSize: 15, fontWeight: '700' },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: '#111827', marginBottom: 8, marginTop: 4 },
  challenge: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  chTitle: { fontSize: 15, fontWeight: '800', color: '#111827' },
  chPts: { color: PINK, fontWeight: '900' },
  chDesc: { fontSize: 12, color: '#6b7280', marginTop: 4, lineHeight: 17 },
  barBg: { height: 8, borderRadius: 4, backgroundColor: '#f3f4f6', marginTop: 10, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: PINK, borderRadius: 4 },
  barFillDone: { backgroundColor: '#10b981' },
  chMeta: { fontSize: 11, color: '#9ca3af', marginTop: 6, fontWeight: '600' },
});
