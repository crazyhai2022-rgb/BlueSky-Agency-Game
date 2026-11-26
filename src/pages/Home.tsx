import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase, must, rpc } from '../lib/supabase';
import { useApp } from '../lib/app';
import { Empty, Loaded, useLoad } from '../lib/ui';
import { GameCard } from './GameCard';
import { safeLink } from '../layout/floating';
import type { Game } from '../lib/types';

export const fetchGames = () => must<Game[]>(supabase.from('games').select('*').eq('visible', true).neq('status', 'disabled').order('sort'));
export const isLive = (g: Game) => g.engine === 'spin' || g.engine === 'dragon_tiger';

function Banners({ seconds }: { seconds: number }) {
  const { settings, t } = useApp();
  const q = useLoad(() => must<any[]>(supabase.from('banners').select('*').eq('active', true).order('sort')), []);
  const [i, setI] = useState(0);
  const list = q.data ?? [];
  useEffect(() => { if (list.length < 2) return; const id = setInterval(() => setI((x) => x + 1), Math.max(3, seconds) * 1000); return () => clearInterval(id); }, [list.length, seconds]);
  const b = list.length ? list[i % list.length] : null;
  const inner = (
    <div className="banner" style={b?.image_url ? { backgroundImage: `linear-gradient(90deg,rgba(5,8,18,.85),rgba(5,8,18,.15)),url("${encodeURI(b.image_url)}")` } : undefined}>
      <div><h2>{b ? b.title : settings.branding.site_name}</h2><p>{b ? b.subtitle : settings.homepage.promo_text}</p>{!b && <span className="btn primary small">{t('Play now')}</span>}</div>
      {!b && <div className="orbs"><i /><i /><i /></div>}
    </div>
  );
  const link = b ? b.link_url : '/lobby';
  return (
    <section>
      {link ? (link.startsWith('/') ? <Link to={link} className="plain">{inner}</Link> : <a className="plain" href={safeLink(link)} target="_blank" rel="noopener noreferrer">{inner}</a>) : inner}
      {list.length > 1 && <div className="dots">{list.map((x, n) => <button key={x.id} aria-label={`Banner ${n + 1}`} className={n === i % list.length ? 'on' : ''} onClick={() => setI(n)} />)}</div>}
    </section>
  );
}

export const GameGrid = ({ games }: { games: Game[] }) => <div className="game-grid">{games.map((g) => <GameCard key={g.id} game={g} />)}</div>;

export function Home() {
  const { settings, t } = useApp();
  const games = useLoad(fetchGames, []);
  const news = useLoad(() => must<any[]>(supabase.from('announcements').select('*').eq('active', true).order('created_at', { ascending: false }).limit(5)), []);
  const h = settings.homepage, c = settings.contact;
  return (
    <Loaded q={games}>{(all) => (
      <div className="stack">
        {h.sections.filter((s) => s.visible).map((s) => {
          if (s.key === 'banners') return <Banners key={s.key} seconds={h.banner_seconds} />;
          const lists: Record<string, Game[]> = {
            trending: all.filter((g) => g.trending), popular: all.filter((g) => g.popular), live: all.filter(isLive),
            recent: [...all].sort((a, b) => b.created_at.localeCompare(a.created_at) || a.sort - b.sort).slice(0, 6),
          };
          if (lists[s.key]) return lists[s.key].length ? (
            <section key={s.key}><div className="section-head"><h2>{s.title}</h2><Link to={s.key === 'live' ? '/live' : '/lobby'}>{t('All')} →</Link></div><GameGrid games={lists[s.key]} /></section>
          ) : null;
          if (s.key === 'announcements') return news.data?.length ? (
            <section key={s.key}><h2>{s.title}</h2><div className="stack small">{news.data.map((n) => <article key={n.id} className="card"><b>{n.title}</b><p className="muted">{n.body}</p></article>)}</div></section>
          ) : null;
          if (s.key === 'support') return (
            <section key={s.key} className="card support-strip"><div><h2>{s.title}</h2><p className="muted">{c.support_text}</p></div>
              <div className="row"><Link className="btn primary" to="/support">{t('Support')}</Link>
                {c.telegram_enabled && safeLink(c.telegram_url) && <a className="btn ghost" href={c.telegram_url} target="_blank" rel="noopener noreferrer">Telegram</a>}
                {c.whatsapp_enabled && safeLink(c.whatsapp_url) && <a className="btn ghost" href={c.whatsapp_url} target="_blank" rel="noopener noreferrer">WhatsApp</a>}</div></section>
          );
          return null;
        })}
        {!all.length && <Empty>{t('No games found.')}</Empty>}
      </div>
    )}</Loaded>
  );
}

