import { useState } from 'react';
import {
    View, Text, TextInput, TouchableOpacity, StyleSheet,
    KeyboardAvoidingView, Platform, ActivityIndicator, Image,
    ScrollView, Dimensions,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri } from 'expo-auth-session';
import { useAuth } from '@/lib/authContext';
import { StatusBar } from 'expo-status-bar';
import { supabase } from '@/lib/supabase';

WebBrowser.maybeCompleteAuthSession();

const { height } = Dimensions.get('window');

// ─── Lazy-load native Google Sign-In (APK builds only, not Expo Go) ───────────
let GoogleSignin: any = null;
let statusCodes: any = {};
try {
    const mod = require('@react-native-google-signin/google-signin');
    GoogleSignin = mod.GoogleSignin;
    statusCodes = mod.statusCodes;
    GoogleSignin?.configure({
        webClientId: '296957615577-rkekiumo46dt4vdq5k2o0o85qj3ncnkq.apps.googleusercontent.com',
        androidClientId: '296957615577-qr6eoh5dlp1hsreaq792potef2tm20h2.apps.googleusercontent.com',
        offlineAccess: false,
    });
} catch {
    GoogleSignin = null;
}

export default function LoginScreen() {
    const { signIn } = useAuth();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState<boolean | 'google'>(false);
    const [error, setError] = useState<string | null>(null);
    const [showPassword, setShowPassword] = useState(false);

    const handleGoogleLogin = async () => {
        setLoading('google');
        setError(null);

        // ── APK build: native Google Sign-In picker (no browser at all) ──
        if (GoogleSignin !== null) {
            try {
                await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
                const userInfo = await GoogleSignin.signIn() as any;
                const idToken = userInfo?.data?.idToken || userInfo?.idToken;
                if (idToken) {
                    const { error: supaError } = await supabase.auth.signInWithIdToken({
                        provider: 'google',
                        token: idToken,
                    });
                    if (supaError) setError(supaError.message);
                } else {
                    setError('No se pudo obtener el token de Google.');
                }
                setLoading(false);
                return;
            } catch (e: any) {
                if (e.code === statusCodes?.SIGN_IN_CANCELLED) {
                    setLoading(false);
                    return;
                }
                // Any other native error — fall through to WebBrowser
            }
        }

        // ── Expo Go: WebBrowser (opens Chrome briefly, auto-returns to app) ──
        try {
            // In Expo Go → exp://IP:PORT/--/auth/callback
            // In APK build → gopocket-mensajes://auth/callback
            const redirectUri = makeRedirectUri({ path: 'auth/callback' });

            const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
                provider: 'google',
                options: {
                    redirectTo: redirectUri,
                    skipBrowserRedirect: true,
                },
            });

            if (oauthError || !data?.url) {
                throw new Error(oauthError?.message || 'No se generó el enlace de Google.');
            }

            const result = await WebBrowser.openAuthSessionAsync(data.url, redirectUri);

            if (result.type === 'success' && result.url) {
                const fragment = result.url.split('#')[1] || result.url.split('?')[1] || '';
                const params = new URLSearchParams(fragment);
                const access_token = params.get('access_token');
                const refresh_token = params.get('refresh_token');

                if (access_token && refresh_token) {
                    await supabase.auth.setSession({
                        access_token,
                        refresh_token,
                    });
                    // Short delay to ensure SecureStore persistence completes before router redirect
                    await new Promise(r => setTimeout(r, 1000));
                } else {
                    // Supabase may have set the session already via storage
                    const { data: { session } } = await supabase.auth.getSession();
                    if (!session) setError('No se pudo obtener la sesión. Intenta de nuevo.');
                }
            }
            // If result.type === 'cancel', user closed browser — do nothing
        } catch (e: any) {
            setError(e.message || 'Error al iniciar sesión con Google.');
        } finally {
            setLoading(false);
        }
    };

    const handleLogin = async () => {
        if (!email.trim() || !password) {
            setError('Ingresa tu correo y contraseña.');
            return;
        }
        setLoading(true);
        setError(null);
        const { error } = await signIn(email.trim(), password);
        if (error) setError('Correo o contraseña incorrecto. Intenta de nuevo.');
        setLoading(false);
    };

    return (
        <KeyboardAvoidingView
            style={styles.root}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <StatusBar style="light" />
            <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
                {/* Header */}
                <View style={styles.header}>
                    <View style={styles.logoRing}>
                        <Text style={styles.logoText}>💬</Text>
                    </View>
                    <Text style={styles.appTitle}>Mensajes</Text>
                    <Text style={styles.appSubtitle}>Conéctate con tus contactos</Text>
                </View>

                {/* Form card */}
                <View style={styles.card}>
                    <Text style={styles.welcomeTitle}>Inicia sesión</Text>
                    <Text style={styles.welcomeSub}>Usa tu cuenta para continuar</Text>

                    {error && (
                        <View style={styles.errorBox}>
                            <Text style={styles.errorText}>⚠ {error}</Text>
                        </View>
                    )}

                    {/* Google Button */}
                    <TouchableOpacity
                        style={[styles.btnGoogle, loading && styles.btnDisabled]}
                        onPress={handleGoogleLogin}
                        disabled={!!loading}
                        activeOpacity={0.8}
                    >
                        {loading === 'google' ? <ActivityIndicator color="#444" /> : (
                            <>
                                <Image
                                    source={{ uri: 'https://cdn1.iconfinder.com/data/icons/google-s-logo/150/Google_Icons-09-512.png' }}
                                    style={styles.googleIcon}
                                />
                                <Text style={styles.btnGoogleText}>Continuar con Google</Text>
                            </>
                        )}
                    </TouchableOpacity>

                    {/* Divider */}
                    <View style={styles.dividerWrap}>
                        <View style={styles.dividerLine} />
                        <Text style={styles.dividerText}>o con Email</Text>
                        <View style={styles.dividerLine} />
                    </View>

                    {/* Email */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Correo electrónico</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="hola@ejemplo.com"
                            placeholderTextColor="#aaa"
                            keyboardType="email-address"
                            autoCapitalize="none"
                            autoComplete="email"
                            value={email}
                            onChangeText={setEmail}
                            returnKeyType="next"
                        />
                    </View>

                    {/* Password */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Contraseña</Text>
                        <View style={styles.passwordRow}>
                            <TextInput
                                style={[styles.input, { flex: 1, marginBottom: 0 }]}
                                placeholder="••••••••"
                                placeholderTextColor="#aaa"
                                secureTextEntry={!showPassword}
                                autoComplete="current-password"
                                value={password}
                                onChangeText={setPassword}
                                returnKeyType="done"
                                onSubmitEditing={handleLogin}
                            />
                            <TouchableOpacity
                                onPress={() => setShowPassword(p => !p)}
                                style={styles.eyeBtn}
                            >
                                <Text style={styles.eyeIcon}>{showPassword ? '🙈' : '👁'}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Submit */}
                    <TouchableOpacity
                        style={[styles.btn, loading === true && styles.btnDisabled]}
                        onPress={handleLogin}
                        disabled={!!loading}
                        activeOpacity={0.85}
                    >
                        {loading === true
                            ? <ActivityIndicator color="#fff" />
                            : <Text style={styles.btnText}>Entrar con E-mail</Text>
                        }
                    </TouchableOpacity>
                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const PINK = '#E91E63';

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: PINK,
    },
    scroll: {
        flexGrow: 1,
        justifyContent: 'center',
    },
    header: {
        alignItems: 'center',
        paddingTop: 60,
        paddingBottom: 32,
    },
    logoRing: {
        width: 84,
        height: 84,
        borderRadius: 42,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
        borderWidth: 2,
        borderColor: 'rgba(255,255,255,0.4)',
    },
    logoText: {
        fontSize: 40,
    },
    appTitle: {
        fontSize: 30,
        fontWeight: '800',
        color: '#fff',
        letterSpacing: -0.5,
    },
    appSubtitle: {
        fontSize: 14,
        color: 'rgba(255,255,255,0.8)',
        marginTop: 4,
    },
    card: {
        backgroundColor: '#fff',
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        padding: 28,
        paddingBottom: 52,
        flex: 1,
        minHeight: height * 0.55,
    },
    welcomeTitle: {
        fontSize: 22,
        fontWeight: '800',
        color: '#1a1a1a',
        marginBottom: 4,
    },
    welcomeSub: {
        fontSize: 14,
        color: '#888',
        marginBottom: 24,
    },
    errorBox: {
        backgroundColor: '#fff0f4',
        borderRadius: 10,
        padding: 12,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#ffb3c6',
    },
    errorText: {
        color: '#c62828',
        fontSize: 13,
        fontWeight: '600',
    },
    inputGroup: {
        marginBottom: 16,
    },
    label: {
        fontSize: 13,
        fontWeight: '700',
        color: '#444',
        marginBottom: 6,
    },
    input: {
        backgroundColor: '#f7f7f7',
        borderRadius: 12,
        paddingVertical: Platform.OS === 'ios' ? 14 : 12,
        paddingHorizontal: 16,
        fontSize: 15,
        color: '#1a1a1a',
        borderWidth: 1.5,
        borderColor: '#ebebeb',
    },
    passwordRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    eyeBtn: {
        padding: 10,
    },
    eyeIcon: {
        fontSize: 20,
    },
    btn: {
        backgroundColor: PINK,
        borderRadius: 14,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 8,
        shadowColor: PINK,
        shadowOpacity: 0.4,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 6,
    },
    btnDisabled: {
        opacity: 0.7,
    },
    btnText: {
        color: '#fff',
        fontWeight: '800',
        fontSize: 16,
        letterSpacing: 0.3,
    },
    btnGoogle: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#fff',
        borderWidth: 1,
        borderColor: '#ddd',
        borderRadius: 14,
        paddingVertical: 14,
        marginBottom: 16,
        shadowColor: '#000',
        shadowOpacity: 0.05,
        shadowRadius: 5,
        shadowOffset: { width: 0, height: 2 },
        elevation: 2,
    },
    googleIcon: {
        width: 24,
        height: 24,
        marginRight: 12,
    },
    btnGoogleText: {
        color: '#333',
        fontWeight: '700',
        fontSize: 15,
    },
    dividerWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 20,
        gap: 12,
    },
    dividerLine: {
        flex: 1,
        height: 1,
        backgroundColor: '#eee',
    },
    dividerText: {
        color: '#aaa',
        fontSize: 12,
        fontWeight: '600',
    },
});
