import { useEffect, useState } from 'react';
import { View, Text, FlatList, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '@/lib/store/authStore';
import { apiFetch } from '@/lib/api';

const PINK = '#E91E63';

interface Payment {
  id: string;
  amount: number;
  description: string | null;
  status: string;
  created_at: string;
  type: string;
}

const STATUS_COLOR: Record<string, string> = {
  completed: '#10b981', pending: '#f59e0b', failed: '#ef4444', refunded: '#6366f1',
};

export default function PagosScreen() {
  const { session } = useAuthStore();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = session?.access_token;
    if (!token) return;
    apiFetch<{ payments: Payment[] }>('/api/pagos', token)
      .then(d => setPayments(d?.payments ?? []))
      .finally(() => setLoading(false));
  }, [session]);

  if (loading) return <View style={s.center}><ActivityIndicator color={PINK} size="large" /></View>;

  return (
    <SafeAreaView style={s.safe} edges={['bottom']}>
      <FlatList
        data={payments}
        keyExtractor={i => i.id}
        contentContainerStyle={{ padding: 12 }}
        ListEmptyComponent={
          <View style={s.empty}>
            <Ionicons name="card-outline" size={48} color="#d1d5db" />
            <Text style={s.emptyText}>Sin historial de pagos</Text>
          </View>
        }
        renderItem={({ item }) => {
          const color = STATUS_COLOR[item.status] ?? '#6b7280';
          const statusLabel: Record<string, string> = { completed: 'Completado', pending: 'Pendiente', failed: 'Fallido', refunded: 'Reembolsado' };
          return (
            <View style={s.card}>
              <View style={[s.iconWrap, { backgroundColor: color + '20' }]}>
                <Ionicons name="card" size={20} color={color} />
              </View>
              <View style={s.info}>
                <Text style={s.desc} numberOfLines={2}>{item.description || item.type || 'Pago'}</Text>
                <Text style={s.date}>{new Date(item.created_at).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })}</Text>
              </View>
              <View style={s.right}>
                <Text style={[s.status, { color }]}>{statusLabel[item.status] ?? item.status}</Text>
                <Text style={s.amount}>${item.amount.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</Text>
              </View>
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f3f4f6' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', paddingTop: 80 },
  emptyText: { fontSize: 16, fontWeight: '700', color: '#9ca3af', marginTop: 12 },
  card: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, alignItems: 'center', gap: 12, elevation: 2, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4 },
  iconWrap: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1 },
  desc: { fontSize: 14, fontWeight: '600', color: '#1a1a1a' },
  date: { fontSize: 11, color: '#9ca3af', marginTop: 2 },
  right: { alignItems: 'flex-end' },
  status: { fontSize: 10, fontWeight: '700', marginBottom: 2 },
  amount: { fontSize: 15, fontWeight: '800', color: '#1a1a1a' },
});
