export type LiveChatMessageModerateAction = 'hide' | 'show' | 'delete';

export async function moderateLiveChatMessage(
    sessionId: string,
    messageId: string,
    action: LiveChatMessageModerateAction,
    accessToken: string
): Promise<{ ok: boolean; error?: string }> {
    const res = await fetch('/api/live/chat/message', {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ session_id: sessionId, message_id: messageId, action }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error || 'Error' };
    return { ok: true };
}
