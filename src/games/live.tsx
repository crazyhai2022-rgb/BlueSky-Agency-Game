import { useCallback, useEffect, useRef, useState } from 'react';
import { rpc } from '../lib/supabase';
import { useApp } from '../lib/app';
import { Btn, ErrorState, Modal, Spinner } from '../lib/ui';
import { gameSound } from '../lib/sound';
import { Card, Wheel, rotationFor, type Look } from './common';
import type { Game } from '../lib/types';

type Round = { id: number; round_no: number; starts_at: string; ends_at: string; config: any; seed_hash: string; server_seed: string; result: any };
type State = { server_now: string; current: Round; my_pick: string | null; history: Round[]; offset: number };

/** Polls the shared round. Polling works on any hosting (no WebSocket server needed). */
function useLive(slug: string) {
  const [state, setState] = useState<State>();
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const busy = useRef(false);
  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const sent = Date.now();
      const r = await rpc<State>('live_state', { p_slug: slug });
      setState({ ...r, offset: Date.parse(r.server_now) - (sent + Date.now()) / 2 }); setError('');
    } catch (e) { setError((e as Error).message); } finally { busy.current = false; }
  }, [slug]);
  useEffect(() => {
    void load();
    const poll = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 6000);
    const clock = setInterval(() => setNow(Date.now()), 250);
    const vis = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(poll); clearInterval(clock); document.removeEventListener('visibilitychange', vis); };
  }, [load]);
  const left = state ? Math.max(0, (Date.parse(state.current.ends_at) - (now + state.offset)) / 1000) : 0;
  const ended = !!state && left === 0;
  useEffect(() => { if (!ended) return; void load(); const id = setInterval(() => void load(), 1500); return () => clearInterval(id); }, [ended, load]);
  return { state, error, load, left };
}

const toHex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
async function verify(engine: string, r: Round) {
  const enc = new TextEncoder();
  const hashOk = toHex(await crypto.subtle.digest('SHA-256', enc.encode(r.server_seed))) === r.seed_hash;
  const key = await crypto.subtle.importKey('raw', enc.encode(r.server_seed), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`round:${r.round_no}`)));
  const num = (o: number) => Array.from(h.slice(o, o + 6)).reduce((a, x) => a * 256 + x, 0);
  const resultOk = engine === 'spin' ? num(0) % r.config.segments.length === r.result.index : num(0) % 52 === r.result.dragon && num(6) % 52 === r.result.tiger;
  return { hashOk, resultOk };
}

function Verify({ engine, round, onClose }: { engine: string; round: Round; onClose: () => void }) {
  const [v, setV] = useState<{ hashOk: boolean; resultOk: boolean }>();
  useEffect(() => { void verify(engine, round).then(setV, () => setV({ hashOk: false, resultOk: false })); }, [engine, round]);
  return (
    <Modal title={`Verify round #${round.round_no}`} onClose={onClose}>
      {!v ? <Spinner label="Checking in your browser…" /> : <div className="stack small">
        <p className={v.hashOk ? 'ok-box' : 'error-box'}>{v.hashOk ? '✓' : '✕'} The revealed seed matches the hash shown before the result.</p>
        <p className={v.resultOk ? 'ok-box' : 'error-box'}>{v.resultOk ? '✓' : '✕'} The result matches HMAC-SHA256(seed, "round:{round.round_no}").</p>
        <small className="mono">Seed hash: {round.seed_hash}</small><small className="mono">Server seed: {round.server_seed}</small>
      </div>}
    </Modal>
  );
}

