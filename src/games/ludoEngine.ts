// Pure Ludo rules. Token progress: -1 = base, 0..50 = shared track, 51..55 = home column, 56 = home.
export const TRACK: [number, number][] = [[1,6],[2,6],[3,6],[4,6],[5,6],[6,5],[6,4],[6,3],[6,2],[6,1],[6,0],[7,0],[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[9,6],[10,6],[11,6],[12,6],[13,6],[14,6],[14,7],[14,8],[13,8],[12,8],[11,8],[10,8],[9,8],[8,9],[8,10],[8,11],[8,12],[8,13],[8,14],[7,14],[6,14],[6,13],[6,12],[6,11],[6,10],[6,9],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8],[0,7],[0,6]];
export const START = [0, 13, 26, 39];
export const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
export const COLORS = ['#ef4444', '#22c55e', '#eab308', '#3b82f6'];
export const NAMES = ['Red', 'Green', 'Yellow', 'Blue'];
export const HOME = 56;
export type State = { tokens: number[][]; players: number[]; turn: number; die: number | null; sixes: number; winner: number | null; log: string };

export const newGame = (players: number[]): State => ({ tokens: [0, 1, 2, 3].map(() => [-1, -1, -1, -1]), players, turn: players[0], die: null, sixes: 0, winner: null, log: `${NAMES[players[0]]} starts` });
export const absolute = (color: number, p: number) => (START[color] + p) % 52;
export const target = (p: number, die: number) => (p === -1 ? (die === 6 ? 0 : null) : p + die <= HOME ? p + die : null);
export const movable = (s: State) => (s.die === null || s.winner !== null ? [] : s.tokens[s.turn].map((p, i) => (p < HOME && target(p, s.die!) !== null ? i : -1)).filter((i) => i >= 0));
export const nextPlayer = (s: State): State => ({ ...s, turn: s.players[(s.players.indexOf(s.turn) + 1) % s.players.length], die: null, sixes: 0 });

export function roll(s: State, die: number): State {
  const sixes = die === 6 ? s.sixes + 1 : 0;
  if (sixes === 3) return { ...nextPlayer(s), log: `${NAMES[s.turn]} rolled three sixes — turn lost` };
  return { ...s, die, sixes, log: `${NAMES[s.turn]} rolled ${die}` };
}

function victims(s: State, color: number, p: number): [number, number][] {
  if (p < 0 || p > 50) return [];
  const sq = absolute(color, p);
  if (SAFE.has(sq)) return [];
  return s.players.filter((c) => c !== color).flatMap((c) => s.tokens[c].map((q, i) => (q >= 0 && q <= 50 && absolute(c, q) === sq ? [c, i] as [number, number] : null)).filter(Boolean) as [number, number][]);
}

export function move(s: State, token: number): State {
  if (!movable(s).includes(token)) return s;
  const die = s.die!, color = s.turn, to = target(s.tokens[color][token], die)!;
  const tokens = s.tokens.map((t) => [...t]);
  tokens[color][token] = to;
  const hit = victims(s, color, to);
  hit.forEach(([c, i]) => { tokens[c][i] = -1; });
  if (tokens[color].every((p) => p === HOME)) return { ...s, tokens, die: null, winner: color, log: `${NAMES[color]} wins!` };
  const again = die === 6 || hit.length > 0 || to === HOME;
  const log = hit.length ? `${NAMES[color]} captured a token!` : to === HOME ? `${NAMES[color]} reached home!` : `${NAMES[color]} moved`;
  const next = { ...s, tokens, die: null, log };
  return again ? next : { ...nextPlayer(next), log };
}

/** Computer player: finish, capture, leave base, escape danger, then advance. */
export function choose(s: State): number {
  const die = s.die!, color = s.turn;
  const danger = (p: number) => p >= 0 && p <= 50 && !SAFE.has(absolute(color, p)) && s.players.some((c) => c !== color && s.tokens[c].some((q) => {
    if (q < 0 || q > 50) return false;
    const d = (absolute(color, p) - absolute(c, q) + 52) % 52;
    return d > 0 && d <= 6 && q + d <= 50;
  }));
  const score = (i: number) => {
    const from = s.tokens[color][i], to = target(from, die)!;
    return (to === HOME ? 1000 : 0) + (victims(s, color, to).length ? 800 : 0) + (from === -1 ? 500 : 0) + (danger(from) ? 200 : 0) - (danger(to) ? 250 : 0) + (to > 50 ? 150 : 0) + to;
  };
  return movable(s).sort((a, b) => score(b) - score(a))[0];
}
