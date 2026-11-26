import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase, must, rpc } from '../lib/supabase';
import { useApp } from '../lib/app';
import { Btn, Empty, Fields, Loaded, Modal, Table, downloadFile, useLoad, type Field } from '../lib/ui';
import type { Game, Skin } from '../lib/types';

const ENGINES: [string, string][] = [['spin', 'Spin wheel (live)'], ['dragon_tiger', 'Dragon Tiger (live)'], ['ludo', 'Ludo'], ['teen_patti', 'Teen Patti (social)'], ['tictactoe', 'Tic Tac Toe'], ['memory', 'Memory Match']];
const allGames = () => must<Game[]>(supabase.from('games').select('*').order('sort').order('name'));
const categories = () => must<any[]>(supabase.from('game_categories').select('*').order('sort'));
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

export function GamesList() {
  const { toast } = useApp();
  const nav = useNavigate();
  const q = useLoad(() => Promise.all([allGames(), categories()]), []);
  const [add, setAdd] = useState<Record<string, any>>();
  const [cat, setCat] = useState('');
  const update = async (id: string, patch: Partial<Game>) => { await must(supabase.from('games').update(patch).eq('id', id)); await q.reload(); };
  return (
    <div className="stack">
      <div className="row between"><h1>Game Management</h1><button className="btn primary" onClick={() => setAdd({ name: '', engine: 'spin', category: 'live' })}>+ Add game</button></div>
      <Loaded q={q}>{([games, cats]) => <>
        <div className="stack small">{games.map((g, i) => {
          const move = async (d: number) => { const order = [...games]; [order[i], order[i + d]] = [order[i + d], order[i]];
            for (let n = 0; n < order.length; n++) if (order[n].sort !== n) await must(supabase.from('games').update({ sort: n }).eq('id', order[n].id)); await q.reload(); };
          return (
            <div key={g.id} className="card row wrap between">
              <div className="row"><div className="stack tiny"><Btn className="ghost small" disabled={i === 0} aria-label="Move up" onClick={() => move(-1)}>▲</Btn><Btn className="ghost small" disabled={i === games.length - 1} aria-label="Move down" onClick={() => move(1)}>▼</Btn></div>
                {g.thumbnail_url && <img className="mini" src={g.thumbnail_url} alt="" />}<div><b>{g.name}</b><small className="muted block">{ENGINES.find(([k]) => k === g.engine)?.[1]} · /game/{g.slug}</small></div></div>
              <div className="row wrap">
                <label className="row">Status<select value={g.status} onChange={(e) => void update(g.id, { status: e.target.value as Game['status'] }).then(() => toast('Status updated.'), (x) => toast(x.message, 'error'))}><option value="active">Enabled</option><option value="maintenance">Maintenance</option><option value="disabled">Disabled</option></select></label>
                <label className="row">Visible<input type="checkbox" className="switch" checked={g.visible} onChange={(e) => void update(g.id, { visible: e.target.checked }).catch((x) => toast(x.message, 'error'))} /></label>
                <Link className="btn small primary" to={`/admin/games/${g.id}`}>Edit</Link>
              </div>
            </div>);
        })}</div>
        <div className="card"><h3>Game categories</h3>
          <div className="chips">{cats.map((c) => <span key={c.slug} className="chip">{c.name} <Btn className="ghost small" aria-label={`Delete ${c.name}`} onClick={async () => { if (!confirm(`Delete category "${c.name}"? Games stay but lose the category.`)) return; await must(supabase.from('game_categories').delete().eq('slug', c.slug)); await q.reload(); }}>✕</Btn></span>)}</div>
          <div className="row"><input placeholder="New category name" aria-label="New category name" value={cat} onChange={(e) => setCat(e.target.value)} /><Btn className="primary" onClick={async () => { await must(supabase.from('game_categories').insert({ slug: slugify(cat), name: cat.trim(), sort: cats.length })); setCat(''); await q.reload(); }}>Add</Btn></div></div>
        {add && <Modal title="Add a game" onClose={() => setAdd(undefined)}>
          <p className="muted">Create a new game from one of the built-in game types. It starts hidden so you can set it up first.</p>
          <Fields value={add} onChange={setAdd} fields={[{ key: 'name', label: 'Game name' }, { key: 'engine', label: 'Game type', type: 'select', options: ENGINES }, { key: 'category', label: 'Category', type: 'select', options: cats.map((c) => [c.slug, c.name]) }]} />
          <Btn className="primary" onClick={async () => { const slug = slugify(add.name); if (slug.length < 2) throw new Error('Enter a name using English letters or numbers.');
            const config = { sound: true, animation: true, ...(add.engine === 'spin' ? { round_seconds: 30, lock_seconds: 5, segments: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] } : add.engine === 'dragon_tiger' ? { round_seconds: 30, lock_seconds: 5 } : {}) };
            const g = await must<Game>(supabase.from('games').insert({ name: add.name.trim(), slug, engine: add.engine, category: add.category, visible: false, sort: games.length, config }).select().single()); nav(`/admin/games/${g.id}`); }}>Create game</Btn>
        </Modal>}
      </>}</Loaded>
    </div>
  );
}

