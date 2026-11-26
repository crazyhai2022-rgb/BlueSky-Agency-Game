import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { supabase, must, rpc } from '../lib/supabase';
import { useApp, store } from '../lib/app';
import { ErrorState, Modal, Spinner, Btn, Empty } from '../lib/ui';
import { Icon } from '../layout/icons';
import { audioReady, chime, enableAudio } from '../lib/sound';
import Dashboard from './Dashboard';
import Users from './Users';
import { GamesList, GameEditor, Skins, Patterns } from './Games';
import { Banners, Legal, Notify, Tickets } from './Content';
import Settings from './Settings';
import ApiPage from './Api';
import { Reports, Logs } from './Reports';
import Roles from './Roles';
import './admin.css';

type Ev = { id: number; type: string; ref: string; message: string; created_at: string; reviewed_at: string | null };

/** Polls admin events. Each event rings at most once per browser. */
function useEvents(enabled: boolean) {
  const { toast } = useApp();
  const [events, setEvents] = useState<Ev[]>([]);
  const [sound, setSound] = useState(store.get('bsg-admin-sound') !== '0');
  const [unlocked, setUnlocked] = useState(audioReady());
  const soundRef = useRef(sound); soundRef.current = sound;
  const load = useCallback(async () => {
    const list = await must<Ev[]>(supabase.from('admin_events').select('*').order('id', { ascending: false }).limit(40));
    setEvents(list);
    const top = list[0]?.id ?? 0, seen = Number(store.get('bsg-admin-seen') || 0);
    if (top > seen) {
      store.set('bsg-admin-seen', String(top));
      const fresh = list.filter((e) => e.id > seen && !e.reviewed_at);
      if (seen && fresh.length) { toast(fresh.length === 1 ? fresh[0].message : `${fresh.length} new events`); if (soundRef.current) chime(); }
    }
  }, [toast]);
  useEffect(() => {
    if (!enabled) return;
    const run = () => void load().catch(() => undefined);
    run(); const id = setInterval(run, 15000);
    return () => clearInterval(id);
  }, [enabled, load]);
  return {
    events, load, sound, unlocked,
    toggleSound: () => { const n = !sound; setSound(n); store.set('bsg-admin-sound', n ? '1' : '0'); if (n) void enableAudio().then(setUnlocked); },
    unlock: async () => { setUnlocked(await enableAudio()); chime(); },
  };
}

const NAV: [string, string, string, string][] = [
  ['', 'Dashboard', 'home', 'dashboard'], ['users', 'Users', 'profile', 'users.view'], ['games', 'Game Management', 'lobby', 'games.manage'], ['skins', 'Skins', 'cards', 'games.manage'],
  ['patterns', 'Demo Patterns', 'memory', 'games.manage'], ['banners', 'Banners & News', 'app', 'content.manage'], ['notify', 'Notifications', 'notifications', 'content.manage'], ['support', 'Support', 'support', 'support.manage'],
  ['legal', 'Legal Pages', 'terms', 'content.manage'], ['settings', 'General Settings', 'admin', 'settings.manage'], ['api', 'API Management', 'live', 'api.manage'],
  ['reports', 'Reports', 'history', 'reports.view'], ['logs', 'Logs', 'privacy', 'logs.view'], ['roles', 'Admin Roles', 'privacy', 'roles.manage'],
];

