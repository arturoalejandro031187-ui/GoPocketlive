'use client';

import { useState, useEffect } from 'react';
import { DashboardRealStudioEmbed } from '@/components/dashboard/DashboardRealStudioEmbed';

export default function ConciertosPage() {
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        const t = setTimeout(() => setLoading(false), 300);
        return () => clearTimeout(t);
    }, []);

    if (loading) {
        return (
            <div className="flex h-[80vh] items-center justify-center">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-pink-500 border-t-transparent" />
            </div>
        );
    }

    return (
        <div className="flex h-screen min-h-0 flex-col bg-[#F0F2F5]">
            <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                <DashboardRealStudioEmbed eventType="concierto" title="Concierto / evento — panel" />
            </div>
        </div>
    );
}
