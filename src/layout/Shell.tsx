import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { Icon } from './icons';
import { SupportButtons, AppPopup } from './floating';

export function Avatar({ url, name, size = 34 }: { url?: string | null; name: string; size?: number }) {
  return url ? <img className="avatar" src={url} alt="" width={size} height={size} /> : <span className="avatar" style={{ width: size, height: size }}>{name.slice(0, 1).toUpperCase()}</span>;
}

export function Shell({ children }: { children: ReactNode }) {
  const { settings, me, t, lang, setLang, logout, mode, toggleMode, can } = useApp();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const loc = useLocation(), nav = useNavigate();
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [loc.pathname, loc.search]);
  const here = loc.pathname + loc.search;
  const b = settings.branding, p = me!.profile;
  const search = (e: React.FormEvent) => { e.preventDefault(); nav(`/lobby?q=${encodeURIComponent(q.trim())}`); };
  const searchBox = (cls: string) => (
    <form className={`search ${cls}`} onSubmit={search} role="search"><Icon name="search" size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search games')} aria-label={t('Search games')} /></form>
  );
  return (
    <div className="shell">
      <header className="topbar">
        <button className="icon-btn only-mobile" onClick={() => setOpen(true)} aria-label="Open menu"><Icon name="menu" /></button>
        <Link to="/" className="brand"><span className="logo-chip">{b.logo_url && <img src={b.logo_url} alt={b.site_name} />}</span><strong className="brand-name">{b.site_name}</strong></Link>
        {searchBox('only-desktop')}
        <div className="top-actions">
          {settings.app.enabled && <Link to="/get-app" className="btn primary small get-app"><Icon name="app" size={16} /><span>{t('Get App')}</span></Link>}
          <select className="lang only-desktop" value={lang} onChange={(e) => setLang(e.target.value as 'en' | 'hi')} aria-label="Language"><option value="en">EN</option><option value="hi">हिं</option></select>
          {settings.points.enabled && <Link to="/history?tab=points" className="points" title={settings.points.notice}>◆ {p.points.toLocaleString()}</Link>}
          <Link to="/notifications" className="icon-btn bell" aria-label={t('Notifications')}><Icon name="notifications" />{me!.unread > 0 && <i>{me!.unread > 9 ? '9+' : me!.unread}</i>}</Link>
          <Link to="/profile" aria-label={t('Profile')}><Avatar url={p.avatar_url} name={p.user_id} /></Link>
        </div>
      </header>
      {open && <div className="drawer-shade" onClick={() => setOpen(false)} />}
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="side-user"><Avatar url={p.avatar_url} name={p.user_id} size={42} /><div><b>{p.user_id}</b><small className="muted">{p.country_code} {p.mobile}</small></div></div>
        {searchBox('only-mobile')}
        <nav>
          {settings.menu.items.filter((m) => m.visible).map((m) => (
            <Link key={m.key} to={m.path} className={here === m.path ? 'active' : ''}><Icon name={m.key} />{lang === 'hi' && m.label_hi ? m.label_hi : m.label}</Link>
          ))}
          {settings.app.enabled && <Link to="/get-app"><Icon name="app" />{t('Get App')}</Link>}
          {can('dashboard') && <Link to="/admin"><Icon name="admin" />{t('Admin Panel')}</Link>}
          <button onClick={() => void logout()}><Icon name="logout" />{t('Logout')}</button>
        </nav>
        <div className="side-tools">
          <select value={lang} onChange={(e) => setLang(e.target.value as 'en' | 'hi')} aria-label="Language"><option value="en">English</option><option value="hi">हिन्दी</option></select>
          {settings.appearance.allow_mode_toggle && <button className="icon-btn" onClick={toggleMode} aria-label="Toggle light or dark mode"><Icon name={mode === 'dark' ? 'sun' : 'moon'} /></button>}
        </div>
      </aside>
      <main className="content">
        {children}
        <footer className="footer">
          <div><Link to="/page/about">About</Link><Link to="/page/contact">Contact</Link><Link to="/page/privacy">Privacy</Link><Link to="/page/terms">Terms</Link><Link to="/page/disclaimer">Disclaimer</Link><Link to="/page/free-play">Free Play</Link><Link to="/page/refund">Refunds</Link></div>
          <small>{b.footer_text}</small>
          {settings.points.enabled && <small>{settings.points.notice}</small>}
        </footer>
      </main>
      <nav className="bottom-nav">
        {[['/', 'home', 'Home'], ['/lobby', 'lobby', 'Lobby'], ['/live', 'live', 'Live'], ['/history', 'history', 'History'], ['/profile', 'profile', 'Profile']].map(([to, icon, label]) => (
          <Link key={to} to={to} className={loc.pathname === to ? 'active' : ''}><Icon name={icon} /><span>{t(label)}</span></Link>
        ))}
      </nav>
      <SupportButtons />
      <AppPopup />
    </div>
  );
}
