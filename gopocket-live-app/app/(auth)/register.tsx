import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator, Alert,
} from 'react-native';
import { useRouter, Link } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';

const PINK = '#E91E63';

export default function RegisterScreen() {
  const router = useRouter();
  const [firstName, setFirstName] = useState('');
  const [lastNamePaternal, setLastNamePaternal] = useState('');
  const [lastNameMaternal, setLastNameMaternal] = useState('');
  const [nickname, setNickname] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    if (!firstName.trim() || !lastNamePaternal.trim() || !lastNameMaternal.trim() || !nickname.trim() || !phone.trim() || !email.trim() || !password) {
      Alert.alert('Error', 'Completa todos los campos.');
      return;
    }
    if (password !== confirm) {
      Alert.alert('Error', 'Las contraseñas no coinciden.');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Error', 'La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    const lastName = `${lastNamePaternal} ${lastNameMaternal}`.trim();
    const fullName = `${firstName} ${lastName}`.trim();
    setLoading(true);
    const refNorm = referralCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    const meta: Record<string, string> = {
      full_name: fullName,
      first_name: firstName.trim(),
      last_name: lastName,
      nickname: nickname.trim(),
      phone: phone.trim(),
    };
    if (refNorm.length >= 4) meta.referral_code = refNorm;
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: meta },
    });
    setLoading(false);

    if (error) {
      Alert.alert('Error al registrarse', error.message);
    } else {
      Alert.alert(
        '¡Cuenta creada!',
        'Revisa tu correo para confirmar tu cuenta.',
        [{ text: 'Entendido', onPress: () => router.replace('/(auth)/login') }]
      );
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.flex}>
        <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">

          <View style={s.header}>
            <View style={s.logoCircle}>
              <Text style={s.logoText}>GP</Text>
            </View>
            <Text style={s.title}>Crear cuenta</Text>
            <Text style={s.subtitle}>Únete a la comunidad GoPocket Live</Text>
            <View style={s.warn}>
              <Text style={s.warnText}>Verifica tus datos; podrás actualizarlos en Mi perfil cuando quieras.</Text>
            </View>
          </View>

          <View style={s.form}>
            <Text style={s.label}>Nombre(s)</Text>
            <TextInput
              style={s.input}
              placeholder="Tus nombres"
              placeholderTextColor="#aaa"
              value={firstName}
              onChangeText={setFirstName}
              autoCapitalize="words"
            />

            <Text style={s.label}>Apellido paterno</Text>
            <TextInput
              style={s.input}
              placeholder="Apellido paterno"
              placeholderTextColor="#aaa"
              value={lastNamePaternal}
              onChangeText={setLastNamePaternal}
              autoCapitalize="words"
            />

            <Text style={s.label}>Apellido materno</Text>
            <TextInput
              style={s.input}
              placeholder="Apellido materno"
              placeholderTextColor="#aaa"
              value={lastNameMaternal}
              onChangeText={setLastNameMaternal}
              autoCapitalize="words"
            />

            <Text style={s.label}>Apodo</Text>
            <TextInput
              style={s.input}
              placeholder="Tu apodo"
              placeholderTextColor="#aaa"
              value={nickname}
              onChangeText={setNickname}
              autoCapitalize="none"
            />

            <Text style={s.label}>Teléfono</Text>
            <TextInput
              style={s.input}
              placeholder="+52..."
              placeholderTextColor="#aaa"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
            />

            <Text style={s.label}>Código de referido (opcional)</Text>
            <TextInput
              style={s.input}
              placeholder="Ej. ABC12XY3"
              placeholderTextColor="#aaa"
              value={referralCode}
              onChangeText={(t) => setReferralCode(t.toUpperCase())}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={16}
            />

            <Text style={s.label}>Correo electrónico</Text>
            <TextInput
              style={s.input}
              placeholder="tu@correo.com"
              placeholderTextColor="#aaa"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />

            <Text style={s.label}>Contraseña</Text>
            <TextInput
              style={s.input}
              placeholder="Mínimo 6 caracteres"
              placeholderTextColor="#aaa"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />

            <Text style={s.label}>Confirmar contraseña</Text>
            <TextInput
              style={s.input}
              placeholder="Repite tu contraseña"
              placeholderTextColor="#aaa"
              value={confirm}
              onChangeText={setConfirm}
              secureTextEntry
            />

            <TouchableOpacity
              style={[s.btn, loading && s.btnDisabled]}
              onPress={handleRegister}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading
                ? <ActivityIndicator color="#fff" />
                : <Text style={s.btnText}>REGÍSTRATE</Text>
              }
            </TouchableOpacity>

            <View style={s.row}>
              <Text style={s.muted}>¿Ya tienes cuenta? </Text>
              <Link href="/(auth)/login" asChild>
                <TouchableOpacity>
                  <Text style={s.link}>Inicia sesión</Text>
                </TouchableOpacity>
              </Link>
            </View>
          </View>

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  flex: { flex: 1 },
  container: { flexGrow: 1, padding: 24, justifyContent: 'center' },
  header: { alignItems: 'center', marginBottom: 36 },
  logoCircle: {
    width: 64, height: 64, borderRadius: 32, backgroundColor: PINK,
    alignItems: 'center', justifyContent: 'center', marginBottom: 14,
    shadowColor: PINK, shadowOpacity: 0.4, shadowRadius: 10, elevation: 6,
  },
  logoText: { color: '#fff', fontSize: 22, fontWeight: '900' },
  title: { fontSize: 24, fontWeight: '800', color: '#1a1a1a', marginBottom: 4 },
  subtitle: { fontSize: 13, color: '#888', textAlign: 'center' },
  warn: { marginTop: 12, borderWidth: 1, borderColor: '#f59e0b', backgroundColor: '#fffbeb', borderRadius: 10, padding: 10 },
  warnText: { fontSize: 12, color: '#92400e', fontWeight: '600', textAlign: 'center' },
  form: { gap: 10 },
  label: { fontSize: 13, fontWeight: '600', color: '#444', marginBottom: -4 },
  input: {
    borderWidth: 1.5, borderColor: '#e5e7eb', borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 13, fontSize: 15, color: '#1a1a1a',
    backgroundColor: '#fafafa',
  },
  btn: {
    backgroundColor: PINK, borderRadius: 12, paddingVertical: 15,
    alignItems: 'center', marginTop: 6,
    shadowColor: PINK, shadowOpacity: 0.35, shadowRadius: 8, elevation: 6,
  },
  btnDisabled: { opacity: 0.7 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'center', marginTop: 10 },
  muted: { color: '#888', fontSize: 14 },
  link: { color: PINK, fontSize: 14, fontWeight: '700' },
});
