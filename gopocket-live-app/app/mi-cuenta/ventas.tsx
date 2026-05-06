import { useEffect, useState } from 'react';
import { View, Text, FlatList, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '@/lib/store/authStore';
import { apiFetch } from '@/lib/api';

const PINK = '#E91E63';

interface Sale {
  id: string;
  amount: number;
  buyer_name: string | null;
  product_name: string | null;
  created_at: string;
  status: string;
}

export default function VentasScreen() {
  const { session } = useAuthStore();
  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = session?.access_token;
    if (!token) return;
    apiFetch<{ sales: Sale[] }>('/api/ventas', token)
      .then(data => setSales(data?.sales ?? []))
      .finally(() => setLoading(false));
  }, [session]);

  if (loading) return <View style={s.center}><ActivityIndicator color={PINK} size="large" /></View>;

  return (
    <SafeAreaView style={s.safe} edges={['bottom']}>
      <FlatList
        data={sales}
        keyExtractor={i => i.id}
        contentContainerStyle={{ padding: 12 }}
        ListEmptyComponent={
          <View style={s.empty}>
            <Ionicons name="bag-handle-outline" size={48} color="#d1d5db" />
            <Text style={s.emptyText}>Aún no tienes ventas</Text>
            <Text style={s.emptySub}>Tus ventas aparecerán aquí cuando alguien compre tu producto o live</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={s.card}>
            <View style={s.row}>
              <Text style={s.product} numberOfLines={1}>{item.product_name || 'Producto'}</Text>
              <Text style={[s.status, { color: item.status === 'completed' ? '#10b981' : '#f59e0b' }]}>
                {item.status === 'completed' ? 'Completada' : 'Pendiente'}
              </Text>
            </View>
            <Text style={s.buyer}>{item.buyer_name ?? 'Comprador'}</Text>
            <View style={s.row}>
              <Text style={s.date}>{new Date(item.created_at).toLocaleDateString('es-MX')}</Text>
              <Text style={s.amount}>${item.amount.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</Text>
            </View>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f3f4f6' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', paddingTop: 80, paddingHorizontal: 32 },
  emptyText: { fontSize: 16, fontWeight: '700', color: '#9ca3af', marginTop: 12 },
  emptySub: { fontSize: 13, color: '#d1d5db', textAlign: 'center', marginTop: 6 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, elevation: 2, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  product: { fontSize: 14, fontWeight: '700', color: '#1a1a1a', flex: 1 },
  status: { fontSize: 11, fontWeight: '700' },
  buyer: { fontSize: 12, color: '#6b7280', marginBottom: 8 },
  date: { fontSize: 11, color: '#9ca3af' },
  amount: { fontSize: 16, fontWeight: '800', color: PINK },
});
