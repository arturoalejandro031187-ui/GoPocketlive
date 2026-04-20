/**
 * Columnas que usa el listado del almacén y del canal público.
 * Debe coincidir con `user_video_files` tras las migraciones:
 * - 20260216120000 (likes, descripción, miniatura)
 * - 20260519120000 (view_count, play_count)
 * - 20260519140000 (visibility)
 */
export const USER_VIDEO_FILES_LIST_COLUMNS =
    'id, channel_id, title, public_url, bytes, content_type, created_at, description, thumbnail_url, like_count, view_count, play_count, visibility' as const;
