import { Link } from 'react-router-dom';
import { Icon } from '../layout/icons';
import type { Game } from '../lib/types';

export function GameCard({ game }: { game: Game }) {
  const live = game.engine === 'spin' || game.engine === 'dragon_tiger';
  return (
    <Link to={`/game/${game.slug}`} className="game-card">
      <div className={`art art-${game.engine}`}>
        {game.thumbnail_url ? <img src={game.thumbnail_url} alt="" loading="lazy" decoding="async" /> : game.logo_url ? <img className="logo" src={game.logo_url} alt="" loading="lazy" /> : <Icon name={game.engine} size={54} />}
        {game.status === 'maintenance' ? <span className="badge warn">Maintenance</span> : live ? <span className="live-badge">● LIVE</span> : null}
      </div>
      <div className="info"><b>{game.name}</b><small>{game.description}</small></div>
    </Link>
  );
}
