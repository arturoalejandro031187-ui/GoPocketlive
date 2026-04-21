// Supabase client for the standalone Messages app
// Platform-aware storage: SecureStore on native, localStorage on web
import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

// Web: use localStorage; Native: use SecureStore
const storage =
    Platform.OS === 'web'
        ? {
              getItem: (key: string) => Promise.resolve(localStorage.getItem(key)),
              setItem: (key: string, value: string) => { localStorage.setItem(key, value); return Promise.resolve(); },
              removeItem: (key: string) => { localStorage.removeItem(key); return Promise.resolve(); },
          }
        : {
              getItem: (key: string) => SecureStore.getItemAsync(key),
              setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
              removeItem: (key: string) => SecureStore.deleteItemAsync(key),
          };

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
        storage: storage as any,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
    },
});
