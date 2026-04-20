import { BINGO_BALLS, BINGO_FREE_SPACE, BingoBall } from './BingoBallsData';

/** PRNG determinista (misma semilla → misma secuencia en host y espectadores) */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWithSeed<T>(array: T[], seed: number): T[] {
  const rng = mulberry32(seed);
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** 25 casillas del cartón de Bingo (5x5). El centro (índice 12) es FREE SPACE. */
export function getBingoBoardFromSeed(seed: number): BingoBall[] {
  // Bingo columns: B (1-15), I (16-30), N (31-45), G (46-60), O (61-75)
  const b = BINGO_BALLS.slice(0, 15);
  const i = BINGO_BALLS.slice(15, 30);
  const n = BINGO_BALLS.slice(30, 45);
  const g = BINGO_BALLS.slice(45, 60);
  const o = BINGO_BALLS.slice(60, 75);

  const bsh = shuffleWithSeed(b, seed);
  const ish = shuffleWithSeed(i, seed + 100);
  // Nsh is specifically filtered without the middle to construct it cleanly
  const nsh = shuffleWithSeed(n, seed + 200);
  const gsh = shuffleWithSeed(g, seed + 300);
  const osh = shuffleWithSeed(o, seed + 400);

  const board: BingoBall[] = [];
  let nIndex = 0;
  for (let row = 0; row < 5; row++) {
    board.push(bsh[row]);
    board.push(ish[row]);
    if (row === 2) {
      board.push(BINGO_FREE_SPACE);
    } else {
      board.push(nsh[nIndex++]);
    }
    board.push(gsh[row]);
    board.push(osh[row]);
  }
  return board;
}

/** Calcular firma de la tarjeta para evitar duplicados en la sala */
export function bingoBoardKeyFromSeed(seed: number): string {
  const ids = getBingoBoardFromSeed(seed)
    .filter(c => c.id !== 0) // Excluir free space
    .map((c) => c.id)
    .sort((a, b) => a - b);
  return ids.join(',');
}

export function pickUniqueBingoSeed(usedKeys: Set<string>, startHint: number): number {
  let seed = startHint >>> 0;
  for (let tries = 0; tries < 4000; tries++) {
    const key = bingoBoardKeyFromSeed(seed);
    if (!usedKeys.has(key)) return seed;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  }
  return (Date.now() ^ startHint) >>> 0;
}

/** Calcular faltantes de la tarjeta o líneas */
export function calculateBingoMissingCards(
  marks: Set<number>,
  boardCards: BingoBall[],
  mode: 'full' | 'lines' | 'single' = 'full'
): number {
  const isMarked = (c: BingoBall) => c.id === 0 || marks.has(c.id);

  if (mode === 'single') return 1;

  if (mode === 'lines') {
     let minMissing = 5;
     // Filas
     for (let r = 0; r < 5; r++) {
         let rowMissing = 0;
         for (let c = 0; c < 5; c++) {
            if (!isMarked(boardCards[r * 5 + c])) rowMissing++;
         }
         minMissing = Math.min(minMissing, rowMissing);
     }
     // Columnas
     for (let c = 0; c < 5; c++) {
         let colMissing = 0;
         for (let r = 0; r < 5; r++) {
            if (!isMarked(boardCards[r * 5 + c])) colMissing++;
         }
         minMissing = Math.min(minMissing, colMissing);
     }
     // Diagonales
     let d1Missing = 0;
     let d2Missing = 0;
     for (let i = 0; i < 5; i++) {
        if (!isMarked(boardCards[i * 5 + i])) d1Missing++;
        if (!isMarked(boardCards[i * 5 + (4 - i)])) d2Missing++;
     }
     minMissing = Math.min(minMissing, d1Missing, d2Missing);
     return minMissing;
  }

  // mode === 'full'
  let missing = 0;
  for (let i = 0; i < 25; i++) {
     if (!isMarked(boardCards[i])) missing++;
  }
  return missing;
}

/** Cartón completo / objetivo de líneas cumplido (no aplica a modo single). */
export function isBingoPlayerFinished(
  playerId: string,
  cartonSeeds: Record<string, number>,
  playerMarks: Record<string, number[]>,
  gameMode: 'full' | 'lines' | 'single'
): boolean {
  if (gameMode === 'single') return false;
  const seed = cartonSeeds[playerId];
  if (seed == null) return false;
  const board = getBingoBoardFromSeed(seed);
  const markSet = new Set(playerMarks[playerId] || []);
  return calculateBingoMissingCards(markSet, board, gameMode) === 0;
}

export interface BingoRankedRow {
  playerId: string;
  playerName: string;
  rank: number;
  faltan: number;
  markCount: number;
  eliminated?: boolean;
}

export function buildBingoRankedRows(
  players: { id: string; name: string }[],
  cartonSeeds: Record<string, number>,
  playerMarks: Record<string, number[]>,
  gameMode: 'full' | 'lines' | 'single' = 'full',
  drawnCards: number[] = [],
  /** Orden de llegada al bingo (full/líneas): primero en el array = 1º lugar */
  finishOrder?: string[] | null
): BingoRankedRow[] {
  const drawnSet = new Set(drawnCards);

  const rowList = players.map(p => {
    const seed = cartonSeeds[p.id];
    let bCards: BingoBall[] = [];
    if (seed != null && gameMode !== 'single') {
        bCards = getBingoBoardFromSeed(seed);
    }

    if (gameMode === 'single') {
       /** Solo cuenta la bola elegida (índice 0), igual que `BingoTablaViewer` / `MiniBingoCard`.
        *  No usar `.some()` sobre todas las marcas: restos de cartón lleno eliminaban por cualquier bola sacada. */
       const raw = playerMarks[p.id] || [];
       const chosen = raw.length ? raw[0] : null;
       const isEliminated =
          chosen != null && Number.isFinite(chosen) && chosen > 0 && drawnSet.has(chosen);
       return {
          playerId: p.id,
          playerName: p.name || 'Anónimo',
          faltan: isEliminated ? -1 : 1, // Negativo para asegurar que los eliminados bajen
          markCount: chosen != null && Number.isFinite(chosen) ? 1 : 0,
          eliminated: isEliminated,
          rank: 0
       };
    }

    const marks = new Set(playerMarks[p.id] || []);
    const faltan = seed != null ? calculateBingoMissingCards(marks, bCards, gameMode) : 99;
    
    return {
       playerId: p.id,
       playerName: p.name || 'Anónimo',
       faltan,
       markCount: marks.size + 1, // le sumamos 1 "virtual" por el FREE space
       eliminated: false,
       rank: 0
    };
  });

  rowList.sort((a, b) => {
    if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
    if (a.faltan !== b.faltan) return a.faltan - b.faltan;
    return b.markCount - a.markCount;
  });

  if (gameMode === 'single') {
    let currentRank = 1;
    let prevMissing: number | null = null;
    let prevMarkCount: number | null = null;
    let runningCount = 1;
    for (let i = 0; i < rowList.length; i++) {
      const r = rowList[i];
      if (i === 0) {
        r.rank = 1;
      } else {
        if (r.faltan === prevMissing && r.markCount === prevMarkCount) {
          r.rank = currentRank;
        } else {
          currentRank = runningCount;
          r.rank = currentRank;
        }
      }
      prevMissing = r.faltan;
      prevMarkCount = r.markCount;
      runningCount++;
    }
    return rowList;
  }

  // full / lines: ganadores con puesto según orden de llegada (finishOrder); sin empates en 1º lugar
  const winnerIds = new Set(rowList.filter((r) => r.faltan === 0).map((r) => r.playerId));
  const fo = finishOrder ?? [];
  const orderedWinners = fo.filter((id) => winnerIds.has(id));
  for (const r of rowList) {
    if (r.faltan !== 0) continue;
    const idx = orderedWinners.indexOf(r.playerId);
    if (idx >= 0) r.rank = idx + 1;
  }
  const unordered = [...winnerIds].filter((id) => orderedWinners.indexOf(id) < 0).sort((a, b) => a.localeCompare(b));
  unordered.forEach((id, i) => {
    const r = rowList.find((x) => x.playerId === id);
    if (r) r.rank = orderedWinners.length + 1 + i;
  });
  const maxWinnerRank = Math.max(0, ...rowList.filter((r) => r.faltan === 0).map((r) => r.rank));
  let nextRank = maxWinnerRank + 1;
  const losers = rowList
    .filter((r) => r.faltan > 0)
    .sort((a, b) => a.faltan - b.faltan || b.markCount - a.markCount);
  for (const r of losers) {
    r.rank = nextRank++;
  }

  return rowList;
}

export function bingoPlaceLabel(rank: number) {
  if (rank === 1) return '1º';
  if (rank === 2) return '2º';
  if (rank === 3) return '3º';
  return `${rank}º`;
}
