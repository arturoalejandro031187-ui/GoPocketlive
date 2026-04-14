'use client';

import React from 'react';
import { X } from 'lucide-react';

interface MeetingToolsPanelProps {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    children: React.ReactNode;
    /** Rifa escritorio: panel flotante con fondo claro. */
    tone?: 'dark' | 'light';
    /**
     * `overlay`: flotante fijo (reunión genérica).
     * `embedded`: ocupa la columna lateral (`relative` + flex); el padre debe ser `flex flex-col` con altura.
     */
    layout?: 'overlay' | 'embedded';
}

export function MeetingToolsPanel({
    isOpen,
    onClose,
    title,
    children,
    tone = 'dark',
    layout = 'overlay',
}: MeetingToolsPanelProps) {
    if (!isOpen) return null;

    const light = tone === 'light';
    const embedded = layout === 'embedded';

    return (
        <div
            className={`z-[100] flex flex-col border-l ${
                embedded
                    ? `relative min-h-0 w-full flex-1 animate-in fade-in duration-200 ${
                          light ? 'border-gray-200 bg-white' : 'border-white/10 bg-black'
                      }`
                    : `fixed top-0 right-0 h-[calc(100vh-80px)] w-[360px] shadow-2xl animate-in slide-in-from-right duration-300 ${
                          light ? 'border-gray-200 bg-white' : 'border-white/10 bg-black'
                      }`
            }`}
        >
            <div className={`flex flex-shrink-0 items-center justify-between border-b p-4 ${light ? 'border-gray-200 bg-gray-100' : 'border-white/10 bg-black'}`}>
                <h2 className={`font-semibold ${light ? 'text-gray-900' : 'text-white'}`}>{title}</h2>
                <button
                    type="button"
                    onClick={onClose}
                    className={`rounded-full p-2 transition-colors ${light ? 'text-gray-500 hover:bg-gray-100 hover:text-gray-800' : 'text-gray-400 hover:bg-white/5'}`}
                >
                    <X className="h-5 w-5" />
                </button>
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
        </div>
    );
}
