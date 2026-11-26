import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { supabase, must } from '../lib/supabase';
import { useApp } from '../lib/app';
import { Empty, Loaded, RichText, useLoad } from '../lib/ui';
import { Icon } from '../layout/icons';
import { isMuted, setMuted, enableAudio } from '../lib/sound';
import { Card, Wheel, WHEEL_COLORS, type Look } from './common';
import LiveGame from './live';
import TeenPatti from './teenpatti';
import Ludo from './ludo';
import { TicTacToe, Memory } from './casual';
import { DemoModal } from './demo';
import type { Game, Skin } from '../lib/types';

/** Static look preview for live games: draft sections and skin, with no round and no result. */
function LivePreview({ game, look }: { game: Game; look: Look }) {
  const segments = Array.isArray(game.config.segments) && game.config.segments.length > 1 ? game.config.segments.map(String) : Array.from({ length: 10 }, (_, i) => String(i));
  return (
    <div className="stage">
      {game.engine === 'spin' ? <Wheel segments={segments} rotation={0} look={look} spinning={false} />
        : <div className="dt-table"><div className="dt-side dragon"><h3>DRAGON</h3><Card back={look.cardBack} size="lg" /></div><div className="dt-side tiger"><h3>TIGER</h3><Card back={look.cardBack} size="lg" /></div></div>}
      <p className="muted center">Look preview only. Live rounds start after the game is published, visible and enabled.</p>
    </div>
  );
}

export default function GamePage() {
  const { slug = '' } = useParams();
  const [params] = useSearchParams();
  const { can, t } = useApp();
  const preview = params.get('preview') === '1' && can('games.manage');
  const [muted, setM] = useState(isMuted());
  const [demo, setDemo] = useState(false);
  const [tab, setTab] = useState<'instructions' | 'rules'>('instructions');
  const q = useLoad(async () => {
    let game = await must<Game | null>(supabase.from('games').select('*').eq('slug', slug).maybeSingle());
    if (!game) return null;
    if (preview) {
      const d = await must<any>(supabase.from('game_drafts').select('data').eq('game_id', game.id).maybeSingle());
      if (d) game = { ...game, ...d.data, id: game.id, slug: game.slug, engine: game.engine };
    }
    const skinId = game!.active_skin_id;
    const skin = skinId ? await must<Skin | null>(supabase.from('game_skins').select('*').eq('id', skinId).maybeSingle()) : null;
    return { game: game!, skin: skin?.active || preview ? skin : null };
  }, [slug, preview]);

  return (
    <Loaded q={q}>{(d) => {
      if (!d) return <Empty>This game is not available.</Empty>;
      const { game, skin } = d, a = skin?.assets ?? {};
      const colors = String(skin?.colors?.wheel ?? '').split(',').map((c) => c.trim()).filter((c) => /^#[0-9a-f]{6}$/i.test(c));
      const look: Look = { cardBack: a.card_back, wheel: colors.length > 1 ? colors : WHEEL_COLORS, wheelCenter: a.wheel_center, board: a.board, sound: game.config.sound !== false, animation: game.config.animation !== false };
      const playable = game.status === 'active';
      const live = game.engine === 'spin' || game.engine === 'dragon_tiger';
      const View = live ? LiveGame : game.engine === 'teen_patti' ? TeenPatti : game.engine === 'ludo' ? Ludo : game.engine === 'tictactoe' ? TicTacToe : Memory;
      return (
        <div className={`game-page ${game.config.mobile_layout === 'compact' ? 'compact' : ''}`} style={a.background ? { backgroundImage: `linear-gradient(rgba(5,8,18,.72),rgba(5,8,18,.85)),url("${encodeURI(a.background)}")` } : undefined}>
          {preview && <div className="preview-bar">PREVIEW of unpublished changes · live rounds and scoring use the published settings · <Link to={`/admin/games/${game.id}`}>Back to editor</Link></div>}
          {(a.banner || game.banner_url) && <img className="game-banner" src={a.banner || game.banner_url!} alt="" />}
          <div className="game-head">
            <Link to="/lobby" className="icon-btn" aria-label="Back to lobby">←</Link>
            {(a.icon || game.logo_url) && <img src={a.icon || game.logo_url!} alt="" />}
            <h1>{game.name}</h1>
            <button className="icon-btn" aria-label={muted ? 'Turn sound on' : 'Turn sound off'} aria-pressed={!muted} onClick={() => { setMuted(!muted); setM(!muted); if (muted) void enableAudio(); }}><Icon name={muted ? 'mute' : 'sound'} /></button>
          </div>
          {preview && live ? <LivePreview game={game} look={look} /> : playable ? <View key={game.id} game={game} look={look} /> : <Empty>{game.status === 'maintenance' ? 'This game is under maintenance. Please check back soon.' : 'This game is currently disabled.'}</Empty>}
          <button className="btn ghost" onClick={() => setDemo(true)} hidden={game.engine === 'tictactoe' || game.engine === 'memory'}>🎓 {t('Tutorial / Demo')}</button>
          <div className="card">
            <p>{game.description}</p>
            <div className="chips">{(['instructions', 'rules'] as const).map((k) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t(k === 'rules' ? 'Rules' : 'Instructions')}</button>)}</div>
            <RichText text={game[tab] || 'Nothing written yet.'} />
          </div>
          {demo && <DemoModal game={game} look={look} onClose={() => setDemo(false)} />}
        </div>
      );
    }}</Loaded>
  );
}
