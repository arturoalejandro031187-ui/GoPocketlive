'use client';

import { useState } from 'react';
import { Share2, Copy, Check, X } from 'lucide-react';

export default function ShareLiveButton({ sessionId, title, hostName, size }: { sessionId: string; title?: string; hostName?: string; size?: string }) {
    const [open, setOpen] = useState(false);
    const [copied, setCopied] = useState(false);
    const url = typeof window !== 'undefined' ? `${window.location.origin}/live/${sessionId}` : '';

    const copy = () => {
        navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const share = async () => {
        if (navigator.share) {
            try {
                await navigator.share({
                    title: title || `¡Mira el live de ${hostName || 'un vendedor'}!`,
                    text: title,
                    url
                });
            } catch { }
        } else {
            setOpen(true);
        }
    };

    return (
        <>
            <button onClick={share} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 backdrop-blur-sm text-white text-xs hover:bg-white/20 transition-all">
                <Share2 className="w-3.5 h-3.5" /> Compartir
            </button>
            {open && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
                    <div className="bg-white rounded-xl p-6 max-w-sm w-full mx-4 shadow-xl">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="font-bold text-gray-900">Compartir Live</h3>
                            <button onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
                        </div>
                        <div className="flex items-center gap-2">
                            <input readOnly value={url} className="flex-1 text-sm border rounded-lg px-3 py-2 bg-gray-50" />
                            <button onClick={copy} className="p-2 rounded-lg bg-red-500 text-white hover:bg-red-600">
                                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
