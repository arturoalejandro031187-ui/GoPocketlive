const API = process.env.EXPO_PUBLIC_API_URL ?? 'https://live.gopocket.com.mx';

export async function apiFetch<T>(
  path: string,
  token: string | null,
  options: RequestInit = {}
): Promise<T | null> {
  if (!token) return null;
  try {
    const res = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.headers ?? {}),
      },
    });
    if (!res.ok) return null;
    return res.json() as Promise<T>;
  } catch {
    return null;
  }
}

// ── Posts ─────────────────────────────────────────────────────────────────────
export interface Post {
  id: string;
  body: string | null;
  images: string[];
  created_at: string;
  user_id: string;
  live_session_id?: string | null;
  reaction_count: number;
  comment_count: number;
  liked_by_me: boolean;
  profiles: {
    full_name: string | null;
    nickname: string | null;
    avatar_url: string | null;
  } | null;
  link_preview?: Record<string, unknown> | null;
}

export async function fetchPosts(
  page: number,
  token: string | null
): Promise<{ posts: Post[]; hasMore: boolean }> {
  const data = await apiFetch<{ posts: Post[]; hasMore: boolean }>(
    `/api/social/posts?page=${page}&mode=global`,
    token
  );
  return data ?? { posts: [], hasMore: false };
}

export async function likePost(postId: string, token: string): Promise<boolean> {
  const data = await apiFetch<{ liked: boolean }>(`/api/social/posts/${postId}/react`, token, {
    method: 'POST',
    body: JSON.stringify({ type: 'heart' }),
  });
  return data?.liked ?? false;
}

export async function deletePost(postId: string, token: string): Promise<boolean> {
  const data = await apiFetch<{ success: boolean }>(`/api/social/posts/${postId}`, token, {
    method: 'DELETE',
  });
  return data?.success ?? false;
}

// ── Comments ──────────────────────────────────────────────────────────────────
export interface Comment {
  id: string;
  body: string;
  created_at: string;
  user_id: string;
  profiles: { full_name: string | null; nickname: string | null; avatar_url: string | null } | null;
}

export async function fetchComments(postId: string, token: string | null): Promise<Comment[]> {
  const data = await apiFetch<{ comments: Comment[] }>(
    `/api/social/posts/${postId}/comments`,
    token
  );
  return data?.comments ?? [];
}

export async function addComment(
  postId: string,
  body: string,
  token: string
): Promise<Comment | null> {
  return apiFetch<Comment>(`/api/social/posts/${postId}/comments`, token, {
    method: 'POST',
    body: JSON.stringify({ body }),
  });
}

// ── Profile ───────────────────────────────────────────────────────────────────
export interface PublicProfile {
  id: string;
  full_name: string | null;
  nickname: string | null;
  avatar_url: string | null;
  avatar_ring_color: string | null;
  bio: string | null;
  follower_count: number;
  following_count: number;
  post_count: number;
  is_following: boolean;
}

export async function fetchPublicProfile(
  userId: string,
  token: string | null
): Promise<PublicProfile | null> {
  return apiFetch<PublicProfile>(`/api/profile?userId=${userId}`, token);
}

// ── Wallet ────────────────────────────────────────────────────────────────────
export interface WalletBalance {
  balance: number;
  currency: string;
}

export async function fetchWalletBalance(token: string): Promise<WalletBalance | null> {
  return apiFetch<WalletBalance>('/api/wallet/balance', token);
}

export interface Transaction {
  id: string;
  type: string;
  amount: number;
  description: string | null;
  created_at: string;
  status: string;
}

export async function fetchTransactions(token: string): Promise<Transaction[]> {
  const data = await apiFetch<{ transactions: Transaction[] }>('/api/wallet/transactions', token);
  return data?.transactions ?? [];
}

// ── Notifications (misma API que la web: GET /api/notifications/list) ───────
export interface AppNotification {
  id: string;
  type: string;
  kind?: string;
  title?: string | null;
  message: string;
  is_read: boolean;
  created_at: string;
  data?: Record<string, unknown>;
}

function mapNotificationListRow(row: Record<string, unknown>): AppNotification {
  const data =
    row.data && typeof row.data === 'object' && !Array.isArray(row.data)
      ? (row.data as Record<string, unknown>)
      : {};
  const kindRaw = String(row.kind || data.kind || row.type || '').trim().toLowerCase();
  const body =
    (typeof row.body === 'string' && row.body) ||
    (typeof row.message === 'string' && row.message) ||
    '';
  const title = (typeof row.title === 'string' && row.title) || null;
  const isRead = row.is_read === true || row.read === true;
  return {
    id: String(row.id),
    type: kindRaw || 'notification',
    kind: kindRaw || undefined,
    title,
    message: body,
    is_read: isRead,
    created_at: String(row.created_at || ''),
    data,
  };
}

export async function fetchNotifications(token: string): Promise<AppNotification[]> {
  if (!token) return [];
  try {
    const res = await fetch(`${API}/api/notifications/list?limit=50`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    const j = (await res.json().catch(() => ({}))) as { rows?: Record<string, unknown>[] };
    if (!res.ok) return [];
    const rows = Array.isArray(j.rows) ? j.rows : [];
    return rows.map(mapNotificationListRow);
  } catch {
    return [];
  }
}

/** Misma fuente que la campana de la web: `GET /api/notifications/list`. */
export async function fetchNotificationUnreadCount(token: string): Promise<number> {
  const data = await apiFetch<{ unread_count?: number }>('/api/notifications/list?limit=1', token);
  return typeof data?.unread_count === 'number' ? data.unread_count : 0;
}

export async function markNotificationRead(id: string, token: string): Promise<void> {
  if (!token) return;
  await fetch(`${API}/api/notifications/mark-read`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ ids: [id] }),
  });
}

export async function markNotificationsReadBatch(ids: string[], token: string): Promise<boolean> {
  if (!token || !ids.length) return false;
  try {
    const res = await fetch(`${API}/api/notifications/mark-read`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ids }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// ── Communities ───────────────────────────────────────────────────────────────
export interface Community {
  id: string;
  name: string;
  description: string | null;
  cover_url: string | null;
  member_count: number;
  is_member: boolean;
}

export async function fetchCommunities(token: string | null): Promise<Community[]> {
  const data = await apiFetch<{ communities: Community[] }>('/api/communities', token);
  return data?.communities ?? [];
}

// ── Recompensas ───────────────────────────────────────────────────────────────
export type RewardsChallenge = {
  id: number;
  title: string;
  description: string;
  points: number;
  progress: number;
  goal: number;
  completed: boolean;
  points_awarded?: number;
  kind?: string;
};

export type RewardsMePayload = {
  ok?: boolean;
  enrollment: {
    participating: boolean;
    participating_at: string | null;
    referral_code: string;
    referred_by_user_id: string | null;
    total_points: number;
  };
  challenges: RewardsChallenge[];
};

export async function fetchRewardsMe(token: string | null): Promise<RewardsMePayload | null> {
  return apiFetch<RewardsMePayload>('/api/rewards/me', token);
}

export async function postRewardsParticipate(token: string | null): Promise<boolean> {
  const data = await apiFetch<{ ok?: boolean }>('/api/rewards/participate', token, { method: 'POST' });
  return Boolean(data?.ok);
}
