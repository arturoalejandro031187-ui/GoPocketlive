// Supabase client — platform-aware storage (SecureStore on native, localStorage on web)
import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

// Web: use localStorage (SecureStore is not available in browsers)
const WebStorageAdapter = {
    getItem: (key: string): string | null => {
        if (typeof localStorage !== 'undefined') return localStorage.getItem(key);
        return null;
    },
    setItem: (key: string, value: string): void => {
        if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
    },
    removeItem: (key: string): void => {
        if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
    },
};

// Native: use SecureStore (encrypted on-device storage)
const NativeStorageAdapter = {
    getItem: (key: string) => SecureStore.getItemAsync(key),
    setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
    removeItem: (key: string) => SecureStore.deleteItemAsync(key),
};

const storageAdapter = Platform.OS === 'web' ? WebStorageAdapter : NativeStorageAdapter;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
        storage: storageAdapter as any,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        // Bypass navigator.locks for Node 24 / Metro compatibility
        lock: async (_name: string, _acquireTimeout: number, fn: (value: string) => Promise<string>) => {
            return await fn('lock-bypass');
        },
    },
});

const LIVE_URL = process.env.EXPO_PUBLIC_SUPABASE_LIVE_URL ?? '';
const LIVE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_LIVE_ANON_KEY ?? '';

// Specific client just for real-time subscriptions on the Live database.
export const supabaseLive = createClient(LIVE_URL, LIVE_ANON_KEY, {
    auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
    },
});