export default function LiveGame({ game, look }: { game: Game; look: Look }) {
  const { t, toast, refreshMe } = useApp();
  const { state, error, load, left } = useLive(game.slug);
  const spin = game.engine === 'spin';
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [shown, setShown] = useState<Round>();
  const [check, setCheck] = useState<Round>();
  const seen = useRef<number | null>(null);
  const myPicks = useRef(new Map<number, string>());
  const [notice, setNotice] = useState('');
  const last = state?.history[0];

  useEffect(() => { if (state?.my_pick) myPicks.current.set(state.current.id, state.my_pick); }, [state]);
  useEffect(() => {
    if (!state) return;
    if (!last) { seen.current = 0; return; } // joined before the first result: the next one should animate
    if (seen.current === last.id) return;
    const first = seen.current === null;
    seen.current = last.id;
    const reveal = () => {
      setShown(last); setSpinning(false);
      const pick = myPicks.current.get(last.id);
      if (!first) {
        const win = pick !== undefined && pick === (spin ? last.result.value : last.result.winner);
        if (pick !== undefined) { setNotice(win ? '🎉 Your guess was correct!' : 'Not this time. Try the next round.'); if (look.sound) gameSound(win ? 'win' : 'lose'); void refreshMe(); }
        else if (look.sound) gameSound('tick');
      }
    };
    if (spin) {
      setRotation((r) => rotationFor(r, last.result.index, last.config.segments.length, first ? 0 : 5));
      if (first) return reveal();
      setSpinning(true); setNotice(''); if (look.sound) gameSound('spin');
      const id = setTimeout(reveal, look.animation ? 3700 : 100);
      return () => clearTimeout(id);
    }
    setNotice(''); reveal();
  }, [!state, last?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!state) return error ? <ErrorState message={error} retry={() => void load()} /> : <Spinner label="Joining the round…" />;
  const cur = state.current, lockAt = cur.config.lock_seconds as number, locked = left <= lockAt;
  const total = (Date.parse(cur.ends_at) - Date.parse(cur.starts_at)) / 1000;
  const options: [string, string][] = spin ? (cur.config.segments as string[]).map((s) => [s, s]) : [['dragon', '🐉 Dragon'], ['tie', 'Tie'], ['tiger', '🐯 Tiger']];
  const segments: string[] = (shown && spin ? shown.config.segments : cur.config.segments) ?? [];

  return (
    <div className="live-game">
      {error && <div className="error-box">{error} — retrying…</div>}
      <div className="round-bar">
        <div><small>{t('Round')}</small><b>#{cur.round_no}</b></div>
        <div className="timer" style={{ ['--p' as string]: `${(left / total) * 100}%` }}><b>{Math.ceil(left)}</b><small>{t('Time left')}</small></div>
        <div><small>Status</small><b>{left === 0 ? t('Result coming…') : locked ? t('Picks closed') : 'Open'}</b></div>
      </div>
      <div className="stage">
        {spin ? <Wheel segments={segments} rotation={rotation} look={look} spinning={spinning} /> : (
          <div className="dt-table">
            {(['dragon', 'tiger'] as const).map((side) => (
              <div key={side} className={`dt-side ${side} ${shown?.result.winner === side ? 'winner' : ''}`}><h3>{side.toUpperCase()}</h3><Card card={shown?.result[side]} back={look.cardBack} size="lg" /></div>
            ))}
          </div>
        )}
        <div className="result-line" aria-live="polite">
          {spinning ? 'Spinning…' : shown ? <>Round #{shown.round_no} result: <b>{spin ? shown.result.value : String(shown.result.winner).toUpperCase()}</b></> : 'Waiting for the first result…'}
          {notice && !spinning && <div className="notice">{notice}</div>}
        </div>
      </div>
      <div className="card">
        <div className="row between"><b>{t('Free guess')}</b><small className="muted">{state.my_pick ? `Your guess: ${state.my_pick}` : 'Optional · nothing is staked'}</small></div>
        <div className={`picks ${spin ? 'numbers' : 'sides'}`}>
          {options.map(([v, l]) => <Btn key={v} className={state.my_pick === v ? 'primary' : 'ghost'} disabled={locked} onClick={async () => { if (look.sound) gameSound('tap'); await rpc('make_pick', { p_round: cur.id, p_pick: v }); await load(); }}>{l}</Btn>)}
        </div>
        {locked && <small className="muted">{t('Picks closed')} — next round starts soon.</small>}
      </div>
      <div className="card"><b>{t('Previous results')}</b>
        {state.history.length ? <div className="results">{state.history.filter((r) => !(spinning && r.id === last?.id)).map((r) => (
          <button key={r.id} onClick={() => setCheck(r)} className={spin ? '' : r.result.winner} style={spin ? { background: look.wheel[r.result.index % look.wheel.length] } : undefined} title={`Round #${r.round_no} — tap to verify`}>
            {spin ? r.result.value : String(r.result.winner)[0].toUpperCase()}<small>#{r.round_no}</small></button>
        ))}</div> : <p className="muted">No finished rounds yet.</p>}
        <small className="muted">Current round hash: <span className="mono">{cur.seed_hash.slice(0, 24)}…</span> · Tap any result to verify it.</small>
        <button className="btn ghost small" onClick={() => { const r = state.history[0]; if (r) setCheck(r); else toast('No finished round yet.'); }}>Verify latest result</button>
      </div>
      {check && <Verify engine={game.engine} round={check} onClose={() => setCheck(undefined)} />}
    </div>
  );
}
