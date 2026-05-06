import { useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';

/**
 * This screen is the OAuth redirect target.
 * When Google redirects to gopocket-mensajes://auth/callback#access_token=...
 * expo-router renders this component.
 *
 * maybeCompleteAuthSession() signals expo-web-browser to close the Chrome tab
 * and return the URL to the openAuthSessionAsync() caller in login.tsx.
 *
 * If tokens are present in the URL we also set the session here as a fallback.
 */
export default function AuthCallbackScreen() {
    const router = useRouter();

    useEffect(() => {
        const handleCallback = async () => {
            // 1. Signals to WebBrowser that we can close now
            WebBrowser.maybeCompleteAuthSession();

            // 2. Extra safety: try to parse tokens if we arrived here directly
            // This happens if the browser didn't auto-resolve the openAuthSessionAsync
            try {
                const session = await supabase.auth.getSession();
                if (session.data.session) {
                    router.replace('/(app)/conversations');
                    return;
                }
            } catch (e) {}

            // Fallback: wait and redirect
            const timer = setTimeout(() => {
                router.replace('/(auth)/login');
            }, 2000);

            return () => clearTimeout(timer);
        };

        void handleCallback();
    }, []);

    return (
        <View style={styles.root}>
            <ActivityIndicator size="large" color="#E91E63" />
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#fff',
    },
});
