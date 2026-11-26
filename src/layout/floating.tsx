import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useApp, store } from '../lib/app';

export const safeLink = (u: string) => (/^https:\/\//i.test(u) ? u : '');

export function SupportButtons() {
  const { settings: { contact: c } } = useApp();
  const { pathname } = useLocation();
  if (pathname.startsWith('/game/')) return null; // keep game controls clear
  const items = [
    c.telegram_enabled && safeLink(c.telegram_url) && { href: c.telegram_url, cls: 'tg', label: 'Telegram', d: 'M21 4L3 11l5 2 2 6 3-4 5 4zM8 13l9-6-7 8' },
    c.whatsapp_enabled && safeLink(c.whatsapp_url) && { href: c.whatsapp_url, cls: 'wa', label: 'WhatsApp', d: 'M4 20l1.5-4.5A8 8 0 1 1 8.5 18.5zM9 9c0 4 3 6 6 6l1-1.5-2-1-1 1c-1.5-.5-2.5-1.5-3-3l1-1-1-2z' },
  ].filter(Boolean) as { href: string; cls: string; label: string; d: string }[];
  if (!items.length) return null;
  return (
    <div className={`floating ${c.position === 'left' ? 'left' : ''} ${c.show_mobile ? '' : 'hide-mobile'} ${c.show_desktop ? '' : 'hide-desktop'}`}>
      {items.map((x) => <a key={x.cls} className={x.cls} href={x.href} target="_blank" rel="noopener noreferrer" title={`${c.support_text} (${x.label})`} aria-label={`${c.support_text}: ${x.label}`}>
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round"><path d={x.d} /></svg></a>)}
    </div>
  );
}

/** App promotion popup with a cooldown and a hard cap on how many times one device sees it. */
export function AppPopup() {
  const { settings: { app } } = useApp();
  const { pathname } = useLocation();
  const [show, setShow] = useState(false);
  const blocked = pathname.startsWith('/game/') || pathname === '/get-app';
  useEffect(() => {
    if (!app.enabled || !app.popup_enabled || window.matchMedia('(display-mode: standalone)').matches) return;
    const seen = JSON.parse(store.get('bsg-popup') || '{"n":0,"at":0}') as { n: number; at: number };
    const cooldown = Math.max(1, Number(app.interval_hours) || 72) * 3600_000;
    if (seen.n >= Math.max(0, Number(app.max_shows) || 0) || Date.now() - seen.at < cooldown) return;
    const id = setTimeout(() => { setShow(true); store.set('bsg-popup', JSON.stringify({ n: seen.n + 1, at: Date.now() })); }, Math.max(5, Number(app.delay_seconds) || 30) * 1000);
    return () => clearTimeout(id);
  }, [app]);
  if (!show || blocked || !app.popup_enabled) return null;
  return (
    <div className={`app-popup ${app.popup_style}`} role="dialog" aria-label={app.popup_title}>
      <div className="card">
        {app.icon_url && <img src={app.icon_url} alt="" />}
        <div className="grow"><b>{app.popup_title}</b><p>{app.popup_message}</p>
          <div className="row"><Link className="btn primary small" to="/get-app" onClick={() => setShow(false)}>{app.download_label}</Link><button className="btn ghost small" onClick={() => setShow(false)}>{app.dismiss_label}</button></div>
        </div>
      </div>
    </div>
  );
}
