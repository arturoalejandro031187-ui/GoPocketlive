'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';

import { LOTERIA_CARDS } from './LoteriaCardsData';

const CACHE_Q = 'v2_gopocket';

export function getLoteriaCardImageCandidates(id: number): string[] {
  const r2LoteriaBase = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL || 'https://pub-5b2462102a09402eaad6f79f06b296c3.r2.dev').replace(/\/+$/, '');
  const n = String(id);
  const q = `?v=${CACHE_Q}`;
  /** Devolvemos directo el .jpg porque subimos loteria como jpgs de muy alta calidad.
   *  Usaremos next/image para comprimir a webp en el borde (Edge). */
  return [
    `${r2LoteriaBase}/loteria/${n}.jpg${q}`,
  ];
}

/** Carta lotería (mismo aspecto host / espectador en barra lateral). */
export function LoteriaCardFace({
  cardIdStr,
  variant = 'sidebar',
}: {
  cardIdStr: string;
  variant?: 'sidebar' | 'fill';
}) {
  const card = LOTERIA_CARDS.find((c) => c.id.toString() === cardIdStr);
  const [failed, setFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);

  useEffect(() => {
    setFailed(false);
    setImgLoaded(false);
  }, [cardIdStr]);

  const handleError = (id: number, el: HTMLImageElement) => {
    const candidates = getLoteriaCardImageCandidates(id);
    const nextTry = Number(el.dataset.tryIdx || '0') + 1;
    if (nextTry < candidates.length) {
      el.dataset.tryIdx = String(nextTry);
      el.src = candidates[nextTry];
      return;
    }
    setFailed(true);
  };

  if (!card) return null;

  const frame =
    variant === 'sidebar'
      ? 'w-full max-w-[200px] sm:max-w-[220px] max-h-[240px] sm:max-h-[260px] mx-auto'
      : 'w-full max-h-full max-w-full';

  const emojiCls = variant === 'sidebar' ? 'text-5xl sm:text-6xl' : 'text-6xl sm:text-7xl';

  return (
    <div
      className={`relative isolate flex min-h-0 flex-col bg-[#f8f5eb] aspect-[3/4] rounded-xl border-[3px] border-[#2d2d2d] shadow-2xl overflow-hidden ${frame}`}
    >
      <div className="absolute top-1 left-1.5 text-[10px] sm:text-xs font-black text-red-600 z-10 pointer-events-none drop-shadow-sm">
        {card.id}
      </div>
      <div className="relative flex-1 min-h-0 flex items-center justify-center p-1 pt-5">
        {!failed ? (
          <div className="relative isolate w-full h-full">
            <Image
              src={getLoteriaCardImageCandidates(card.id)[0]}
              alt={card.name}
              fill
              unoptimized={false}
              sizes="(max-width: 768px) 150px, 200px"
              quality={70}
              className={`w-full h-full object-contain object-center transition-opacity duration-300 ${!imgLoaded ? 'opacity-0' : 'opacity-100'}`}
              onError={() => setFailed(true)}
              onLoad={() => setImgLoaded(true)}
            />
            {!imgLoaded && (
              <div className="absolute inset-0 flex flex-col items-center justify-center animate-pulse opacity-50 text-[#2d2d2d]/50">
                <div className="text-3xl mb-1">{card.emoji}</div>
              </div>
            )}
          </div>
        ) : (
          <div className={`flex items-center justify-center ${emojiCls} drop-shadow-md`}>{card.emoji}</div>
        )}
      </div>
      <div className="shrink-0 bg-[#f8f5eb] border-t border-black/10 px-1 py-1">
        <div className="uppercase font-black text-[#2d2d2d] text-center text-[9px] sm:text-[10px] leading-tight truncate">
          {card.name}
        </div>
      </div>
    </div>
  );
}
