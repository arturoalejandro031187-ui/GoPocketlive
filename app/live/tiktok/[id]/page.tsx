'use client';

import { useParams } from 'next/navigation';
import LiveTikTokViewer from '@/components/live/LiveTikTokViewer';

export default function TikTokViewerPage() {
    const { id } = useParams();
    const sessionId = typeof id === 'string' ? id : Array.isArray(id) ? id[0] : '';

    if (!sessionId) return null;

    return <LiveTikTokViewer sessionId={sessionId} />;
}
