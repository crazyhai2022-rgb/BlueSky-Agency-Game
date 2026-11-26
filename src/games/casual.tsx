import { gameSound } from '../lib/sound';
import { useEffect, useRef, useState } from 'react';
import { rpc } from '../lib/supabase';
import { useApp } from '../lib/app';

import { type Look } from './common';
import type { Game } from '../lib/types';

function useRecord(game: Game, look: Look) {
  const { refreshMe } = useApp();
  return (outcome: 'win' | 'loss' | 'draw', details: Record<string, unknown> = {}) => {
    if (look.sound) gameSound(outcome === 'win' ? 'win' : outcome === 'loss' ? 'lose' : 'tick');
    void rpc('record_casual_result', { p_slug: game.slug, p_outcome: outcome, p_details: details }).then(refreshMe).catch(() => undefined);
  };
}
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const winner = (b: string[]) => LINES.find(([a, c, d]) => b[a] && b[a] === b[c] && b[a] === b[d]);
function botMove(b: string[], level: string) {
  const free = b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  const finishing = (m: string) => free.find((i) => { const c = [...b]; c[i] = m; return winner(c); });
  if (level !== 'easy') { const w = finishing('O') ?? finishing('X'); if (w !== undefined) return w; }
  if (level === 'hard') { if (!b[4]) return 4; const corner = [0, 2, 6, 8].find((i) => !b[i]); if (corner !== undefined) return corner; }
  return free[Math.floor(Math.random() * free.length)];
}
export function TicTacToe({ game, look }: { game: Game; look: Look }) {
  const record = useRecord(game, look);
  const [b, setB] = useState<string[]>(Array(9).fill(''));
  const [turn, setTurn] = useState('X');
  const line = winner(b), full = b.every(Boolean), over = !!line || full;
  useEffect(() => { if (turn !== 'O' || over) return; const id = setTimeout(() => { const c = [...b]; c[botMove(b, String(game.config.difficulty ?? 'medium'))] = 'O'; setB(c); setTurn('X'); }, 400); return () => clearTimeout(id); }, [turn, b, over, game]);
  useEffect(() => { if (over) record(line ? (b[line[0]] === 'X' ? 'win' : 'loss') : 'draw'); }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="live-game center">
      <div className="result-line" aria-live="polite"><b>{line ? (b[line[0]] === 'X' ? 'You win! 🎉' : 'Computer wins') : full ? 'Draw' : turn === 'X' ? 'Your turn (X)' : 'Computer is thinking…'}</b></div>
      <div className="ttt">{b.map((v, i) => <button key={i} className={`${v} ${line?.includes(i) ? 'win' : ''}`} disabled={!!v || over || turn !== 'X'} aria-label={`Square ${i + 1} ${v}`} onClick={() => { const c = [...b]; c[i] = 'X'; setB(c); setTurn('O'); if (look.sound) gameSound('tap'); }}>{v}</button>)}</div>
      <button className="btn primary" onClick={() => { setB(Array(9).fill('')); setTurn('X'); }}>New game</button>
    </div>
  );
}
const SYMBOLS = ['🚀', '🌟', '🍀', '🎯', '🎈', '🦊', '🐬', '🍉', '⚡', '🌈', '🎸', '🏀'];
function shuffled(pairs: number) {
  const a = [...SYMBOLS.slice(0, pairs), ...SYMBOLS.slice(0, pairs)];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export function Memory({ game, look }: { game: Game; look: Look }) {
  const pairs = Math.max(4, Math.min(12, Number(game.config.pairs) || 8));
  const record = useRecord(game, look);
  const [deck, setDeck] = useState(() => shuffled(pairs));
  const [open, setOpen] = useState<number[]>([]);
  const [found, setFound] = useState<Set<number>>(new Set());
  const [moves, setMoves] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const flip = (i: number) => {
    if (open.length === 2 || open.includes(i) || found.has(i)) return;
    if (look.sound) gameSound('tap');
    const next = [...open, i]; setOpen(next);
    if (next.length < 2) return;
    setMoves(moves + 1);
    if (deck[next[0]] === deck[next[1]]) { const f = new Set([...found, ...next]); setFound(f); setOpen([]); if (f.size === deck.length) record('win', { moves: moves + 1, pairs }); else if (look.sound) gameSound('tick'); }
    else timer.current = setTimeout(() => setOpen([]), 800);
  };
  return (
    <div className="live-game center">
      <div className="result-line" aria-live="polite"><b>{found.size === deck.length ? `Finished in ${moves} moves 🎉` : `Moves: ${moves} · Pairs: ${found.size / 2}/${pairs}`}</b></div>
      <div className="memory">{deck.map((s, i) => { const up = open.includes(i) || found.has(i); return <button key={i} className={up ? (found.has(i) ? 'up found' : 'up') : ''} style={!up && look.cardBack ? { backgroundImage: `url("${encodeURI(look.cardBack)}")` } : undefined} onClick={() => flip(i)} aria-label={up ? s : `Hidden card ${i + 1}`}>{up ? s : ''}</button>; })}</div>
      <button className="btn primary" onClick={() => { clearTimeout(timer.current); setDeck(shuffled(pairs)); setOpen([]); setFound(new Set()); setMoves(0); }}>New game</button>
    </div>
  );
}
