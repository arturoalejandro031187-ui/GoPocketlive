'use client';

import React from 'react';

export type PostGiftRankingEntry = {
    rank: number;
    sender_id: string;
    total_coins: number;
    gift_count: number;
    /** Si viene de la API de regalos GoCoins en post. */
    value_unit?: 'gocoin';
    donor: { display_name: string; avatar_url?: string | null };
};

const MEDAL: Record<number, string> = { 1: '🥇', 2: '🥈', 3: '🥉' };

function CompactSlot({
    place,
    entry,
}: {
    place: 1 | 2 | 3;
    entry?: PostGiftRankingEntry;
}) {
    // Si no hay entrada, mostramos un espacio vacío proporcional para mantener el equilibrio
    if (!entry) {
        return (
            <div className="flex-1 flex items-center justify-center py-2 border border-dashed border-gray-100 rounded-xl opacity-30">
                <span className="text-[10px] grayscale">{MEDAL[place]}</span>
            </div>
        );
    }

    return (
        <div 
            className="flex-1 flex items-center gap-1.5 px-2 py-1.5 rounded-xl bg-white border border-gray-100 shadow-sm transition-all hover:shadow-md group overflow-hidden"
            title={`${entry.donor.display_name} - ${entry.gift_count} regalos`}
        >
            <span className="text-xs filter drop-shadow-sm group-hover:scale-110 transition-transform flex-shrink-0">{MEDAL[place]}</span>
            
            <div className="flex-shrink-0">
                {entry.donor.avatar_url ? (
                    <img
                        src={entry.donor.avatar_url}
                        alt=""
                        className="h-6 w-6 rounded-full object-cover ring-1 ring-purple-100"
                        loading="lazy"
                    />
                ) : (
                    <div className="flex h-6 w-6 items-center justify-center rounded-full bg-purple-100 text-[9px] font-bold text-purple-700 uppercase">
                        {entry.donor.display_name.charAt(0)}
                    </div>
                )}
            </div>
            
            <div className="flex flex-col min-w-0 flex-1">
                <span className="text-[10px] font-bold text-gray-800 truncate leading-none mb-0.5">
                    {entry.donor.display_name.split(' ')[0]}
                </span>
                <span className="text-[8px] font-medium text-teal-600 uppercase tracking-tighter">
                    {entry.value_unit === 'gocoin'
                        ? `${entry.total_coins.toLocaleString('es-MX')} GC`
                        : `${entry.gift_count} ${entry.gift_count === 1 ? 'regalo' : 'regalos'}`}
                </span>
            </div>
        </div>
    );
}

/** Versión repartida proporcionalmente del ranking de donadores */
export function PostGiftRanking({ entries }: { entries: PostGiftRankingEntry[] }) {
    // Aseguramos que siempre haya 3 espacios, incluso si no hay donadores
    const rankingMap: Record<number, PostGiftRankingEntry | undefined> = {};
    if (entries) {
        entries.forEach(e => {
            if (e.rank <= 3) rankingMap[e.rank] = e;
        });
    }

    return (
        <div className="flex items-stretch gap-2 w-full" aria-label="Top donadores">
            <CompactSlot place={2} entry={rankingMap[2]} />
            <CompactSlot place={1} entry={rankingMap[1]} />
            <CompactSlot place={3} entry={rankingMap[3]} />
        </div>
    );
}
