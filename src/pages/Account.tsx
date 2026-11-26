import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { supabase, must, rpc } from '../lib/supabase';
import { useApp } from '../lib/app';
import { Btn, Empty, Loaded, Pager, RichText, Table, useLoad, timeAgo } from '../lib/ui';
import { uploadImage } from '../lib/upload';
import { Avatar } from '../layout/Shell';
import { safeLink } from '../layout/floating';
import { ChangePassword } from './Auth';

const SIZE = 20;
export function History() {
  const { me, t } = useApp();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'games';
  const [page, setPage] = useState(0);
  const uid = me!.profile.id;
  const q = useLoad(async () => {
    const table = tab === 'points' ? 'points_ledger' : tab === 'activity' ? 'activity_logs' : 'game_history';
    const cols = tab === 'points' ? 'id,created_at,delta,balance_after,reason' : tab === 'activity' ? 'id,created_at,action' : 'id,created_at,game_name,outcome,points_awarded,verified';
    return must<any[]>(supabase.from(table).select(cols).eq('user_id', uid).order('created_at', { ascending: false }).range(page * SIZE, page * SIZE + SIZE - 1));
  }, [tab, page, uid]);
  return (
    <div className="stack">
      <h1>{t('Game History')}</h1>
      <div className="chips">{[['games', 'Games'], ['points', 'Points'], ['activity', 'Activity']].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setPage(0); setParams({ tab: k }); }}>{l}</button>)}</div>
      <Loaded q={q}>{(rows) => <><Table rows={rows}
        columns={tab === 'points' ? [['created_at', 'Date'], ['delta', 'Change'], ['balance_after', 'Balance'], ['reason', 'Reason']] : tab === 'activity' ? [['created_at', 'Date'], ['action', 'Activity']] : [['created_at', 'Date'], ['game_name', 'Game'], ['outcome', 'Result'], ['points_awarded', 'Points'], ['verified', 'Server verified']]} />
        <Pager page={page} setPage={setPage} count={rows.length} size={SIZE} /></>}</Loaded>
    </div>
  );
}

export function Profile() {
  const { me, refreshMe, toast, logout, lang, setLang, t, can } = useApp();
  const p = me!.profile;
  const [busy, setBusy] = useState(false);
  return (
    <div className="stack narrow">
      <h1>{t('My Profile')}</h1>
      <div className="card profile-head">
        <Avatar url={p.avatar_url} name={p.user_id} size={84} />
        <div><h2>{p.user_id}</h2>
          <label className="btn ghost small">{busy ? 'Uploading…' : 'Change photo'}<input type="file" hidden accept="image/png,image/jpeg,image/webp" disabled={busy}
            onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setBusy(true);
              try { const url = await uploadImage(f, 'avatars', p.id); await must(supabase.from('profiles').update({ avatar_url: url }).eq('id', p.id)); await refreshMe(); toast('Photo updated.'); } catch (x) { toast((x as Error).message, 'error'); } finally { setBusy(false); } }} /></label></div>
      </div>
      <dl className="card details">
        <dt>User ID</dt><dd>{p.user_id}</dd>
        <dt>Mobile</dt><dd>{p.country_code} {p.mobile} {p.mobile_verified ? <span className="badge">Verified</span> : <span className="badge warn">Not verified</span>}</dd>
        <dt>Member since</dt><dd>{new Date(p.created_at).toLocaleDateString()}</dd>
        <dt>Account status</dt><dd><span className="badge">{p.status}</span></dd>
        <dt>{t('Points')}</dt><dd>{p.points}</dd>
        <dt>Language</dt><dd><select value={lang} onChange={(e) => setLang(e.target.value as 'en' | 'hi')}><option value="en">English</option><option value="hi">हिन्दी</option></select></dd>
      </dl>
      <div className="row wrap"><Link className="btn ghost" to="/history">{t('Game History')}</Link><Link className="btn ghost" to="/notifications">{t('Notifications')}</Link>{can('dashboard') && <Link className="btn ghost" to="/admin">{t('Admin Panel')}</Link>}<button className="btn ghost" onClick={() => void logout()}>{t('Logout')}</button></div>
      <div className="card"><h2>{t('Change password')}</h2><ChangePassword /></div>
    </div>
  );
}

export function Notifications() {
  const { me, refreshMe, t } = useApp();
  const uid = me!.profile.id;
  const q = useLoad(async () => {
    const [list, reads] = await Promise.all([
      must<any[]>(supabase.from('notifications').select('*').or(`user_id.eq.${uid},user_id.is.null`).gte('created_at', me!.profile.created_at).order('created_at', { ascending: false }).limit(50)),
      must<any[]>(supabase.from('notification_reads').select('notification_id').eq('user_id', uid)),
    ]);
    const read = new Set(reads.map((r) => r.notification_id));
    return list.map((n) => ({ ...n, fresh: !read.has(n.id) }));
  }, [uid]);
  useEffect(() => { if (q.data?.some((n) => n.fresh)) void rpc('mark_notifications_read').then(refreshMe).catch(() => undefined); }, [q.data, refreshMe]);
  return (
    <div className="stack narrow"><h1>{t('Notifications')}</h1>
      <Loaded q={q}>{(rows) => rows.length ? <>{rows.map((n) => <article key={n.id} className={`card ${n.fresh ? 'fresh' : ''}`}><b>{n.title}</b><p>{n.body}</p><small className="muted">{timeAgo(n.created_at)}</small></article>)}</> : <Empty>No notifications yet.</Empty>}</Loaded>
    </div>
  );
}

