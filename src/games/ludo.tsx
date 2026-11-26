import { useEffect, useRef, useState } from 'react';
import { rpc } from '../lib/supabase';
import { useApp } from '../lib/app';
import { gameSound } from '../lib/sound';
import { type Look } from './common';
import { COLORS, HOME, NAMES, SAFE, START, TRACK, choose, movable, move, newGame, nextPlayer, roll, type State } from './ludoEngine';
import type { Game } from '../lib/types';

const FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const BASE: [number, number][] = [[0, 0], [9, 0], [9, 9], [0, 9]];
const COLUMN = (c: number, i: number): [number, number] => ([[1 + i, 7], [7, 1 + i], [13 - i, 7], [7, 13 - i]] as [number, number][])[c];
const die = () => { const a = new Uint8Array(1); do crypto.getRandomValues(a); while (a[0] >= 252); return (a[0] % 6) + 1; };

function position(color: number, token: number, p: number): [number, number] {
  if (p === -1) { const [x, y] = BASE[color]; return [x + 2 + (token % 2) * 2, y + 2 + Math.floor(token / 2) * 2]; }
  if (p === HOME) { const o = [[6.5, 7.5], [7.5, 6.5], [8.5, 7.5], [7.5, 8.5]][color]; return [o[0] + (token % 2) * 0.3 - 0.15, o[1] + Math.floor(token / 2) * 0.3 - 0.15]; }
  const [x, y] = p <= 50 ? TRACK[(START[color] + p) % 52] : COLUMN(color, p - 51);
  return [x + 0.5, y + 0.5];
}

