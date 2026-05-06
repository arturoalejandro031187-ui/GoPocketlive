// Push Notification service — registro, handlers y deep-link routing
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { router } from 'expo-router';
import { supabase } from './supabase';

// ── Global notification handler (shown while app in foreground) ──────────────
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

// ── Register device & save push token to Supabase ────────────────────────────
export async function registerForPushNotifications(userId: string): Promise<string | null> {
  try {
    if (!Device.isDevice) return null; // simulators can't receive push

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.warn('[Push] Permission not granted');
      return null;
    }

    // Android channel required for Expo SDK 44+
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'GoPocket Live',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#E91E63',
        sound: 'default',
      });
    }

    const tokenData = await Notifications.getExpoPushTokenAsync({
      projectId: 'd5ba9e1d-83ab-4b7d-8d73-302fd6ad6333',
    });

    const token = tokenData.data;

    // Persist token in Supabase (upsert — idempotent)
    await supabase
      .from('profiles')
      .update({ push_token: token })
      .eq('id', userId);

    console.log('[Push] Token registered:', token.substring(0, 30) + '...');
    return token;
  } catch (e) {
    console.warn('[Push] registerForPushNotifications error:', e);
    return null;
  }
}

// ── Deep-link router from notification tap ───────────────────────────────────
export function handleNotificationTap(response: Notifications.NotificationResponse): void {
  try {
    const data = response.notification.request.content.data as Record<string, any>;
    const type: string = data?.type ?? '';

    switch (type) {
      case 'new_comment':
      case 'new_like':
        if (data?.post_id) router.push(`/post/${data.post_id}` as any);
        break;
      case 'new_live':
      case 'live_started':
        if (data?.session_id) router.push(`/evento/${data.session_id}` as any);
        break;
      case 'new_follower':
        if (data?.from_user_id) router.push(`/perfil/${data.from_user_id}` as any);
        break;
      case 'notification':
        router.push('/mi-cuenta/notificaciones' as any);
        break;
      default:
        router.push('/(tabs)' as any);
    }
  } catch (e) {
    console.warn('[Push] handleNotificationTap error:', e);
  }
}

// ── Get badge count from unread notifications ────────────────────────────────
export async function syncNotificationBadge(userId: string): Promise<void> {
  try {
    const { count } = await supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('is_read', false);

    await Notifications.setBadgeCountAsync(count ?? 0);
  } catch {
    // non-critical
  }
}
