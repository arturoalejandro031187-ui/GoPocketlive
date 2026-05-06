import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase, supabaseLive } from './supabase';

// ─── Show notification while app is foregrounded ──────────────────────────────
Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
    }),
});

// ─── Register device and save token to Supabase ───────────────────────────────
export async function registerForPushNotifications(userId: string): Promise<string | null> {
    if (!Device.isDevice) {
        console.log('[push] Not a physical device, skipping registration');
        return null;
    }

    const { status: existing } = await Notifications.getPermissionsAsync();
    let finalStatus = existing;

    if (existing !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
    }

    if (finalStatus !== 'granted') {
        console.warn('[push] Permission not granted:', finalStatus);
        return null;
    }

    // Android notification channel (MUST exist before sending notifications)
    if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('messages', {
            name: 'Mensajes',
            importance: Notifications.AndroidImportance.MAX,
            vibrationPattern: [0, 250, 250, 250],
            lightColor: '#E91E63',
            sound: 'default',
            lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
            showBadge: true,
        });
    }

    // Get the Expo push token
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) {
        console.warn('[push] No EAS projectId found in app config');
        return null;
    }

    let token: string | null = null;
    try {
        const result = await Notifications.getExpoPushTokenAsync({ projectId });
        token = result.data;
        console.log('[push] Got token:', token.substring(0, 30) + '...');
    } catch (e: any) {
        console.error('[push] getExpoPushTokenAsync failed:', e.message);
        return null;
    }

    if (!token) return null;

    const payload = {
        user_id: userId,
        token,
        platform: Platform.OS,
        updated_at: new Date().toISOString(),
    };

    // ── Save to MAIN database first (server now searches both DBs) ────────────
    const { error: mainErr } = await supabase
        .from('push_tokens')
        .upsert(payload, { onConflict: 'user_id,platform' });

    if (mainErr) {
        console.warn('[push] Failed to save token to MAIN DB:', mainErr.message);
    } else {
        console.log('[push] Token saved to MAIN DB ✅');
    }

    // ── Also save to LIVE database as a backup ────────────────────────────────
    const { error: liveErr } = await supabaseLive
        .from('push_tokens')
        .upsert(payload, { onConflict: 'user_id,platform' });

    if (liveErr) {
        console.warn('[push] Failed to save token to LIVE DB (non-critical):', liveErr.message);
    } else {
        console.log('[push] Token saved to LIVE DB ✅');
    }

    return token;
}

// ─── App icon badge (works on iOS natively; Samsung One UI on Android) ────────
export async function setBadgeCount(count: number): Promise<void> {
    try {
        await Notifications.setBadgeCountAsync(count);
    } catch (e) {}
}

export async function clearBadge(): Promise<void> {
    try {
        await Notifications.setBadgeCountAsync(0);
    } catch (e) {}
}

export async function incrementBadge(): Promise<void> {
    try {
        const current = await Notifications.getBadgeCountAsync();
        await Notifications.setBadgeCountAsync(current + 1);
    } catch (e) {}
}
