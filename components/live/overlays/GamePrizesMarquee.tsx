'use client';

import React from 'react';
import type { GamePrize } from '@/components/meeting/HostStateBroadcaster';
import { Gift, Banknote, Image as ImageIcon } from 'lucide-react';

interface GamePrizesMarqueeProps {
  prizes: GamePrize[];
  variant?: 'marquee' | 'sidebar';
}

export function GamePrizesMarquee({ prizes, variant = 'marquee' }: GamePrizesMarqueeProps) {
  if (!prizes || prizes.length === 0) return null;

  // Sorting strictly by rank
  const sortedPrizes = [...prizes].sort((a, b) => a.rank - b.rank);

  if (variant === 'sidebar') {
    return (
      <div className="flex flex-col gap-2 p-3 bg-gradient-to-br from-[#1e1e24] to-[#121215] border-b border-indigo-500/20 shrink-0">
        <h3 className="text-[10px] font-black uppercase tracking-widest text-indigo-400 flex items-center gap-1.5 px-1">
          <Gift className="w-3.5 h-3.5" /> En Juego
        </h3>
        <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-hide snap-x px-1">
          {sortedPrizes.map((prize) => (
            <div key={prize.id} className="relative flex flex-col min-w-[120px] max-w-[120px] items-start p-2.5 bg-white/5 border border-white/10 rounded-xl snap-start shrink-0 hover:bg-white/10 transition-colors group">
              <span className="absolute -top-1.5 -right-1.5 bg-amber-500 text-black font-black text-[9px] w-4 h-4 rounded-full flex items-center justify-center shadow-md">
                {prize.rank}
              </span>
              <div className="w-8 h-8 rounded-lg bg-black/50 flex items-center justify-center overflow-hidden border border-white/5 mb-1.5 shrink-0">
                 {prize.type === 'physical' ? (
                    prize.imageUrl ? (
                        <img src={prize.imageUrl} alt={prize.title} className="w-full h-full object-cover" />
                    ) : (
                        <Gift className="w-4 h-4 text-emerald-400" />
                    )
                 ) : (
                    <Banknote className="w-4 h-4 text-emerald-400" />
                 )}
              </div>
              <p className="text-[11px] font-bold text-white line-clamp-2 leading-tight w-full" title={prize.title}>{prize.title}</p>
              {prize.type === 'cash' && prize.amount != null && (
                 <p className="text-[10px] font-black text-emerald-400 mt-0.5 numeric-font">${prize.amount.toLocaleString('en-US')}</p>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Marquee Variante
  return (
    <div className="w-full overflow-hidden bg-gradient-to-r from-transparent via-[#1e1e24]/80 to-transparent border-y border-white/5 py-1.5 relative pointer-events-none flex shrink-0">
      <div className="absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-[#1e1e24] to-transparent z-10" />
      <div className="absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[#1e1e24] to-transparent z-10" />
      
      {/* CSS anim marquee trick: duplicate elements */}
      <div className="flex w-max animate-marquee whitespace-nowrap items-center hover:pause">
        {[...sortedPrizes, ...sortedPrizes, ...sortedPrizes, ...sortedPrizes].map((prize, idx) => (
          <div key={`${prize.id}-${idx}`} className="flex items-center gap-3 px-6 border-r border-white/10 last:border-0 shrink-0">
            <div className="flex items-center justify-center w-5 h-5 rounded overflow-hidden shadow bg-black border border-white/10">
               {prize.type === 'physical' ? (
                  prize.imageUrl ? (
                      <img src={prize.imageUrl} alt="" className="w-full h-full object-cover" />
                  ) : <Gift className="w-3 h-3 text-emerald-400" />
               ) : <Banknote className="w-3 h-3 text-emerald-400" />}
            </div>
            <div className="flex flex-col justify-center">
              <span className="text-[11px] font-black text-amber-400 uppercase tracking-widest leading-none drop-shadow-sm flex items-center gap-1">
                {prize.rank}º PREMIO
              </span>
              <span className="text-xs font-bold text-white leading-tight mt-0.5 flex items-center gap-1">
                {prize.title} 
                {prize.type === 'cash' && prize.amount != null && (
                  <span className="text-emerald-400 font-black"> ${prize.amount.toLocaleString('en-US')}</span>
                )}
              </span>
            </div>
          </div>
        ))}
      </div>

      <style dangerouslySetInnerHTML={{__html: `
        @keyframes marquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); } 
        }
        .animate-marquee {
          animation: marquee 30s linear infinite;
        }
        .animate-marquee:hover {
          animation-play-state: paused;
        }
      `}} />
    </div>
  );
}
