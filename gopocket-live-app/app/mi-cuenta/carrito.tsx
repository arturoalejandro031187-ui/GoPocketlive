import { useEffect, useState } from 'react';
import { View, Text, FlatList, StyleSheet, TouchableOpacity, Image, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '@/lib/store/authStore';
import { apiFetch } from '@/lib/api';

const PINK = '#E91E63';

interface CartItem {
  id: string;
  product_id: string;
  product_name: string;
  product_image: string | null;
  price: number;
  quantity: number;
}

export default function CarritoScreen() {
  const { session } = useAuthStore();
  const [items, setItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const token = session?.access_token;
    if (!token) return;
    const data = await apiFetch<{ items: CartItem[] }>('/api/cart', token);
    setItems(data?.items ?? []);
  };

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [session]);

  const removeItem = async (id: string) => {
    const token = session?.access_token;
    if (!token) return;
    await apiFetch(`/api/cart/${id}`, token, { method: 'DELETE' });
    setItems(prev => prev.filter(i => i.id !== id));
  };

  const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  if (loading) return <View style={s.center}><ActivityIndicator color={PINK} size="large" /></View>;

  return (
    <SafeAreaView style={s.safe} edges={['bottom']}>
      <FlatList
        data={items}
        keyExtractor={i => i.id}
        contentContainerStyle={{ flexGrow: 1, padding: 12 }}
        ListEmptyComponent={
          <View style={s.empty}>
            <Ionicons name="cart-outline" size={48} color="#d1d5db" />
            <Text style={s.emptyText}>Tu carrito está vacío</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={s.card}>
            {item.product_image
              ? <Image source={{ uri: item.product_image }} style={s.img} />
              : <View style={[s.img, s.imgPlaceholder]}><Ionicons name="cube-outline" size={24} color="#d1d5db" /></View>
            }
            <View style={s.info}>
              <Text style={s.name} numberOfLines={2}>{item.product_name}</Text>
              <Text style={s.qty}>Cant: {item.quantity}</Text>
              <Text style={s.price}>${(item.price * item.quantity).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</Text>
            </View>
            <TouchableOpacity onPress={() => removeItem(item.id)} style={s.removeBtn}>
              <Ionicons name="trash-outline" size={18} color="#ef4444" />
            </TouchableOpacity>
          </View>
        )}
        ListFooterComponent={
          items.length > 0 ? (
            <View style={s.footer}>
              <View style={s.totalRow}>
                <Text style={s.totalLabel}>Total</Text>
                <Text style={s.totalAmount}>${total.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</Text>
              </View>
              <TouchableOpacity style={s.checkoutBtn}>
                <Text style={s.checkoutText}>Proceder al pago</Text>
              </TouchableOpacity>
            </View>
          ) : null
        }
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f3f4f6' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', paddingTop: 80 },
  emptyText: { fontSize: 16, fontWeight: '700', color: '#9ca3af', marginTop: 12 },
  card: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 12, padding: 12, marginBottom: 10, alignItems: 'center', gap: 12, elevation: 2, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4 },
  img: { width: 64, height: 64, borderRadius: 10, backgroundColor: '#f3f4f6' },
  imgPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1 },
  name: { fontSize: 14, fontWeight: '600', color: '#1a1a1a', marginBottom: 3 },
  qty: { fontSize: 12, color: '#9ca3af', marginBottom: 3 },
  price: { fontSize: 15, fontWeight: '800', color: PINK },
  removeBtn: { padding: 6 },
  footer: { marginTop: 8 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 10 },
  totalLabel: { fontSize: 16, fontWeight: '700', color: '#1a1a1a' },
  totalAmount: { fontSize: 18, fontWeight: '900', color: PINK },
  checkoutBtn: { backgroundColor: PINK, borderRadius: 12, paddingVertical: 16, alignItems: 'center', shadowColor: PINK, shadowOpacity: 0.3, shadowRadius: 8, elevation: 6 },
  checkoutText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
