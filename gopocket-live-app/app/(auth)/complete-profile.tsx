import { useMemo, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { profileFromApiPayload, useAuthStore } from '@/lib/store/authStore';

const PINK = '#E91E63';

export default function CompleteProfileScreen() {
  const router = useRouter();
  const { session, profile, loadProfile } = useAuthStore();
  const [firstName, setFirstName] = useState(profile?.first_name ?? '');
  const [lastPaternal, setLastPaternal] = useState((profile?.last_name || '').trim().split(/\s+/).filter(Boolean)[0] || '');
  const [lastMaternal, setLastMaternal] = useState((profile?.last_name || '').trim().split(/\s+/).filter(Boolean).slice(1).join(' '));
  const [nickname, setNickname] = useState(profile?.nickname ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [loading, setLoading] = useState(false);

  const fullLastName = useMemo(() => `${lastPaternal} ${lastMaternal}`.trim(), [lastPaternal, lastMaternal]);

  const save = async () => {
    if (!session?.access_token || !session.user?.id) return;
    if (!firstName.trim() || !lastPaternal.trim() || !lastMaternal.trim() || !nickname.trim() || !phone.trim()) {
      Alert.alert('Error', 'Completa todos los campos obligatorios.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${process.env.EXPO_PUBLIC_API_URL}/api/profile`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          first_name: firstName.trim(),
          last_name: fullLastName,
          nickname: nickname.trim(),
          phone: phone.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        Alert.alert('Error', data?.error || 'No se pudo guardar tu perfil.');
        return;
      }
      const merged = profileFromApiPayload(data?.profile as Record<string, unknown> | undefined);
      if (merged) {
        useAuthStore.getState().setProfile(merged);
      } else {
        await loadProfile(session.user.id);
      }
      router.replace('/(tabs)');
    } catch {
      Alert.alert('Error', 'No se pudo completar el registro.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.flex}>
        <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">
          <Text style={s.title}>Completa tu registro</Text>
          <Text style={s.subtitle}>Necesitamos estos datos para activar tu cuenta.</Text>

          <View style={s.warn}>
            <Text style={s.warnText}>Revisa tus datos; podrás corregirlos después en Mi perfil si lo necesitas.</Text>
          </View>

          <Text style={s.label}>Nombre(s)</Text>
          <TextInput style={s.input} value={firstName} onChangeText={setFirstName} placeholder="Tus nombres" />

          <Text style={s.label}>Apellido paterno</Text>
          <TextInput style={s.input} value={lastPaternal} onChangeText={setLastPaternal} placeholder="Apellido paterno" />

          <Text style={s.label}>Apellido materno</Text>
          <TextInput style={s.input} value={lastMaternal} onChangeText={setLastMaternal} placeholder="Apellido materno" />

          <Text style={s.label}>Apodo</Text>
          <TextInput style={s.input} value={nickname} onChangeText={setNickname} placeholder="Tu apodo" autoCapitalize="none" />

          <Text style={s.label}>Correo electrónico</Text>
          <TextInput style={[s.input, s.disabled]} value={session?.user?.email ?? ''} editable={false} />

          <Text style={s.label}>Teléfono</Text>
          <TextInput style={s.input} value={phone} onChangeText={setPhone} placeholder="+52..." keyboardType="phone-pad" />

          <TouchableOpacity style={[s.btn, loading && s.btnDisabled]} onPress={save} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={s.btnText}>Continuar</Text>}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  flex: { flex: 1 },
  container: { flexGrow: 1, padding: 24, justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '800', color: '#1a1a1a', marginBottom: 4, textAlign: 'center' },
  subtitle: { fontSize: 13, color: '#888', textAlign: 'center', marginBottom: 16 },
  warn: { borderWidth: 1, borderColor: '#f59e0b', backgroundColor: '#fffbeb', borderRadius: 10, padding: 10, marginBottom: 14 },
  warnText: { fontSize: 12, color: '#92400e', fontWeight: '600' },
  label: { fontSize: 13, fontWeight: '600', color: '#444', marginTop: 6, marginBottom: 4 },
  input: {
    borderWidth: 1.5, borderColor: '#e5e7eb', borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 13, fontSize: 15, color: '#1a1a1a', backgroundColor: '#fafafa',
  },
  disabled: { backgroundColor: '#f3f4f6', color: '#6b7280' },
  btn: {
    backgroundColor: PINK, borderRadius: 12, paddingVertical: 15, alignItems: 'center', marginTop: 16,
    shadowColor: PINK, shadowOpacity: 0.35, shadowRadius: 8, elevation: 6,
  },
  btnDisabled: { opacity: 0.7 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
