'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BINGO_BALLS } from './BingoBallsData';

export interface BingoViewerOverlayProps {
  currentBall: number | null;
  showBoard: boolean;
  className?: string;
}

/** Overlay a pantalla completa para espectadores/host: última bola (misma idea que LoteriaViewerOverlay). */
export function BingoViewerOverlay({ currentBall, showBoard, className = '' }: BingoViewerOverlayProps) {
  const [displayedBall, setDisplayedBall] = useState<number | null>(null);

  useEffect(() => {
    if (showBoard && currentBall != null && Number.isFinite(currentBall) && currentBall > 0) {
      if (currentBall !== displayedBall) {
        setDisplayedBall(currentBall);
        try {
          const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AC) {
            const ctx = new AC();
            void ctx.resume();
            const t0 = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(520, t0);
            osc.frequency.exponentialRampToValueAtTime(880, t0 + 0.12);
            gain.gain.setValueAtTime(0, t0);
            gain.gain.linearRampToValueAtTime(0.08, t0 + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t0);
            osc.stop(t0 + 0.22);
          }
        } catch {
          /* noop */
        }
      }
    } else {
      if (!showBoard) setDisplayedBall(null);
    }
  }, [currentBall, showBoard, displayedBall]);

  const ballData = displayedBall != null ? BINGO_BALLS.find((b) => b.id === displayedBall) : null;

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-50 flex min-h-0 items-center justify-center overflow-hidden p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] ${className}`}
    >
      <AnimatePresence>
        {ballData && (
          <motion.div
            key={ballData.id}
            initial={{ opacity: 0, scale: 0.88, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.18 } }}
            transition={{ type: 'tween', duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none flex flex-col items-center justify-center gap-3"
          >
            <div className="relative">
              <div className="absolute inset-0 scale-110 rounded-full bg-emerald-500/25 blur-3xl" />
              <div
                className={`relative z-10 flex h-[min(42vw,11rem)] w-[min(42vw,11rem)] sm:h-44 sm:w-44 flex-col items-center justify-center rounded-full border-4 border-white/25 shadow-[0_20px_50px_rgba(0,0,0,0.55)] ring-8 ring-black/40 overflow-hidden`}
              >
                <div className={`absolute inset-0 opacity-95 ${ballData.color}`} />
                <span className="relative z-20 text-5xl sm:text-6xl font-black tracking-tighter text-white drop-shadow-lg">
                  {ballData.letter}
                  {ballData.number}
                </span>
              </div>
            </div>
            <p className="text-center text-[10px] font-black uppercase tracking-[0.2em] text-white/90 drop-shadow-md">
              Bola actual
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
