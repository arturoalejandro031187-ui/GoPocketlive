'use client';

import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { getBingoBoardFromSeed } from './bingoBoardSeed';

interface BingoFullStageProps {
  currentCard: number | null;
  historyProp: number[];
  maxPlayers: number;
  approvedPlayers: { id: string; name: string; status: 'pending'|'approved' }[];
  registrationOpen: boolean;
  gameStarted: boolean;
  currentUserId: string;
  currentUserName: string;
  onRequestJoin: () => void;
  onRerollCarton: () => void;
  onMarkCard: (index: number) => void;
  cartonSeed: number | null; // For the current user, though now everyone sees everything
  playerMarks: Record<string, number[]>; // changed to Record to get everyone's marks! Wait, BingoFullStageProps only accepted number[] for the current user. I will need to update the prop types and what is passed from page.tsx!
  hostName: string;
  gameMode: 'full' | 'lines' | 'single';
}

// Since I need everyone's seeds and marks, I need to look at what page.tsx passes.
// Let me first view page.tsx to see what props I can actually pass or need to change.