export default function Admin() {
  const { ready, session, me, can, logout, settings } = useApp();
  const loc = useLocation();
  const [open, setOpen] = useState(false), [bell, setBell] = useState(false);
  const ev = useEvents(!!me?.role && can('dashboard'));
  useEffect(() => setOpen(false), [loc.pathname]);
  if (!ready) return <div className="boot"><Spinner /></div>;
  if (!session) return <Navigate to="/login" replace />;
  if (!me) return <div className="boot"><Spinner /></div>;
  if (!me.role || me.profile.must_change_password) return me.profile.must_change_password ? <Navigate to="/" replace /> : <div className="boot"><ErrorState message="You do not have access to the Admin Panel." /><Link to="/">← Back to the website</Link></div>;
  const nav = NAV.filter(([, , , p]) => can(p));
  const unread = ev.events.filter((e) => !e.reviewed_at).length;
  const allow = (p: string, el: JSX.Element) => (can(p) ? el : <ErrorState message="You do not have permission for this section." />);
  return (
    <div className="admin">
      <aside className={`a-side ${open ? 'open' : ''}`}>
        <div className="a-brand"><img src="/brand/mark.png" alt="" /><div><b>{settings.branding.site_name}</b><small>Admin Panel</small></div></div>
        <nav>{nav.map(([path, label, icon]) => { const to = `/admin${path ? '/' + path : ''}`; const active = path ? loc.pathname.startsWith(to) : loc.pathname === '/admin';
          return <Link key={path} to={to} className={active ? 'active' : ''}><Icon name={icon} />{label}</Link>; })}
          <Link to="/"><Icon name="home" />View website</Link><button onClick={() => void logout()}><Icon name="logout" />Logout</button></nav>
      </aside>
      {open && <div className="drawer-shade" onClick={() => setOpen(false)} />}
      <div className="a-main">
        <header className="a-top">
          <button className="icon-btn only-mobile" onClick={() => setOpen(true)} aria-label="Open menu"><Icon name="menu" /></button>
          <span className="grow"><b>{me.profile.user_id}</b> <span className="badge">{me.role.replace('_', ' ')}</span></span>
          {can('dashboard') && <>
            {ev.sound && !ev.unlocked && <button className="btn small primary" onClick={() => void ev.unlock()}>Enable Sound</button>}
            <button className="icon-btn" onClick={ev.toggleSound} aria-label={ev.sound ? 'Mute notification sound' : 'Turn notification sound on'} title={ev.sound ? 'Sound on' : 'Sound off'}><Icon name={ev.sound ? 'sound' : 'mute'} /></button>
            <button className="icon-btn bell" onClick={() => setBell(true)} aria-label="Admin notifications"><Icon name="notifications" />{unread > 0 && <i>{unread > 9 ? '9+' : unread}</i>}</button>
          </>}
        </header>
        <div className="a-content" key={loc.pathname}>
          <Routes>
            <Route index element={allow('dashboard', <Dashboard />)} />
            <Route path="users" element={allow('users.view', <Users />)} />
            <Route path="games" element={allow('games.manage', <GamesList />)} />
            <Route path="games/:id" element={allow('games.manage', <GameEditor />)} />
            <Route path="skins" element={allow('games.manage', <Skins />)} />
            <Route path="patterns" element={allow('games.manage', <Patterns />)} />
            <Route path="banners" element={allow('content.manage', <Banners />)} />
            <Route path="notify" element={allow('content.manage', <Notify />)} />
            <Route path="support" element={allow('support.manage', <Tickets />)} />
            <Route path="legal" element={allow('content.manage', <Legal />)} />
            <Route path="settings" element={allow('settings.manage', <Settings />)} />
            <Route path="api" element={allow('api.manage', <ApiPage />)} />
            <Route path="reports" element={allow('reports.view', <Reports />)} />
            <Route path="logs" element={allow('logs.view', <Logs />)} />
            <Route path="roles" element={allow('roles.manage', <Roles />)} />
            <Route path="*" element={<ErrorState message="Page not found." />} />
          </Routes>
        </div>
      </div>
      {bell && <Modal title="Notification history" onClose={() => setBell(false)}>
        {unread > 0 && <Btn className="ghost small" onClick={async () => { await rpc('admin_review_event', { p_id: null }); await ev.load(); }}>Mark all reviewed</Btn>}
        {ev.events.length ? ev.events.map((e) => <div key={e.id} className={`card row between ${e.reviewed_at ? '' : 'fresh'}`}><div><b>{e.message}</b><small className="muted block">{e.type} · {e.ref} · {new Date(e.created_at).toLocaleString()}</small></div>
          {e.reviewed_at ? <span className="badge">Reviewed</span> : <Btn className="small primary" onClick={async () => { await rpc('admin_review_event', { p_id: e.id }); await ev.load(); }}>Reviewed</Btn>}</div>) : <Empty>No events yet.</Empty>}
      </Modal>}
    </div>
  );
}
