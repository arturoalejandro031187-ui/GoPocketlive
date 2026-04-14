'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { LOTERIA_CARDS } from './LoteriaCardsData';

export interface LoteriaViewerOverlayProps {
  currentCard: string | null;
  showBoard: boolean;
  className?: string; // para posicionarlo de manera segura (safe areas)
}

export function LoteriaViewerOverlay({ currentCard, showBoard, className = '' }: LoteriaViewerOverlayProps) {
  const [displayedCard, setDisplayedCard] = useState<string | null>(null);
  const [failedCardImages, setFailedCardImages] = useState<Set<number>>(new Set());
  const r2LoteriaBase = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL || 'https://pub-5b2462102a09402eaad6f79f06b296c3.r2.dev').replace(/\/+$/, '');
  const getCardImageCandidates = (id: number) => {
    const n = String(id);
    const p = String(id).padStart(2, '0');
    return [
      `${r2LoteriaBase}/loteria/${n}.jpg`,
      `${r2LoteriaBase}/loteria/${p}.jpg`,
      `${r2LoteriaBase}/loteria/${n}.jpeg`,
      `${r2LoteriaBase}/loteria/${p}.jpeg`,
      `${r2LoteriaBase}/loteria/${n}.png`,
      `${r2LoteriaBase}/loteria/${p}.png`,
      `${r2LoteriaBase}/loteria/${n}.webp`,
      `${r2LoteriaBase}/loteria/${p}.webp`,
    ];
  };
  const handleCardImageError = (id: number, el: HTMLImageElement) => {
    const candidates = getCardImageCandidates(id);
    const nextTry = Number(el.dataset.tryIdx || '0') + 1;
    if (nextTry < candidates.length) {
      el.dataset.tryIdx = String(nextTry);
      el.src = candidates[nextTry];
      return;
    }
    setFailedCardImages((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };
  
  // Track previous card to know when it actually changes to trigger animation & SFX
  useEffect(() => {
    if (showBoard && currentCard) {
      if (currentCard !== displayedCard) {
        setDisplayedCard(currentCard);
        
        // Efecto de sonido (Vibe Coding SFX)
        try {
          const AC = window.AudioContext || (window as any).webkitAudioContext;
          if (AC) {
            const ctx = new AC();
            ctx.resume();
            const t0 = ctx.currentTime;
            
            // Un "whoosh" o campana rápida
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(600, t0);
            osc.frequency.exponentialRampToValueAtTime(100, t0 + 0.3);
            
            gain.gain.setValueAtTime(0, t0);
            gain.gain.linearRampToValueAtTime(0.1, t0 + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.3);
            
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t0);
            osc.stop(t0 + 0.3);
          }
        } catch (e) {}
      }
    } else {
      if (!showBoard) setDisplayedCard(null); // OCULTAR si el Host lo apaga
    }
  }, [currentCard, showBoard, displayedCard]);

  const cardData = displayedCard ? LOTERIA_CARDS.find(c => c.id.toString() === displayedCard) : null;

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-50 flex min-h-0 items-center justify-center overflow-hidden p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] ${className}`}
    >
      <AnimatePresence>
        {cardData && (
          <motion.div
            key={cardData.id}
            initial={{ opacity: 0, scale: 0.94, x: 24 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.2 } }}
            transition={{ type: 'tween', duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto flex min-h-0 max-h-full w-full max-w-[min(76vw,18rem)] items-center justify-center sm:max-w-[min(72vw,20rem)]"
          >
            {/* Tamaño tipo “tarjeta”: no debe tapar casi todo el video (antes ~85dvh) */}
            <div className="relative isolate mx-auto flex min-h-0 w-full max-w-full flex-col bg-[#f8f5eb] aspect-[3/4] rounded-2xl border-[4px] border-[#2d2d2d] shadow-[0_16px_40px_rgba(0,0,0,0.45)] ring-2 ring-white/15 overflow-hidden max-h-[min(42dvh,320px)] sm:max-h-[min(46dvh,360px)]">
              <div className="w-full flex justify-start pl-2 pt-2 shrink-0">
                <span className="text-lg sm:text-xl font-black text-[#d32f2f] drop-shadow-sm font-serif">
                  {cardData.id}
                </span>
              </div>

              <div className="flex-1 min-h-0 flex items-center justify-center px-2 pb-14">
                {cardData && !failedCardImages.has(cardData.id) ? (
                  <img
                    src={getCardImageCandidates(cardData.id)[0]}
                    data-try-idx="0"
                    alt={cardData.name}
                    className="h-full w-full object-contain object-center rounded-lg drop-shadow-md"
                    onError={(e) => handleCardImageError(cardData.id, e.currentTarget)}
                  />
                ) : (
                  <span className="text-7xl sm:text-8xl">{cardData.emoji}</span>
                )}
              </div>

              <div className="absolute bottom-0 left-0 right-0 bg-[#d32f2f] text-white py-2 px-2 text-center shadow-md">
                <span className="uppercase font-black tracking-widest text-sm sm:text-base w-full truncate block px-1">
                  {cardData.name}
                </span>
              </div>

              <div className="absolute inset-0 bg-gradient-to-tr from-[#f8f5eb]/0 to-[#2d2d2d]/5 -z-10 mix-blend-overlay pointer-events-none" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
