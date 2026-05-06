import * as ImagePicker from 'expo-image-picker';

const MAX_VIDEO_SEC = 15;

export type StoryPickSource = 'library' | 'cameraPhoto' | 'cameraVideo';

/**
 * Elige medio (galería o cámara foto/video por separado) y sube a POST /api/stories.
 * En Android, `launchCameraAsync` con `MediaTypeOptions.All` suele abrir solo foto; por eso foto y video van aparte.
 */
export async function pickAndUploadStory(
  apiBase: string,
  token: string,
  source: StoryPickSource
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!token?.trim()) return { ok: false, error: 'Sesión no válida' };

  if (source === 'library') {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') return { ok: false, error: 'Necesitamos acceso a la galería.' };
  } else {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') return { ok: false, error: 'Necesitamos acceso a la cámara.' };
  }

  const base = { allowsEditing: false as const, quality: 0.88 as const };

  let result: ImagePicker.ImagePickerResult;
  try {
    if (source === 'library') {
      result = await ImagePicker.launchImageLibraryAsync({
        ...base,
        mediaTypes: ImagePicker.MediaTypeOptions.All,
        videoMaxDuration: MAX_VIDEO_SEC,
      });
    } else if (source === 'cameraPhoto') {
      result = await ImagePicker.launchCameraAsync({
        ...base,
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
      });
    } else {
      result = await ImagePicker.launchCameraAsync({
        ...base,
        mediaTypes: ImagePicker.MediaTypeOptions.Videos,
        videoMaxDuration: MAX_VIDEO_SEC,
      });
    }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'No se pudo abrir la cámara o la galería.';
    return { ok: false, error: msg };
  }

  if (result.canceled || !result.assets?.[0]) {
    return { ok: false, error: 'cancel' };
  }

  const asset = result.assets[0];
  const isVideo = asset.type === 'video';
  const ext = isVideo ? 'mp4' : 'jpg';
  const mime = asset.mimeType ?? (isVideo ? 'video/mp4' : 'image/jpeg');
  const name = `story-${Date.now()}.${ext}`;

  if (isVideo && asset.duration != null) {
    const durSec = Math.round(asset.duration / 1000);
    if (durSec > MAX_VIDEO_SEC + 1) {
      return { ok: false, error: `El video puede durar máximo ${MAX_VIDEO_SEC} segundos.` };
    }
  }

  const form = new FormData();
  form.append('file', { uri: asset.uri, name, type: mime } as any);
  if (isVideo && asset.duration != null) {
    form.append('duration_sec', String(Math.max(1, Math.round(asset.duration / 1000))));
  }

  const baseUrl = apiBase.replace(/\/$/, '');
  const res = await fetch(`${baseUrl}/api/stories`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    return { ok: false, error: typeof json?.error === 'string' ? json.error : 'Error al subir la historia.' };
  }
  return { ok: true };
}
