export interface GameState {
    roundId: number;
    deck: string[];
    hands: Record<string, string[]>;
    revealed: Record<string, boolean>;
}
