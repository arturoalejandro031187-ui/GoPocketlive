import { useState, useRef, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator,
  Alert, Animated, Dimensions, Image,
} from 'react-native';
import { useRouter, Link } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/lib/store/authStore';
import { GoogleSignin, GoogleSigninButton, statusCodes } from '@react-native-google-signin/google-signin';

GoogleSignin.configure({
  webClientId: '296957615577-d6u11c7bvnfr48gvl0oduqe8thekjlfi.apps.googleusercontent.com',
  offlineAccess: false,
});

const PINK = '#E91E63';
const { width: W, height: H } = Dimensions.get('window');

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [activeField, setActiveField] = useState<'email' | 'pass' | null>(null);

  // Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(40)).current;
  const logoScale = useRef(new Animated.Value(0.7)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.spring(logoScale, { toValue: 1, useNativeDriver: true, tension: 80, friction: 6 }),
        Animated.timing(glowAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
        Animated.timing(slideAnim, { toValue: 0, duration: 500, useNativeDriver: true }),
      ]),
    ]).start();
  }, []);

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Datos incompletos', 'Ingresa tu correo y contraseña.');
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) {
        Alert.alert('Error de acceso', error.message);
        return;
      }
      if (data.session) {
        const { setSession, loadProfile } = useAuthStore.getState();
        setSession(data.session);
        await loadProfile(data.session.user.id);
      }
      router.replace('/(tabs)');
    } catch (e: any) {
      Alert.alert('Error', e.message ?? 'Error desconocido');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    try {
      await GoogleSignin.hasPlayServices();
      const { data } = await GoogleSignin.signIn();
      if (data?.idToken) {
        setLoading(true);
        const { data: authData, error } = await supabase.auth.signInWithIdToken({
          provider: 'google',
          token: data.idToken,
        });
        if (error) {
          Alert.alert('Error', error.message);
          return;
        }
        if (authData.session) {
          const { setSession, loadProfile } = useAuthStore.getState();
          setSession(authData.session);
          await loadProfile(authData.session.user.id);
        }
        router.replace('/(tabs)');
      }
    } catch (error: any) {
      if (error.code !== statusCodes.SIGN_IN_CANCELLED) {
        Alert.alert('Error', 'No se pudo iniciar sesión con Google.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <StatusBar style="light" />
      {/* Dark gradient bg */}
      <View style={s.bg}>
        <View style={s.bgCircle1} />
        <View style={s.bgCircle2} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.flex}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>

          {/* Logo */}
          <Animated.View style={[s.logoWrap, { transform: [{ scale: logoScale }], opacity: glowAnim }]}>
            <View style={s.logoOuter}>
              <View style={s.logoInner}>
                <Text style={s.logoText}>GP</Text>
              </View>
            </View>
            <View style={s.logoBadge}>
              <View style={s.liveDot} />
              <Text style={s.liveBadgeText}>LIVE</Text>
            </View>
          </Animated.View>

          <Animated.View style={{ opacity: glowAnim, alignItems: 'center', marginBottom: 6 }}>
            <Text style={s.appName}>GoPocket Live</Text>
            <Text style={s.tagline}>Conecta. Compra. Vende. En vivo.</Text>
          </Animated.View>

          {/* Form Card */}
          <Animated.View style={[s.card, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>

            <Text style={s.cardTitle}>Bienvenido de vuelta</Text>

            {/* Email */}
            <View style={[s.inputWrap, activeField === 'email' && s.inputWrapActive]}>
              <Ionicons name="mail-outline" size={18} color={activeField === 'email' ? PINK : '#9ca3af'} style={s.inputIcon} />
              <TextInput
                style={s.input}
                placeholder="Correo electrónico"
                placeholderTextColor="#6b7280"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                onFocus={() => setActiveField('email')}
                onBlur={() => setActiveField(null)}
              />
            </View>

            {/* Password */}
            <View style={[s.inputWrap, activeField === 'pass' && s.inputWrapActive]}>
              <Ionicons name="lock-closed-outline" size={18} color={activeField === 'pass' ? PINK : '#9ca3af'} style={s.inputIcon} />
              <TextInput
                style={s.input}
                placeholder="Contraseña"
                placeholderTextColor="#6b7280"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPass}
                onFocus={() => setActiveField('pass')}
                onBlur={() => setActiveField(null)}
              />
              <TouchableOpacity onPress={() => setShowPass(v => !v)} style={s.eyeBtn}>
                <Ionicons name={showPass ? 'eye-off-outline' : 'eye-outline'} size={18} color="#6b7280" />
              </TouchableOpacity>
            </View>

            {/* Forgot */}
            <TouchableOpacity style={s.forgotWrap}>
              <Text style={s.forgotText}>¿Olvidaste tu contraseña?</Text>
            </TouchableOpacity>

            {/* Login Button */}
            <TouchableOpacity
              style={[s.loginBtn, loading && s.btnDisabled]}
              onPress={handleLogin}
              disabled={loading}
              activeOpacity={0.88}
            >
              {loading
                ? <ActivityIndicator color="#fff" />
                : <>
                    <Ionicons name="log-in-outline" size={18} color="#fff" />
                    <Text style={s.loginBtnText}>Iniciar sesión</Text>
                  </>
              }
            </TouchableOpacity>

            {/* Divider */}
            <View style={s.divider}>
              <View style={s.dividerLine} />
              <Text style={s.dividerText}>o continúa con</Text>
              <View style={s.dividerLine} />
            </View>

            {/* Google */}
            <TouchableOpacity style={s.googleBtn} onPress={handleGoogle} disabled={loading} activeOpacity={0.88}>
              <View style={s.googleBtnInner}>
                {/* Google "G" */}
                <View style={s.googleLogo}>
                  <Text style={s.googleLogoText}>G</Text>
                </View>
                <Text style={s.googleBtnText}>Continuar con Google</Text>
              </View>
            </TouchableOpacity>

            {/* Register link */}
            <View style={s.registerRow}>
              <Text style={s.registerMuted}>¿No tienes cuenta? </Text>
              <Link href="/(auth)/register" asChild>
                <TouchableOpacity>
                  <Text style={s.registerLink}>Regístrate gratis</Text>
                </TouchableOpacity>
              </Link>
            </View>

          </Animated.View>

          {/* Terms */}
          <Animated.View style={{ opacity: fadeAnim, marginTop: 16, marginBottom: 8 }}>
            <Text style={s.terms}>Al iniciar sesión aceptas nuestros{'\n'}
              <Text style={s.termsLink}>Términos de uso</Text> y{' '}
              <Text style={s.termsLink}>Política de privacidad</Text>
            </Text>
          </Animated.View>

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0f0a1a' },
  flex: { flex: 1 },
  bg: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  bgCircle1: {
    position: 'absolute', top: -120, left: -120,
    width: 360, height: 360, borderRadius: 180,
    backgroundColor: '#E91E6320',
  },
  bgCircle2: {
    position: 'absolute', bottom: -80, right: -80,
    width: 280, height: 280, borderRadius: 140,
    backgroundColor: '#9c27b015',
  },
  scroll: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 24, paddingTop: 32, paddingBottom: 24 },

  // Logo
  logoWrap: { alignItems: 'center', marginBottom: 16, position: 'relative' },
  logoOuter: {
    width: 88, height: 88, borderRadius: 44,
    backgroundColor: '#E91E6322',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: '#E91E6355',
  },
  logoInner: {
    width: 68, height: 68, borderRadius: 34,
    backgroundColor: PINK,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: PINK, shadowOpacity: 0.6, shadowRadius: 20, shadowOffset: { width: 0, height: 0 }, elevation: 12,
  },
  logoText: { color: '#fff', fontSize: 26, fontWeight: '900', letterSpacing: 1 },
  logoBadge: {
    position: 'absolute', bottom: -4, right: -8,
    backgroundColor: '#ef4444', borderRadius: 10,
    paddingHorizontal: 7, paddingVertical: 2,
    flexDirection: 'row', alignItems: 'center', gap: 4,
    borderWidth: 2, borderColor: '#0f0a1a',
  },
  liveDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#fff' },
  liveBadgeText: { color: '#fff', fontSize: 8, fontWeight: '900' },

  appName: { fontSize: 26, fontWeight: '900', color: '#fff', letterSpacing: 0.3, marginBottom: 4 },
  tagline: { fontSize: 13, color: '#9ca3af', textAlign: 'center' },

  // Card
  card: {
    width: '100%', backgroundColor: '#1a1028',
    borderRadius: 24, padding: 24, marginTop: 24,
    borderWidth: 1, borderColor: '#ffffff12',
  },
  cardTitle: { fontSize: 18, fontWeight: '800', color: '#fff', marginBottom: 20 },

  // Inputs
  inputWrap: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#0f0a1a', borderRadius: 14,
    borderWidth: 1.5, borderColor: '#ffffff15',
    paddingHorizontal: 14, height: 52, marginBottom: 12,
  },
  inputWrapActive: { borderColor: PINK },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, fontSize: 15, color: '#fff' },
  eyeBtn: { padding: 4 },

  forgotWrap: { alignSelf: 'flex-end', marginBottom: 20 },
  forgotText: { fontSize: 13, color: PINK, fontWeight: '600' },

  // Buttons
  loginBtn: {
    backgroundColor: PINK, borderRadius: 14, height: 52,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    shadowColor: PINK, shadowOpacity: 0.45, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 8,
  },
  btnDisabled: { opacity: 0.7 },
  loginBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },

  divider: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#ffffff15' },
  dividerText: { color: '#6b7280', fontSize: 12, fontWeight: '500' },

  googleBtn: {
    backgroundColor: '#fff', borderRadius: 14, height: 52,
    justifyContent: 'center', alignItems: 'center', marginBottom: 20,
  },
  googleBtnInner: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  googleLogo: {
    width: 24, height: 24, borderRadius: 12, backgroundColor: '#4285F4',
    alignItems: 'center', justifyContent: 'center',
  },
  googleLogoText: { color: '#fff', fontWeight: '900', fontSize: 13 },
  googleBtnText: { color: '#1a1a1a', fontSize: 15, fontWeight: '700' },

  registerRow: { flexDirection: 'row', justifyContent: 'center' },
  registerMuted: { color: '#6b7280', fontSize: 14 },
  registerLink: { color: PINK, fontSize: 14, fontWeight: '700' },

  terms: { color: '#4b5563', fontSize: 11, textAlign: 'center', lineHeight: 17 },
  termsLink: { color: '#6b7280', textDecorationLine: 'underline' },
});
