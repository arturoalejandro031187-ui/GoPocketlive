# Implementation Plan - Floating QR Cameras (P8)

The goal is to change the multi-camera layout from a split-screen grid to a "Floating Cameras" (PiP) style, where the main camera occupies the full background and additional QR cameras appear as overlays.

## Proposed Changes

### [Live Component]
#### [MODIFY] [page.tsx](file:///c:/Users/ALEJANDRO/Documents/GOPOCKET%20LIVE%20ORIGINAL/app/live/[id]/page.tsx)
- Modify the `LiveVideo` component's rendering logic.
- Replace the `flex` grid layout with an `absolute` overlay layout for `qrCamTracks`.
- Main camera will now occupy 100% width and height.
- QR cameras will be positioned as small floating windows (e.g., bottom-right corner) with `framer-motion` for smooth entry/exit.
- Add "drag" capability (optional but good for 'floating' feel) or fixed PiP positions.

## Verification Plan

### Manual Verification
1. Open the live session as a Host.
2. Connect one mobile phone via QR code.
3. Verify the phone camera appears as a small floating window over the main host camera.
4. Connect a second mobile phone via QR code.
5. Verify both phone cameras appear as floating windows (e.g., stacked in the corner).
6. Verify the UI remains clear and the "Principal" camera is still visible.
