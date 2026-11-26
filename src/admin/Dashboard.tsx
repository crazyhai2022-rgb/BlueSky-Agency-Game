import { Link } from 'react-router-dom';
import { rpc } from '../lib/supabase';
import { Loaded, Table, useLoad } from '../lib/ui';

export default function Dashboard() {
  const q = useLoad(() => rpc<any>('admin_dashboard'), []);
  return (
    <Loaded q={q}>{(d) => {
      const cards: [string, number, string, string?][] = [
        ['Total registered users', d.total_users, 'blue', '/admin/users'], ['Active users (7 days)', d.active_users, 'green'], ['Online now (last 2 min)', d.online_users, 'teal'], ['Suspended users', d.suspended_users, 'red'],
        ['Total games', d.total_games, 'purple', '/admin/games'], ['Active games', d.active_games, 'orange'], ['Games played today', d.plays_today, 'pink', '/admin/reports'], ['Pending support requests', d.pending_tickets, 'amber', '/admin/support'],
      ];
      const max = Math.max(1, ...d.daily.map((x: any) => Math.max(x.signups, x.plays)));
      return (
        <div className="stack">
          <div className="row between"><h1>Dashboard</h1><button className="btn ghost small" onClick={() => void q.reload()}>Refresh</button></div>
          <div className="stats">{cards.map(([l, v, c, to]) => { const body = <><b>{v.toLocaleString()}</b><span>{l}</span></>; return to ? <Link key={l} to={to} className={`stat ${c}`}>{body}</Link> : <div key={l} className={`stat ${c}`}>{body}</div>; })}</div>
          <div className="card"><h3>Last 7 days</h3><div className="legend"><span><i className="s1" />Registrations</span><span><i className="s2" />Games played</span></div>
            <div className="chart">{d.daily.map((x: any) => <div key={x.day}><div className="bars"><i className="s1" style={{ height: `${(x.signups / max) * 100}%` }} title={`${x.signups} registrations`}><em>{x.signups || ''}</em></i><i className="s2" style={{ height: `${(x.plays / max) * 100}%` }} title={`${x.plays} games`}><em>{x.plays || ''}</em></i></div><small>{x.day.slice(5)}</small></div>)}</div></div>
          <div className="grid2">
            <div className="card"><h3>Recent registrations</h3><Table rows={d.recent_users} /></div>
            <div className="card"><h3>Recent user activity</h3><Table rows={d.recent_activity} /></div>
          </div>
          <div className="card"><h3>Recent admin activity</h3><Table rows={d.recent_admin} /></div>
          <p className="muted">All numbers come directly from your database. “Online” means the website was open and visible in the last 2 minutes. Cosmetic orders are not enabled in this version.</p>
        </div>
      );
    }}</Loaded>
  );
}
