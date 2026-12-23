// Points. Worked out from numbers the server can check (level, round, downs, seconds), so the page and the server always agree.
export const MULT = { easy: 1, fair: 3, hard: 8 };
export function roundPoints(level, round, downs, secs, goal) {
  const won = downs >= goal, k = MULT[level] * (round >= 4 ? 1.5 : 1);   // two hunters from round 4
  return { down: Math.round(100 * Math.min(downs, goal) * k), win: won ? Math.round(200 * k) : 0, fast: won ? Math.round(Math.max(0, 120 - secs) * k) : 0, get sum() { return this.down + this.win + this.fast; } };
}
export const goalOf = (level, round) => (level === 'easy' ? 2 : 3) + (round >= 4 ? 1 : 0);
export const total = (level, rounds) => rounds.reduce((a, r, i) => a + roundPoints(level, i + 1, r.hunterKills, r.secs, goalOf(level, i + 1)).sum, 0);
