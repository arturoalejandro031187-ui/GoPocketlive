import { LOTERIA_CARDS } from './LoteriaCardsData';

type LoteriaCard = (typeof LOTERIA_CARDS)[number];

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

/** 16 cartas del cartón (orden de la mesa 4×4) */
export function getBoardCardsFromSeed(seed: number): LoteriaCard[] {
  const shuffled = shuffleWithSeed([...LOTERIA_CARDS], seed);
  return shuffled.slice(0, 16);
}

/** Firma única del cartón (conjunto de 16 ids, sin importar orden en mesa) */
export function cartonBoardKeyFromSeed(seed: number): string {
  const ids = getBoardCardsFromSeed(seed)
    .map((c) => c.id)
    .sort((a, b) => a - b);
  return ids.join(',');
}

/** Encuentra una semilla cuyo cartón no colisione con las claves ya usadas */
export function simpleHash(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function pickUniqueCartonSeed(usedKeys: Set<string>, startHint: number): number {
  let seed = startHint >>> 0;
  for (let tries = 0; tries < 4000; tries++) {
    const key = cartonBoardKeyFromSeed(seed);
    if (!usedKeys.has(key)) return seed;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  }
  return (Date.now() ^ startHint) >>> 0;
}

/** Etiqueta corta del modo — avisos y UI. */
export function loteriaGameModeObjectiveLabel(mode: 'full' | 'lines' | 'single'): string {
  if (mode === 'lines') return 'Por líneas';
  if (mode === 'single') return 'Relámpago (1 carta)';
  return 'Cartón lleno';
}

/** Texto para listas de posición (1–10 en palabras; 11+ en ordinal). */
export function loteriaPlaceLabel(rank: number): string {
  const w = ['Primer', 'Segundo', 'Tercer', 'Cuarto', 'Quinto', 'Sexto', 'Séptimo', 'Octavo', 'Noveno', 'Décimo'];
  if (rank >= 1 && rank <= w.length) return `${w[rank - 1]} lugar`;
  return `${rank}º lugar`;
}

const WINNING_LINES_4x4 = [
  // Filas
  [0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11], [12, 13, 14, 15],
  // Columnas
  [0, 4, 8, 12], [1, 5, 9, 13], [2, 6, 10, 14], [3, 7, 11, 15],
  // Diagonales
  [0, 5, 10, 15], [3, 6, 9, 12]
];

/** 
 * Calcula cuántas cartas faltan para ganar dependiendo del modo de juego.
 * Devuelve 0 si ya ganó.
 */
export function calculateLoteriaMissingCards(
  marksSet: Set<number>,
  boardCards: LoteriaCard[],
  mode: 'full' | 'lines' | 'single' = 'full'
): number {
  if (mode === 'single') {
    return marksSet.size > 0 ? 0 : 1;
  }
  
  if (mode === 'lines') {
    let minMissing = 4;
    for (const line of WINNING_LINES_4x4) {
      let missingInLine = 0;
      for (const idx of line) {
        if (!marksSet.has(boardCards[idx]?.id)) {
          missingInLine++;
        }
      }
      if (missingInLine < minMissing) minMissing = missingInLine;
      if (minMissing === 0) return 0; // Ganó en esta línea
    }
    return minMissing;
  }

  // Default: Modo tradicional (Cartón Lleno)
  return Math.max(0, 16 - marksSet.size);
}

/** Jugador mínimo para ordenar la mesa (host / espectador). */
export type LoteriaPlayerForRanking = { id: string; name: string; status: 'pending' | 'approved' };

/** Fila de ranking compartida (misma lógica en host y espectadores). */
export type LoteriaRankedRow = {
  playerId: string;
  playerName: string;
  rank: number;
  faltan: number;
  markCount: number;
  eliminated?: boolean;
};

/**
 * Modo relámpago (1 carta): hay ganador cuando queda exactamente un jugador no eliminado
 * y ya eligió carta cuya salida aún no ha salido del mazo (faltan === 0).
 * No cuenta a quienes siguen «eligiendo» (faltan === 1) ni a eliminados.
 */
export function getLoteriaSingleSurvivalWinner(rows: LoteriaRankedRow[]): LoteriaRankedRow | null {
  const standing = rows.filter((r) => !r.eliminated);
  if (standing.length !== 1) return null;
  const s = standing[0];
  if (s.faltan !== 0) return null;
  return s;
}

/** Cartón completo / objetivo de líneas cumplido (no aplica a modo single). */
export function isLoteriaPlayerFinished(
  playerId: string,
  cartonSeeds: Record<string, number>,
  playerMarks: Record<string, number[]>,
  gameMode: 'full' | 'lines' | 'single'
): boolean {
  if (gameMode === 'single') return false;
  const seed = cartonSeeds[playerId];
  if (seed == null) return false;
  const board = getBoardCardsFromSeed(seed);
  const markSet = new Set(playerMarks[playerId] || []);
  return calculateLoteriaMissingCards(markSet, board, gameMode) === 0;
}

/**
 * Orden en la mesa: menos "faltan" primero; desempate por más marcas y nombre.
 */
export function buildLoteriaRankedRows(
  players: LoteriaPlayerForRanking[],
  cartonSeeds: Record<string, number>,
  playerMarks: Record<string, number[]>,
  gameMode: 'full' | 'lines' | 'single',
  drawnCards: number[] = [],
  /** Orden de llegada al objetivo en full/líneas: primero en el array = 1º lugar */
  finishOrder?: string[] | null
): LoteriaRankedRow[] {
  const approved = players.filter((p) => p.status === 'approved');
  const rows = approved
    .map((p) => {
      const seed = cartonSeeds[p.id];
      const rawMarks = playerMarks[p.id] || [];

      if (gameMode === 'single') {
        /** Carta de supervivencia = primera del array (misma convención que `LoteriaTablaViewer` / stage).
         *  No usar `Set`: órdenes distintos podían desalinear con la UI si quedaban ids viejos de otro modo. */
        const chosen = rawMarks[0];
        const hasChoice =
          typeof chosen === 'number' && Number.isFinite(chosen) && chosen > 0;
        let faltan = 0;
        let eliminated = false;
        if (!hasChoice) {
          faltan = 1;
        } else if (drawnCards.includes(chosen)) {
          eliminated = true;
          faltan = -1;
        } else {
          faltan = 0;
        }
        return {
          playerId: p.id,
          playerName: p.name,
          markCount: hasChoice ? 1 : 0,
          faltan,
          eliminated,
        };
      }

      if (seed == null) return null;
      const marks = new Set(rawMarks);
      const boardCards = getBoardCardsFromSeed(seed);
      const markCount = marks.size;

      const faltan = calculateLoteriaMissingCards(marks, boardCards, gameMode);
      return { playerId: p.id, playerName: p.name, markCount, faltan, eliminated: false };
    })
    .filter((x): x is NonNullable<typeof x> => x != null)
    .sort((a, b) => {
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      if (a.faltan !== b.faltan) return a.faltan - b.faltan;
      if (b.markCount !== a.markCount) return b.markCount - a.markCount;
      return a.playerName.localeCompare(b.playerName, 'es', { sensitivity: 'base' });
    });
    
  if (gameMode === 'single') {
    let rank = 1;
    return rows.map((row, i) => {
      if (i > 0 && (row.eliminated !== rows[i - 1].eliminated || row.faltan !== rows[i - 1].faltan || row.markCount !== rows[i - 1].markCount)) {
        rank = i + 1;
      }
      return { ...row, rank };
    });
  }

  // full / lines: ganadores con puesto según orden de llegada (finishOrder); sin empates en 1º lugar.
  const winnerIds = new Set(rows.filter((r) => r.faltan === 0).map((r) => r.playerId));
  const fo = finishOrder ?? [];
  const orderedWinners = fo.filter((id) => winnerIds.has(id));

  for (const r of rows) {
    if (r.faltan !== 0) continue;
    const idx = orderedWinners.indexOf(r.playerId);
    if (idx >= 0) r.rank = idx + 1;
  }

  const unordered = [...winnerIds]
    .filter((id) => orderedWinners.indexOf(id) < 0)
    .sort((a, b) => a.localeCompare(b));
  unordered.forEach((id, i) => {
    const r = rows.find((x) => x.playerId === id);
    if (r) r.rank = orderedWinners.length + 1 + i;
  });

  const maxWinnerRank = Math.max(0, ...rows.filter((r) => r.faltan === 0).map((r) => r.rank || 0));
  let nextRank = maxWinnerRank + 1;
  const nonWinners = rows
    .filter((r) => r.faltan > 0)
    .sort((a, b) => a.faltan - b.faltan || b.markCount - a.markCount || a.playerName.localeCompare(b.playerName, 'es', { sensitivity: 'base' }));
  for (const r of nonWinners) {
    r.rank = nextRank++;
  }

  return rows;
}
