import type { RoomServiceClient } from 'livekit-server-sdk';
import { extractProfileUserIdFromLiveKitIdentity } from '@/lib/live/livekitIdentity';

/**
 * Busca en la sala el `identity` real de LiveKit cuyo perfil coincide con `profileUserId`
 * (viewer-{uuid}-{sala}, host con sufijo, cam2-*, etc.).
 */
export async function resolveLiveKitIdentityForProfileUserId(
    roomService: RoomServiceClient,
    roomName: string,
    profileUserId: string
): Promise<string | null> {
    try {
        const participants = await roomService.listParticipants(roomName);
        for (const p of participants) {
            if (extractProfileUserIdFromLiveKitIdentity(p.identity) === profileUserId) {
                return p.identity;
            }
        }
    } catch {
        /* sala inexistente o error de red */
    }
    return null;
}
