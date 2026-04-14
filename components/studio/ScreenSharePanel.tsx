'use client';

import { useState } from 'react';
import { Monitor, AppWindow, X, Loader2 } from 'lucide-react';
import { useScreenShare } from '@/components/meeting/ScreenShareManager';

/**
 * ScreenSharePanel — UI for sharing windows or desktop.
 * Must be rendered inside <LiveKitRoom> since it uses useScreenShare hook.
 */
export function ScreenSharePanel() {
    const { shareWindow, shareBrowserTab, shareDesktop, stopSharing, activeMode, isSharing } = useScreenShare();
    const [loading, setLoading] = useState(false);

    const handleShare = async (mode: 'window' | 'desktop' | 'browser') => {
        setLoading(true);
        try {
            if (mode === 'browser') await shareBrowserTab();
            else if (mode === 'window') await shareWindow();
            else await shareDesktop();
        } finally {
            setLoading(false);
        }
    };

    const handleStop = async () => {
        setLoading(true);
        try { await stopSharing(); }
        finally { setLoading(false); }
    };

    if (isSharing) {
        return (
            <div className="space-y-2">
                <div className="flex items-center gap-2 bg-green-500/10 border border-green-500/30 rounded-xl px-3 py-2.5">
                    <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                    <span className="text-green-400 text-xs font-bold flex-1">
                        {activeMode === 'desktop' ? '🖥️ Escritorio compartido' : activeMode === 'browser' ? '🌐 Pestaña compartida (audio)' : '📱 Ventana compartida'}
                    </span>
                </div>
                <button
                    onClick={handleStop}
                    disabled={loading}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-500/30 text-red-400 hover:text-red-300 transition-all text-xs font-bold disabled:opacity-50"
                >
                    {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
                    Dejar de compartir
                </button>
            </div>
        );
    }

    return (
        <div className="grid grid-cols-3 gap-2">
            <button
                onClick={() => handleShare('browser')}
                disabled={loading}
                className="flex flex-col items-center gap-1.5 py-3 rounded-xl border border-white/10 bg-white/5 hover:bg-emerald-500/10 hover:border-emerald-500/30 transition-all text-gray-400 hover:text-emerald-400 disabled:opacity-50"
            >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <AppWindow className="w-5 h-5" />}
                <span className="text-[10px] font-bold text-center leading-tight">Pestaña + audio</span>
            </button>
            <button
                onClick={() => handleShare('window')}
                disabled={loading}
                className="flex flex-col items-center gap-1.5 py-3 rounded-xl border border-white/10 bg-white/5 hover:bg-purple-500/10 hover:border-purple-500/30 transition-all text-gray-400 hover:text-purple-400 disabled:opacity-50"
            >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <AppWindow className="w-5 h-5" />}
                <span className="text-[10px] font-bold">Ventana</span>
            </button>
            <button
                onClick={() => handleShare('desktop')}
                disabled={loading}
                className="flex flex-col items-center gap-1.5 py-3 rounded-xl border border-white/10 bg-white/5 hover:bg-cyan-500/10 hover:border-cyan-500/30 transition-all text-gray-400 hover:text-cyan-400 disabled:opacity-50"
            >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Monitor className="w-5 h-5" />}
                <span className="text-[10px] font-bold">Escritorio</span>
            </button>
        </div>
    );
}