export function Lobby() {
  const { t } = useApp();
  const [params, setParams] = useSearchParams();
  const cat = params.get('cat') ?? '', search = params.get('q') ?? '';
  const q = useLoad(() => Promise.all([fetchGames(), must<any[]>(supabase.from('game_categories').select('*').order('sort'))]), []);
  return (
    <div className="stack">
      <h1>{t('Game Lobby')}</h1>
      <input className="lobby-search" type="search" placeholder={t('Search games')} aria-label={t('Search games')} value={search}
        onChange={(e) => setParams((p) => { if (e.target.value) p.set('q', e.target.value); else p.delete('q'); return p; }, { replace: true })} />
      <Loaded q={q}>{([games, cats]) => {
        const list = games.filter((g) => (!cat || g.category === cat) && (g.name + ' ' + g.description).toLowerCase().includes(search.toLowerCase()));
        return <>
          <div className="chips">{[{ slug: '', name: t('All') }, ...cats].map((c) => <button key={c.slug} className={cat === c.slug ? 'on' : ''} onClick={() => setParams((p) => { if (c.slug) p.set('cat', c.slug); else p.delete('cat'); return p; })}>{c.name}</button>)}</div>
          {list.length ? <GameGrid games={list} /> : <Empty>{t('No games found.')}</Empty>}
        </>;
      }}</Loaded>
    </div>
  );
}

function LiveRow({ game }: { game: Game }) {
  const q = useLoad(async () => { const r = await rpc<any>('live_state', { p_slug: game.slug }); return { ...r, offset: Date.parse(r.server_now) - Date.now() }; }, [game.slug]);
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(id); }, []);
  const left = useMemo(() => q.data, [q.data]);
  const secs = left ? Math.max(0, Math.ceil((Date.parse(left.current.ends_at) - Date.now() - left.offset) / 1000)) : 0;
  const reload = q.reload;
  useEffect(() => { if (!left) return; const id = setTimeout(() => void reload(), Math.max(1500, Date.parse(left.current.ends_at) - Date.now() - left.offset + 700)); return () => clearTimeout(id); }, [left, reload]);
  const last = left?.history[0];
  return (
    <Link to={`/game/${game.slug}`} className="card live-row">
      <div><span className="live-badge">● LIVE</span><h3>{game.name}</h3></div>
      {q.error ? <span className="bad">{q.error}</span> : left ? <>
        <div><small className="muted">Round</small><b>#{left.current.round_no}</b></div>
        <div><small className="muted">Time left</small><b className="count">{secs}s</b></div>
        <div><small className="muted">Last result</small><b>{last ? (game.engine === 'spin' ? last.result.value : String(last.result.winner).toUpperCase()) : '—'}</b></div>
      </> : <span className="spinner" />}
    </Link>
  );
}
export function Live() {
  const { t } = useApp();
  const q = useLoad(fetchGames, []);
  return (
    <div className="stack">
      <h1>{t('Live Games')}</h1>
      <p className="muted">Computer-generated demonstration rounds, shared by all players. They are not linked to any real-world event and nothing is staked.</p>
      <Loaded q={q}>{(g) => { const live = g.filter((x) => isLive(x) && x.status === 'active'); return live.length ? <div className="stack small">{live.map((x) => <LiveRow key={x.id} game={x} />)}</div> : <Empty>No live games right now.</Empty>; }}</Loaded>
    </div>
  );
}