export default function Ludo({ game, look }: { game: Game; look: Look }) {
  const { refreshMe } = useApp();
  const [mode, setMode] = useState<{ players: number[]; bots: number[] }>();
  const [s, setS] = useState<State>();
  const reported = useRef(false);
  const start = (players: number[], bots: number[]) => { reported.current = false; setMode({ players, bots }); setS(newGame(players)); };
  const bot = !!s && !!mode && mode.bots.includes(s.turn);
  const doRoll = () => { if (look.sound) gameSound('tap'); setS((x) => x && roll(x, die())); };

  useEffect(() => {
    if (!s || !mode || s.winner !== null) return;
    const can = movable(s);
    let id: ReturnType<typeof setTimeout> | undefined;
    if (s.die !== null && !can.length) id = setTimeout(() => setS(nextPlayer(s)), 900);
    else if (bot) id = setTimeout(() => (s.die === null ? doRoll() : setS(move(s, choose(s)))), 700);
    else if (s.die !== null && new Set(can.map((i) => s.tokens[s.turn][i])).size === 1) id = setTimeout(() => setS(move(s, can[0])), 450);
    return () => clearTimeout(id);
  }, [s, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!s || !mode || s.winner === null || reported.current) return;
    reported.current = true;
    const vsBot = mode.bots.length > 0, won = !mode.bots.includes(s.winner);
    if (look.sound) gameSound(won ? 'win' : 'lose');
    void rpc('record_casual_result', { p_slug: game.slug, p_outcome: vsBot ? (won ? 'win' : 'loss') : 'played', p_details: { players: mode.players.length, vs_computer: vsBot } }).then(refreshMe).catch(() => undefined);
  }, [s?.winner]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!s || !mode) return (
    <div className="card stack center"><h3>Choose a game</h3>
      <button className="btn primary big" onClick={() => start([0, 2], [2])}>You vs 1 computer</button>
      <button className="btn primary big" onClick={() => start([0, 1, 2, 3], [1, 2, 3])}>You vs 3 computers</button>
      <button className="btn ghost big" onClick={() => start([0, 2], [])}>2 players on this phone</button>
      <button className="btn ghost big" onClick={() => start([0, 1, 2, 3], [])}>4 players on this phone</button>
    </div>
  );
  const can = !bot ? movable(s) : [];
  const stack = new Map<string, number>();
  return (
    <div className="live-game">
      <div className="turn-bar" style={{ borderColor: COLORS[s.turn] }} aria-live="polite"><span><i style={{ background: COLORS[s.turn] }} />{s.winner !== null ? `${NAMES[s.winner]} wins! 🏆` : `${NAMES[s.turn]}'s turn${bot ? ' (computer)' : ''}`}</span><small className="muted">{s.log}</small></div>
      <svg viewBox="0 0 15 15" className="ludo-board" role="group" aria-label="Ludo board">
        <rect width="15" height="15" fill="#f8fafc" />
        {look.board && <image href={look.board} width="15" height="15" preserveAspectRatio="xMidYMid slice" />}
        {BASE.map(([x, y], c) => <g key={c} opacity={mode.players.includes(c) ? 1 : 0.3}><rect x={x} y={y} width="6" height="6" fill={COLORS[c]} /><rect x={x + 0.8} y={y + 0.8} width="4.4" height="4.4" rx=".5" fill="#fff" />
          {[0, 1, 2, 3].map((i) => <circle key={i} cx={x + 2 + (i % 2) * 2} cy={y + 2 + Math.floor(i / 2) * 2} r=".6" fill={COLORS[c]} opacity=".25" />)}</g>)}
        {TRACK.map(([x, y], i) => <g key={i}><rect x={x} y={y} width="1" height="1" fill={START.includes(i) ? COLORS[START.indexOf(i)] : 'transparent'} stroke="#94a3b8" strokeWidth=".04" />{SAFE.has(i) && <text x={x + 0.5} y={y + 0.55} fontSize=".75" textAnchor="middle" dominantBaseline="middle" fill={START.includes(i) ? '#fff' : '#64748b'}>★</text>}</g>)}
        {[0, 1, 2, 3].map((c) => [0, 1, 2, 3, 4].map((i) => { const [x, y] = COLUMN(c, i); return <rect key={`${c}-${i}`} x={x} y={y} width="1" height="1" fill={COLORS[c]} stroke="#fff" strokeWidth=".05" />; }))}
        {['6,6 7.5,7.5 6,9', '6,6 9,6 7.5,7.5', '9,6 9,9 7.5,7.5', '6,9 7.5,7.5 9,9'].map((pts, c) => <polygon key={c} points={pts} fill={COLORS[c]} stroke="#fff" strokeWidth=".06" />)}
        {s.players.flatMap((c) => s.tokens[c].map((p, i) => {
          let [x, y] = position(c, i, p);
          const key = `${x},${y}`, n = stack.get(key) ?? 0; stack.set(key, n + 1); x += n * 0.18; y -= n * 0.18;
          const active = c === s.turn && can.includes(i);
          return <g key={`${c}${i}`} style={{ transform: `translate(${x}px,${y}px)`, transition: look.animation ? 'transform .3s' : 'none', cursor: active ? 'pointer' : 'default', pointerEvents: active ? 'auto' : 'none' }}
            onClick={() => { if (active) { if (look.sound) gameSound('tick'); setS(move(s, i)); } }} onKeyDown={(e) => e.key === 'Enter' && active && setS(move(s, i))} tabIndex={active ? 0 : -1} role={active ? 'button' : undefined} aria-label={`${NAMES[c]} token ${i + 1}`}>
            {active && <circle r=".7" fill="none" stroke="#0f172a" strokeWidth=".12" strokeDasharray=".25 .15" className="pulse" />}
            <circle r=".4" fill={COLORS[c]} stroke="#0f172a" strokeWidth=".08" /><circle r=".15" fill="#fff" /></g>;
        })).sort((a, b) => Number(a.props.tabIndex) - Number(b.props.tabIndex))}
      </svg>
      <div className="row center-row">
        <button className="dice" style={{ color: COLORS[s.turn] }} disabled={bot || s.die !== null || s.winner !== null} onClick={doRoll} aria-label="Roll dice">{s.die ? FACES[s.die - 1] : '🎲'}</button>
        <div className="stack small"><b>{s.winner !== null ? 'Game over' : bot ? 'Computer is playing…' : s.die === null ? 'Tap the dice' : can.length ? 'Tap a glowing token' : 'No move'}</b><button className="btn ghost small" onClick={() => { setS(undefined); setMode(undefined); }}>New game</button></div>
      </div>
    </div>
  );
}
