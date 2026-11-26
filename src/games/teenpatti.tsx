import { useState } from 'react';
import { rpc } from '../lib/supabase';
import { useApp } from '../lib/app';
import { Btn } from '../lib/ui';
import { gameSound } from '../lib/sound';
import { Card, RANK_NAMES, type Look } from './common';
import type { Game } from '../lib/types';

export default function TeenPatti({ game, look }: { game: Game; look: Look }) {
  const { refreshMe } = useApp();
  const [hand, setHand] = useState<{ hand_id: string; cards: number[]; bots: number }>();
  const [pick, setPick] = useState<number | null>(null);
  const [res, setRes] = useState<any>();
  const deal = async () => { const h = await rpc('teen_patti_deal', { p_slug: game.slug }); setHand(h); setRes(undefined); setPick(null); if (look.sound) gameSound('tap'); };
  const show = async (swap: number | null) => { const r = await rpc('teen_patti_show', { p_hand: hand!.hand_id, p_swap: swap }); setRes(r); if (look.sound) gameSound(r.outcome === 'win' ? 'win' : r.outcome === 'loss' ? 'lose' : 'tick'); void refreshMe(); };
  const opponents = res?.opponents ?? Array.from({ length: hand?.bots ?? Number(game.config.bots) ?? 2 }, () => null);
  return (
    <div className="live-game">
      <div className="felt" style={look.board ? { backgroundImage: `url("${encodeURI(look.board)}")` } : undefined}>
        <div className="seats">{opponents.map((o: any, i: number) => (
          <div key={i} className="seat"><small>Computer {i + 1}</small><div className="hand">{[0, 1, 2].map((n) => <Card key={n} card={o?.cards[n]} back={look.cardBack} size="sm" />)}</div>{o && <span className="badge">{RANK_NAMES[o.rank]}</span>}</div>
        ))}</div>
        <div className="felt-msg" aria-live="polite">{res ? <b className={res.outcome}>{res.outcome === 'win' ? '🏆 You win!' : res.outcome === 'loss' ? 'Computer wins' : 'Draw'}{res.points ? ` · +${res.points} points` : ''}</b> : hand ? 'Tap a card to swap it once, or show your hand.' : 'No chips. No pot. Just the best hand.'}</div>
        <div className="seat me"><div className="hand">{[0, 1, 2].map((n) => (
          <button key={n} className={`card-btn ${pick === n + 1 ? 'picked' : ''}`} disabled={!hand || !!res} aria-pressed={pick === n + 1} onClick={() => setPick(pick === n + 1 ? null : n + 1)}>
            <Card card={(res?.cards ?? hand?.cards)?.[n]} back={look.cardBack} size="lg" /></button>
        ))}</div><small>You {res && <span className="badge">{RANK_NAMES[res.rank]}</span>}</small></div>
      </div>
      <div className="row center-row">
        {!hand || res ? <Btn className="primary big" onClick={deal}>{res ? 'Deal again' : 'Deal cards'}</Btn> : <>
          <Btn className="primary big" onClick={() => show(null)}>Show hand</Btn>
          <Btn className="ghost big" disabled={pick === null} onClick={() => show(pick)}>Swap card & show</Btn></>}
      </div>
    </div>
  );
}