const CONFIG: Record<string, Field[]> = {
  spin: [{ key: 'round_seconds', label: 'Round length (15-300 seconds)', type: 'number' }, { key: 'lock_seconds', label: 'Lock picks before end (seconds)', type: 'number' }, { key: 'segments', label: 'Wheel sections (2-36)', type: 'list', help: 'Changes apply from the next round.' }],
  dragon_tiger: [{ key: 'round_seconds', label: 'Round length (15-300 seconds)', type: 'number' }, { key: 'lock_seconds', label: 'Lock picks before end (seconds)', type: 'number' }],
  teen_patti: [{ key: 'bots', label: 'Computer players (1-3)', type: 'number' }], tictactoe: [{ key: 'difficulty', label: 'Difficulty', type: 'select', options: [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']] }],
  memory: [{ key: 'pairs', label: 'Card pairs (4-12)', type: 'number' }], ludo: [],
};
const EDITABLE = ['name', 'category', 'description', 'instructions', 'rules', 'logo_url', 'thumbnail_url', 'banner_url', 'status', 'visible', 'sort', 'trending', 'popular', 'config', 'active_skin_id'] as const;

export function GameEditor() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const q = useLoad(() => Promise.all([
    must<Game>(supabase.from('games').select('*').eq('id', id).single()), must<any>(supabase.from('game_drafts').select('*').eq('game_id', id).maybeSingle()),
    categories(), must<Skin[]>(supabase.from('game_skins').select('*').eq('game_id', id).order('created_at')),
  ]), [id]);
  return <Loaded q={q}>{([game, draft, cats, skins]) => <EditorForm key={draft?.updated_at ?? game.id} game={game} draft={draft} cats={cats} skins={skins} reload={q.reload} nav={nav} />}</Loaded>;
}

function EditorForm({ game, draft, cats, skins, reload, nav }: { game: Game; draft: any; cats: any[]; skins: Skin[]; reload: () => Promise<void>; nav: (p: string) => void }) {
  const initial = () => { const base: any = {}; EDITABLE.forEach((k) => (base[k] = (game as any)[k] ?? '')); return { ...base, ...(draft?.data ?? {}) }; };
  const [f, setF] = useState<Record<string, any>>(initial);
  const clean = () => {
    const config = { ...f.config };
    if (game.engine === 'spin') { config.segments = (Array.isArray(config.segments) ? config.segments : []).map((s: unknown) => String(s).trim().slice(0, 6)).filter(Boolean);
      if (config.segments.length < 2 || config.segments.length > 36 || new Set(config.segments).size !== config.segments.length) throw new Error('Wheel needs 2-36 different sections.'); }
    if (!String(f.name).trim()) throw new Error('Enter a game name.');
    return { ...f, config, sort: Number(f.sort) || 0, active_skin_id: f.active_skin_id || '' };
  };
  const save = async () => { await must(supabase.from('game_drafts').upsert({ game_id: game.id, data: clean(), updated_at: new Date().toISOString() })); };
  return (
    <div className="stack">
      <div className="row between wrap"><h1>{game.name}</h1><Link to="/admin/games">← All games</Link></div>
      {draft && <div className="ok-box">You are editing a saved draft that is not published yet.</div>}
      <div className="card"><h3>Details</h3><Fields value={f} onChange={setF} fields={[
        { key: 'name', label: 'Game name' }, { key: 'category', label: 'Category', type: 'select', options: [['', 'None'], ...cats.map((c) => [c.slug, c.name] as [string, string])] },
        { key: 'status', label: 'Status', type: 'select', options: [['active', 'Enabled'], ['maintenance', 'Maintenance'], ['disabled', 'Disabled']] }, { key: 'sort', label: 'Display order', type: 'number' },
        { key: 'visible', label: 'Visible to users', type: 'bool' }, { key: 'trending', label: 'Show in Trending', type: 'bool' }, { key: 'popular', label: 'Show in Popular', type: 'bool' },
        { key: 'description', label: 'Description', type: 'textarea' }, { key: 'instructions', label: 'Instructions', type: 'textarea' }, { key: 'rules', label: 'Rules and help', type: 'textarea' },
        { key: 'logo_url', label: 'Game logo', type: 'image' }, { key: 'thumbnail_url', label: 'Thumbnail', type: 'image' }, { key: 'banner_url', label: 'Banner', type: 'image' },
        { key: 'active_skin_id', label: 'Active skin', type: 'select', options: [['', 'Default look'], ...skins.map((s) => [s.id, `${s.name}${s.active ? '' : ' (inactive)'}`] as [string, string])] },
      ]} /></div>
      <div className="card"><h3>Game settings</h3><Fields value={f.config} onChange={(config) => setF({ ...f, config })} fields={[...CONFIG[game.engine],
        { key: 'sound', label: 'Sound effects', type: 'bool' }, { key: 'animation', label: 'Animations', type: 'bool' }, { key: 'mobile_layout', label: 'Mobile layout', type: 'select', options: [['stacked', 'Comfortable'], ['compact', 'Compact']] }]} /></div>
      <div className="sticky-actions">
        <Btn className="ghost" done="Draft saved." onClick={async () => { await save(); await reload(); }}>Save draft</Btn>
        <Btn className="ghost" onClick={async () => { await save(); nav(`/game/${game.slug}?preview=1`); }}>Preview</Btn>
        <Btn className="primary" done="Published." onClick={async () => { await save(); await rpc('admin_publish_game', { p_game: game.id }); await reload(); }}>Publish</Btn>
        {draft && <Btn className="ghost" done="Draft discarded." onClick={async () => { await must(supabase.from('game_drafts').delete().eq('game_id', game.id)); await reload(); }}>Discard draft</Btn>}
        <Btn className="danger" done="Game deleted." onClick={async () => { if (!confirm(`Delete "${game.name}" permanently? Games with played live rounds cannot be deleted; disable them instead.`)) return; await must(supabase.from('games').delete().eq('id', game.id)); nav('/admin/games'); }}>Delete</Btn>
      </div>
    </div>
  );
}

function GamePicker({ games, value, onChange }: { games: Game[]; value: string; onChange: (v: string) => void }) {
  return <label className="row">Game<select value={value} onChange={(e) => onChange(e.target.value)}>{games.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>;
}

export function Skins() {
  const q = useLoad(allGames, []);
  const [gid, setGid] = useState('');
  return <div className="stack"><h1>Skin Management</h1><Loaded q={q}>{(games) => { const g = games.find((x) => x.id === gid) ?? games[0]; return g ? <><GamePicker games={games} value={g.id} onChange={setGid} /><SkinList key={g.id} game={g} reloadGames={q.reload} /></> : <Empty>Add a game first.</Empty>; }}</Loaded></div>;
}
function SkinList({ game, reloadGames }: { game: Game; reloadGames: () => Promise<void> }) {
  const q = useLoad(() => must<Skin[]>(supabase.from('game_skins').select('*').eq('game_id', game.id).order('created_at')), [game.id]);
  const [edit, setEdit] = useState<Record<string, any>>();
  const [history, setHistory] = useState<Skin>();
  const open = (s?: Skin) => setEdit(s ? { id: s.id, name: s.name, active: s.active, ...s.assets, wheel: s.colors?.wheel ?? '' } : { name: '', active: true, wheel: '' });
  const ASSETS: [string, string][] = [['background', 'Background'], ['banner', 'Banner'], ['icon', 'Icon / logo'], ...(game.engine === 'spin' ? [['wheel_center', 'Wheel centre image'] as [string, string]] : []),
    ...(['dragon_tiger', 'teen_patti', 'memory'].includes(game.engine) ? [['card_back', 'Card back'] as [string, string]] : []), ...(['ludo', 'teen_patti'].includes(game.engine) ? [['board', 'Board / table image'] as [string, string]] : [])];
  return (
    <>
      <button className="btn primary self-start" onClick={() => open()}>+ New skin</button>
      <Loaded q={q}>{(list) => list.length ? <div className="skin-grid">{list.map((s) => (
        <div key={s.id} className="card stack small">
          <div className="skin-preview" style={s.assets.background ? { backgroundImage: `url("${encodeURI(s.assets.background)}")` } : undefined}>{Object.entries(s.assets).filter(([k, v]) => v && k !== 'background').map(([k, v]) => <img key={k} src={v} alt={k} />)}</div>
          <div className="row between"><b>{s.name}</b><small>v{s.version}</small></div>
          <div className="row wrap">{game.active_skin_id === s.id ? <span className="badge">Assigned to game</span> : null}<span className={`badge ${s.active ? '' : 'warn'}`}>{s.active ? 'Active' : 'Inactive'}</span></div>
          <div className="row wrap">
            <button className="btn small primary" onClick={() => open(s)}>Edit / replace</button>
            <Btn className="small ghost" done="Updated." onClick={async () => { await must(supabase.from('games').update({ active_skin_id: game.active_skin_id === s.id ? null : s.id }).eq('id', game.id)); await reloadGames(); }}>{game.active_skin_id === s.id ? 'Unassign' : 'Assign to game'}</Btn>
            <Btn className="small ghost" onClick={async () => { await must(supabase.from('game_skins').update({ active: !s.active }).eq('id', s.id)); await q.reload(); }}>{s.active ? 'Deactivate' : 'Activate'}</Btn>
            <button className="btn small ghost" onClick={() => setHistory(s)}>History</button>
            <Link className="btn small ghost" to={`/admin/games/${game.id}`}>Preview via draft</Link>
            <Btn className="small danger" onClick={async () => { if (!confirm(`Delete skin "${s.name}" and its history?`)) return; await must(supabase.from('game_skins').delete().eq('id', s.id)); await q.reload(); await reloadGames(); }}>Delete</Btn>
          </div>
        </div>))}</div> : <Empty>No skins yet. The game uses its default look.</Empty>}</Loaded>
      {edit && <Modal title={edit.id ? 'Edit skin' : 'New skin'} onClose={() => setEdit(undefined)} wide>
        <Fields value={edit} onChange={setEdit} fields={[{ key: 'name', label: 'Skin name' }, { key: 'active', label: 'Active', type: 'bool' }, ...(game.engine === 'spin' ? [{ key: 'wheel', label: 'Wheel colours', help: 'Example: #ff0044,#2255ff,#ffaa00' } as Field] : []), ...ASSETS.map(([key, label]) => ({ key, label, type: 'image' as const }))]} />
        <p className="muted">PNG, JPG, WEBP or safe SVG. Large photos are compressed automatically; final size limit 3 MB.</p>
        <Btn className="primary" done="Skin saved." onClick={async () => {
          const assets: Record<string, string> = {}; ASSETS.forEach(([k]) => { if (edit[k]) assets[k] = edit[k]; });
          const row = { game_id: game.id, name: String(edit.name).trim(), active: !!edit.active, assets, colors: edit.wheel ? { wheel: edit.wheel } : {} };
          await must(edit.id ? supabase.from('game_skins').update(row).eq('id', edit.id) : supabase.from('game_skins').insert(row)); setEdit(undefined); await q.reload(); }}>Save skin</Btn>
      </Modal>}
      {history && <SkinHistory skin={history} onClose={() => { setHistory(undefined); void q.reload(); }} />}
    </>
  );
}
function SkinHistory({ skin, onClose }: { skin: Skin; onClose: () => void }) {
  const q = useLoad(() => must<any[]>(supabase.from('game_skin_history').select('*').eq('skin_id', skin.id).order('version', { ascending: false }).limit(30)), [skin.id]);
  return <Modal title={`History: ${skin.name}`} onClose={onClose}><Loaded q={q}>{(rows) => rows.length ? <>{rows.map((h) => <div key={h.id} className="card row between"><span>Version {h.version} · {h.snapshot.name}<small className="muted block">replaced {new Date(h.changed_at).toLocaleString()}</small></span>
    <Btn className="small primary" done="Restored." onClick={async () => { const { name, assets, colors, active } = h.snapshot; await must(supabase.from('game_skins').update({ name, assets, colors, active }).eq('id', skin.id)); onClose(); }}>Restore</Btn></div>)}</> : <Empty>No earlier versions yet.</Empty>}</Loaded></Modal>;
}

const isCard = (c: unknown) => Number.isInteger(c) && (c as number) >= 0 && (c as number) < 52;
function validPattern(engine: string, d: any) {
  if (!d || typeof d !== 'object') return false;
  const arr = (x: unknown, f: (v: any) => boolean) => Array.isArray(x) && x.length > 0 && x.length <= 100 && x.every(f);
  if (engine === 'spin') return arr(d.sequence, (v) => typeof v === 'string' && v.length <= 6);
  if (engine === 'dragon_tiger') return arr(d.rounds, (v) => isCard(v?.dragon) && isCard(v?.tiger));
  if (engine === 'teen_patti') return arr(d.cards, isCard) && d.cards.length === 3;
  if (engine === 'ludo') return arr(d.dice, (v) => Number.isInteger(v) && v >= 1 && v <= 6);
  return false;
}
const EXAMPLE: Record<string, string> = { spin: '{"sequence":["1","5","9"]}', dragon_tiger: '{"rounds":[{"dragon":12,"tiger":3}]}', teen_patti: '{"cards":[0,13,26]}', ludo: '{"dice":[6,3,5]}' };

export function Patterns() {
  const q = useLoad(async () => (await allGames()).filter((g) => EXAMPLE[g.engine]), []);
  const [gid, setGid] = useState('');
  return <div className="stack"><h1>Demo Pattern Library</h1><p className="error-box">Test and tutorial data only. These patterns never affect live results — live rounds have no admin control at all.</p>
    <Loaded q={q}>{(games) => { const g = games.find((x) => x.id === gid) ?? games[0]; return g ? <><GamePicker games={games} value={g.id} onChange={setGid} /><PatternList key={g.id} game={g} /></> : <Empty>No games support demo patterns.</Empty>; }}</Loaded></div>;
}
function PatternList({ game }: { game: Game }) {
  const { toast } = useApp();
  const q = useLoad(() => must<any[]>(supabase.from('demo_patterns').select('*').eq('game_id', game.id).order('label')), [game.id]);
  const [f, setF] = useState({ label: '', data: EXAMPLE[game.engine] });
  const add = async (items: { label: string; data: unknown }[]) => {
    if (!items.length || items.length > 500) throw new Error('Provide between 1 and 500 scenarios.');
    const rows = items.map((x, i) => { if (!x || typeof x.label !== 'string' || !x.label.trim() || !validPattern(game.engine, x.data)) throw new Error(`Scenario ${i + 1} is not valid for this game.`);
      const label = x.label.trim(); return { game_id: game.id, label: (/^demo/i.test(label) ? label : `DEMO ${label}`).slice(0, 100), data: x.data }; });
    await must(supabase.from('demo_patterns').upsert(rows, { onConflict: 'game_id,label' })); await q.reload();
  };
  return (
    <>
      <div className="card fields"><div className="field full"><label htmlFor="pl">Scenario name</label><input id="pl" value={f.label} maxLength={90} onChange={(e) => setF({ ...f, label: e.target.value })} /></div>
        <div className="field full"><label htmlFor="pd">Data (JSON)</label><textarea id="pd" className="mono" rows={3} value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /><small>Cards are numbers 0-51 (0 = A♠, 12 = K♠, 13 = A♥).</small></div>
        <Btn className="primary" done="Scenario saved." onClick={async () => { let data; try { data = JSON.parse(f.data); } catch { throw new Error('Data is not valid JSON.'); } await add([{ label: f.label, data }]); setF({ ...f, label: '' }); }}>Add scenario</Btn></div>
      <Loaded q={q}>{(rows) => <div className="card stack">
        <div className="row between wrap"><b>{rows.length} scenarios</b><div className="row">
          <button className="btn small ghost" onClick={() => downloadFile(`${game.slug}-demo-patterns.json`, JSON.stringify(rows.map((r) => ({ label: r.label, data: r.data })), null, 2), 'application/json')}>Export JSON</button>
          <label className="btn small ghost">Import JSON<input type="file" hidden accept=".json,application/json" onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
            try { if (file.size > 1_000_000) throw new Error('File is too large.'); const list = JSON.parse(await file.text()); if (!Array.isArray(list)) throw new Error('The file must contain a JSON list.'); await add(list); toast(`Imported ${list.length} scenarios.`); } catch (x) { toast((x as Error).message, 'error'); } }} /></label></div></div>
        <Table rows={rows} columns={[['label', 'Name'], ['data', 'Data']]} actions={(r) => <Btn className="small danger" onClick={async () => { if (!confirm(`Delete ${r.label}?`)) return; await must(supabase.from('demo_patterns').delete().eq('id', r.id)); await q.reload(); }}>Delete</Btn>} />
      </div>}</Loaded>
    </>
  );
}
