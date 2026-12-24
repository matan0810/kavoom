// Cumulative scoring across rounds.

export class Match {
  readonly n: number;
  readonly target: number;
  readonly lead: number;
  readonly scores: number[];
  roundNo = 0;

  // target: points to win (see matchTarget in config.ts). lead: how far ahead the
  // winner must be once at the target; 2 means "win by 2", 1 means simply ahead.
  constructor(playerCount: number, target: number, lead = 2) {
    this.n = playerCount;
    this.target = target;
    this.lead = lead;
    this.scores = new Array<number>(playerCount).fill(0);
  }

  applyRound(points: readonly number[]): void {
    this.roundNo++;
    for (let i = 0; i < this.n; i++) this.scores[i] = this.score(i) + (points[i] ?? 0);
  }

  // Index of the match winner, or -1. Needs the target and the lead. Players level
  // at the top play on, whatever the lead setting.
  winner(): number {
    const [first, next] = this.ranking();
    if (first === undefined) return -1;
    const top = this.score(first);
    const second = next === undefined ? -Infinity : this.score(next);
    return top >= this.target && top - second >= this.lead ? first : -1;
  }

  score(i: number): number {
    return this.scores[i] ?? 0;
  }

  ranking(extra?: readonly number[]): number[] {
    const total = (i: number) => this.score(i) + (extra?.[i] ?? 0);
    return [...this.scores.keys()].sort((a, b) => total(b) - total(a) || a - b);
  }
}
