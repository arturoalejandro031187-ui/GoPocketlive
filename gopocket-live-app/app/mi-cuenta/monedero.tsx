import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  ActivityIndicator, RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '@/lib/store/authStore';
import { fetchWalletBalance, fetchTransactions, WalletBalance, Transaction } from '@/lib/api';

const PINK = '#E91E63';

const TYPE_ICON: Record<string, { icon: string; color: string }> = {
  credit:   { icon: 'arrow-down-circle', color: '#10b981' },
  debit:    { icon: 'arrow-up-circle',   color: '#ef4444' },
  purchase: { icon: 'cart',              color: '#6366f1' },
  refund:   { icon: 'refresh-circle',    color: '#f59e0b' },
  default:  { icon: 'swap-horizontal',   color: '#6b7280' },
};

function formatTime(iso: string) {
  return new Date(iso).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function MonederoScreen() {
  const { session } = useAuthStore();
  const token = session?.access_token ?? null;
  const [balance, setBalance] = useState<WalletBalance | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    const [bal, txns] = await Promise.all([
      fetchWalletBalance(token),
      fetchTransactions(token),
    ]);
    setBalance(bal);
    setTransactions(txns);
  }, [token]);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);
  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  if (loading) return <View style={s.center}><ActivityIndicator size="large" color={PINK} /></View>;

  return (
    <ScrollView
      style={s.safe}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PINK} />}
      showsVerticalScrollIndicator={false}
    >
      {/* Balance Card */}
      <View style={s.balanceCard}>
        <View style={s.balanceHeader}>
          <Ionicons name="wallet" size={22} color="rgba(255,255,255,0.9)" />
          <Text style={s.balanceLabel}>PocketCash Monedero</Text>
        </View>
        <Text style={s.balanceAmount}>
          ${(balance?.balance ?? 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
        </Text>
        <Text style={s.balanceCurrency}>{balance?.currency ?? 'MXN'}</Text>

        <View style={s.balanceActions}>
          <TouchableOpacity style={s.balanceBtn}>
            <Ionicons name="add-circle-outline" size={20} color="#fff" />
            <Text style={s.balanceBtnText}>Recargar</Text>
          </TouchableOpacity>
          <View style={s.balanceDivider} />
          <TouchableOpacity style={s.balanceBtn}>
            <Ionicons name="send-outline" size={20} color="#fff" />
            <Text style={s.balanceBtnText}>Transferir</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Transactions */}
      <View style={s.txSection}>
        <Text style={s.txTitle}>Movimientos recientes</Text>
        {transactions.length === 0 ? (
          <View style={s.empty}>
            <Ionicons name="receipt-outline" size={44} color="#d1d5db" />
            <Text style={s.emptyText}>Sin movimientos aún</Text>
          </View>
        ) : (
          transactions.map(tx => {
            const meta = TYPE_ICON[tx.type] ?? TYPE_ICON.default;
            const isCredit = tx.amount > 0;
            return (
              <View key={tx.id} style={s.txCard}>
                <View style={[s.txIcon, { backgroundColor: meta.color + '18' }]}>
                  <Ionicons name={meta.icon as any} size={20} color={meta.color} />
                </View>
                <View style={s.txInfo}>
                  <Text style={s.txDesc}>{tx.description || tx.type}</Text>
                  <Text style={s.txTime}>{formatTime(tx.created_at)}</Text>
                </View>
                <Text style={[s.txAmount, { color: isCredit ? '#10b981' : '#ef4444' }]}>
                  {isCredit ? '+' : ''}{tx.amount.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                </Text>
              </View>
            );
          })
        )}
      </View>
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f3f4f6' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  balanceCard: {
    backgroundColor: PINK, margin: 16, borderRadius: 24, padding: 24,
    shadowColor: PINK, shadowOpacity: 0.4, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 10,
  },
  balanceHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  balanceLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 14, fontWeight: '600' },
  balanceAmount: { fontSize: 40, fontWeight: '900', color: '#fff', letterSpacing: -0.5 },
  balanceCurrency: { fontSize: 13, color: 'rgba(255,255,255,0.7)', marginTop: 2, marginBottom: 20 },
  balanceActions: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 16, overflow: 'hidden' },
  balanceBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12 },
  balanceBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  balanceDivider: { width: 1, backgroundColor: 'rgba(255,255,255,0.2)' },
  txSection: { backgroundColor: '#fff', borderRadius: 20, margin: 16, marginTop: 0, overflow: 'hidden' },
  txTitle: { fontSize: 13, fontWeight: '700', color: '#9ca3af', textTransform: 'uppercase', letterSpacing: 0.8, padding: 16, paddingBottom: 8 },
  txCard: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: 1, borderTopColor: '#f9fafb' },
  txIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  txInfo: { flex: 1 },
  txDesc: { fontSize: 14, fontWeight: '600', color: '#1a1a1a', marginBottom: 2 },
  txTime: { fontSize: 11, color: '#9ca3af' },
  txAmount: { fontSize: 15, fontWeight: '800' },
  empty: { alignItems: 'center', paddingVertical: 40 },
  emptyText: { color: '#9ca3af', fontSize: 14, marginTop: 10 },
});
