export interface BingoBall {
  id: number;
  letter: 'B' | 'I' | 'N' | 'G' | 'O';
  number: number;
  color: string;
}

export const BINGO_BALLS: BingoBall[] = Array.from({ length: 75 }, (_, i) => {
  const number = i + 1;
  let letter: 'B' | 'I' | 'N' | 'G' | 'O' = 'B';
  let color = 'bg-red-500';

  if (number <= 15) {
    letter = 'B';
    color = 'bg-blue-500 text-white';
  } else if (number <= 30) {
    letter = 'I';
    color = 'bg-red-500 text-white';
  } else if (number <= 45) {
    letter = 'N';
    color = 'bg-white text-slate-900 border border-slate-300 shadow-sm';
  } else if (number <= 60) {
    letter = 'G';
    color = 'bg-green-500 text-white';
  } else {
    letter = 'O';
    color = 'bg-yellow-400 text-slate-900';
  }

  return { id: number, letter, number, color };
});

export const BINGO_FREE_SPACE: BingoBall = {
  id: 0,
  letter: 'N',
  number: 0,
  color: 'bg-gradient-to-br from-yellow-400 to-amber-600 text-black font-black uppercase'
};
