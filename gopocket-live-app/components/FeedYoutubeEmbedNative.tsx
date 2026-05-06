import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { WebView } from 'react-native-webview';
import * as WebBrowser from 'expo-web-browser';
import { getLiveSiteOrigin } from '@/lib/liveSiteLinks';

/** Puente en el sitio (mismo origen que API): el HTML del embed envía Referer válido → evita error 153 en WebView. */
function embedBridgeUri(id: string): string {
  const base = getLiveSiteOrigin().replace(/\/+$/, '');
  return `${base}/embed/youtube/${encodeURIComponent(id)}`;
}

/**
 * YouTube en el muro nativo (paridad con `FeedYoutubeEmbed` en web).
 * WebView carga `/embed/youtube/:id` en el sitio (Referer válido → evita error 153).
 */
export function FeedYoutubeEmbedNative({ videoId }: { videoId: string }) {
  const id = String(videoId || '').trim();
  if (!id) return null;
  const uri = embedBridgeUri(id);

  const openExternal = () => {
    void WebBrowser.openBrowserAsync(`https://www.youtube.com/watch?v=${encodeURIComponent(id)}`);
  };

  return (
    <View style={s.wrap}>
      <WebView
        source={{ uri }}
        style={s.web}
        allowsFullscreenVideo
        /** iOS: reproducción en línea dentro del feed */
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        javaScriptEnabled
        domStorageEnabled
        startInLoadingState
        mixedContentMode="compatibility"
        setSupportMultipleWindows={false}
        nestedScrollEnabled
        scrollEnabled={false}
        originWhitelist={['https://*', 'http://*']}
        {...(Platform.OS === 'android' ? { androidLayerType: 'hardware' as const } : {})}
      />
      <TouchableOpacity style={s.linkOut} onPress={openExternal} activeOpacity={0.88} accessibilityRole="button">
        <Text style={s.linkOutText}>Abrir en YouTube</Text>
      </TouchableOpacity>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {
    marginTop: 8,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  web: {
    width: '100%',
    minHeight: 200,
    aspectRatio: 16 / 9,
    backgroundColor: '#000',
  },
  linkOut: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(0,0,0,0.72)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  linkOutText: { color: '#fff', fontSize: 11, fontWeight: '700' },
});