export function Support() {
  const { me, settings, toast, t } = useApp();
  const c = settings.contact;
  const q = useLoad(() => must<any[]>(supabase.from('support_tickets').select('*').eq('user_id', me!.profile.id).order('created_at', { ascending: false }).limit(30)), []);
  const [f, setF] = useState({ subject: '', message: '' });
  return (
    <div className="stack narrow"><h1>{t('Support')}</h1>
      <div className="card"><p>{c.contact_text}</p>
        <div className="row wrap">
          {c.telegram_enabled && safeLink(c.telegram_url) && <a className="btn ghost" href={c.telegram_url} target="_blank" rel="noopener noreferrer">Telegram</a>}
          {c.whatsapp_enabled && safeLink(c.whatsapp_url) && <a className="btn ghost" href={c.whatsapp_url} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
          {c.email && <a className="btn ghost" href={`mailto:${c.email}`}>{c.email}</a>}
          {c.phone && <a className="btn ghost" href={`tel:${c.phone}`}>{c.phone}</a>}
        </div></div>
      <form className="card fields" onSubmit={async (e) => { e.preventDefault();
        try { const ref = await rpc<string>('create_ticket', { p_subject: f.subject, p_message: f.message }); toast(`Request sent. Reference ${ref}`); setF({ subject: '', message: '' }); void q.reload(); } catch (x) { toast((x as Error).message, 'error'); } }}>
        <div className="field full"><label htmlFor="sub">Subject</label><input id="sub" required maxLength={120} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></div>
        <div className="field full"><label htmlFor="msg">Message</label><textarea id="msg" required rows={4} maxLength={2000} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></div>
        <button className="btn primary full">{t('Send')}</button>
      </form>
      <Loaded q={q}>{(rows) => <>{rows.map((r) => <article key={r.id} className="card"><div className="row between"><b>{r.subject}</b><span className="badge">{r.status.replace('_', ' ')}</span></div><p>{r.message}</p>{r.reply && <blockquote>Support: {r.reply}</blockquote>}<small className="muted">{r.ref} · {timeAgo(r.created_at)}</small></article>)}</>}</Loaded>
    </div>
  );
}

export function LegalPage() {
  const { slug = '' } = useParams();
  const q = useLoad(() => must<any>(supabase.from('legal_pages').select('*').eq('slug', slug).eq('published', true).maybeSingle()), [slug]);
  return (
    <div className="stack narrow">
      <Loaded q={q}>{(p) => p ? <article className="card"><h1>{p.title}</h1><small className="muted">Last updated {new Date(p.updated_at).toLocaleDateString()}</small><RichText text={p.content} /></article> : <Empty>This page is not available.</Empty>}</Loaded>
      <Link to="/">← Back</Link>
    </div>
  );
}

type InstallEvent = Event & { prompt: () => Promise<void> };
let installEvent: InstallEvent | null = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e as InstallEvent; window.dispatchEvent(new Event('bsg-installable')); });

export function GetApp() {
  const { settings: { app } } = useApp();
  const [can, setCan] = useState(!!installEvent);
  const [qr, setQr] = useState('');
  const url = safeLink(app.download_page_url) || safeLink(app.android_url) || `${location.origin}/get-app`;
  useEffect(() => { const h = () => setCan(true); window.addEventListener('bsg-installable', h); return () => window.removeEventListener('bsg-installable', h); }, []);
  useEffect(() => { void QRCode.toDataURL(url, { width: 360, margin: 2 }).then(setQr, () => setQr('')); }, [url]);
  if (!app.enabled) return <Empty>The app option is turned off.</Empty>;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return (
    <div className="stack narrow center">
      {app.icon_url && <img className="app-icon" src={app.icon_url} alt="" />}
      <h1>{app.name}</h1><p>{app.description}</p>
      {can ? <Btn className="primary big" onClick={async () => { await installEvent?.prompt(); installEvent = null; setCan(false); }}>Install web app</Btn>
        : <div className="card"><b>Add to your home screen</b><p className="muted">{ios ? 'In Safari, tap Share, then “Add to Home Screen”.' : 'Open your browser menu (⋮) and choose “Install app” or “Add to Home screen”.'}</p></div>}
      {safeLink(app.android_url) && <a className="btn ghost big" href={app.android_url} target="_blank" rel="noopener noreferrer">Download for Android</a>}
      <div className="card qr">{(app.qr_image_url || qr) && <img src={app.qr_image_url || qr} alt="QR code for the download page" />}<small className="muted">Scan to open: {url}</small></div>
    </div>
  );
}
