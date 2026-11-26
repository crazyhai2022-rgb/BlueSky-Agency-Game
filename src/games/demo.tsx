// Tutorial player for stored demo scenarios. Completely separate from live rounds and always labelled.
import { useEffect, useState } from 'react';
import { supabase, must } from '../lib/supabase';
import { Empty, Loaded, Modal, useLoad } from '../lib/ui';
import { Card, RANK_NAMES, Wheel, rotationFor, type Look } from './common';
import type { Game } from '../lib/types';

export function tpRank(cards: number[]) {
  const v = cards.map((c) => (c % 13 === 0 ? 14 : (c % 13) + 1)).sort((a, b) => b - a);
  const flush = new Set(cards.map((c) => Math.floor(c / 13))).size === 1;
  const seq = (v[0] - v[1] === 1 && v[1] - v[2] === 1) || v.join() === '14,3,2';
  return v[0] === v[2] ? 6 : seq ? (flush ? 5 : 4) : flush ? 3 : v[0] === v[1] || v[1] === v[2] ? 2 : 1;
}

function Player({ game, data, look }: { game: Game; data: any; look: Look }) {
  const [step, setStep] = useState(0);
  const [rot, setRot] = useState(0);
  const segments: string[] = game.config.segments?.length > 1 ? game.config.segments.map(String) : Array.from({ length: 10 }, (_, i) => String(i));
  const steps: unknown[] = game.engine === 'spin' ? data.sequence ?? [] : game.engine === 'dragon_tiger' ? data.rounds ?? [] : game.engine === 'ludo' ? data.dice ?? [] : [data.cards];
  useEffect(() => { setStep(0); setRot(0); }, [data]);
  useEffect(() => {
    if (game.engine !== 'spin') return;
    const i = segments.indexOf(String(steps[step]));
    if (i >= 0) setRot((r) => rotationFor(r, i, segments.length, 2));
  }, [step, data]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!steps.length) return <Empty>This scenario has no steps for this game.</Empty>;
  const cur: any = steps[Math.min(step, steps.length - 1)];
  return (
    <div className="demo-stage">
      <div className="watermark">DEMO</div>
      {game.engine === 'spin' && <><Wheel segments={segments} rotation={rot} look={look} spinning /><b>Demo value: {String(cur)}</b></>}
      {game.engine === 'dragon_tiger' && <><div className="dt-table"><div className="dt-side dragon"><h3>DRAGON</h3><Card card={cur.dragon} /></div><div className="dt-side tiger"><h3>TIGER</h3><Card card={cur.tiger} /></div></div><b>{cur.dragon % 13 > cur.tiger % 13 ? 'Dragon is higher' : cur.dragon % 13 < cur.tiger % 13 ? 'Tiger is higher' : 'Tie'}</b></>}
      {game.engine === 'teen_patti' && Array.isArray(cur) && <><div className="hand">{cur.map((c: number, i: number) => <Card key={i} card={c} size="lg" />)}</div><b>{RANK_NAMES[tpRank(cur)]}</b></>}
      {game.engine === 'ludo' && <><div className="dice big">{'⚀⚁⚂⚃⚄⚅'[Number(cur) - 1]}</div><b>{Number(cur) === 6 ? 'A six: bring a token out, then roll again' : `Move one token ${cur} squares`}</b></>}
      {steps.length > 1 && <div className="row center-row"><button className="btn ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>← Back</button><span>Step {step + 1}/{steps.length}</span><button className="btn primary" disabled={step >= steps.length - 1} onClick={() => setStep(step + 1)}>Next →</button></div>}
    </div>
  );
}

export function DemoModal({ game, look, onClose }: { game: Game; look: Look; onClose: () => void }) {
  const q = useLoad(() => must<any[]>(supabase.from('demo_patterns').select('*').eq('game_id', game.id).order('label')), [game.id]);
  const [i, setI] = useState(0);
  return (
    <Modal title="Tutorial / Demo" onClose={onClose} wide>
      <p className="error-box">Demonstration data for learning only. These are pre-written examples, not real or future results.</p>
      <Loaded q={q}>{(list) => list.length ? <>
        <select value={i} onChange={(e) => setI(Number(e.target.value))} aria-label="Scenario">{list.map((p, n) => <option key={p.id} value={n}>{p.label}</option>)}</select>
        <Player game={game} data={list[i]?.data ?? {}} look={look} />
      </> : <Empty>No demo scenarios for this game yet.</Empty>}</Loaded>
    </Modal>
  );
}
