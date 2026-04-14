'use client';

import { useEffect } from 'react';
import { useScreenShare, ShareMode } from './ScreenShareManager';

/**
 * ScreenShareBridge — invisible component that sits inside <LiveKitRoom>
 * and exposes the screen share controls to the parent via a callback.
 * This allows the parent to pass share functions to toolbars.
 */
export function ScreenShareBridge({
    onControlsReady,
}: {
    onControlsReady: (controls: {
        shareWindow: () => Promise<void>;
        shareBrowserTab: () => Promise<void>;
        shareBrowserTabAudioOnly: () => Promise<void>;
        shareDesktop: () => Promise<void>;
        stopSharing: () => Promise<void>;
        activeMode: ShareMode;
        isSharing: boolean;
    }) => void;
}) {
    const controls = useScreenShare();

    useEffect(() => {
        onControlsReady(controls);
    }, [
        onControlsReady,
        controls.activeMode,
        controls.isSharing,
        controls.shareBrowserTab,
        controls.shareBrowserTabAudioOnly,
        controls.shareDesktop,
        controls.shareWindow,
        controls.stopSharing,
    ]);

    return null; // renders nothing
}
