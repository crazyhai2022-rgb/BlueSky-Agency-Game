import { useState } from 'react';
import { supabase, must, rpc } from '../lib/supabase';
import { useApp } from '../lib/app';
import { Btn, Empty, Fields, Loaded, Modal, RichText, Table, useLoad, type Field } from '../lib/ui';

/** Simple create / edit / delete manager for a content table. */
function Manager({ table, title, fields, blank, order, preview }: { table: string; title: string; fields: Field[]; blank: Record<string, any>; order: string; preview: (r: any) => JSX.Element }) {
  const q = useLoad(() => must<any[]>(supabase.from(table).select('*').order(order, { ascending: order === 'sort' })), [table]);
  const [edit, setEdit] = useState<Record<string, any>>();
  return (
    <section className="stack">
      <div className="row between"><h2>{title}</h2><button className="btn primary" onClick={() => setEdit({ ...blank })}>+ Add</button></div>
      <Loaded q={q}>{(rows) => rows.length ? <>{rows.map((r) => <div key={r.id} className="card row between wrap">{preview(r)}<div className="row"><span className={`badge ${r.active ? '' : 'warn'}`}>{r.active ? 'On' : 'Off'}</span>
        <Btn className="small ghost" onClick={async () => { await must(supabase.from(table).update({ active: !r.active }).eq('id', r.id)); await q.reload(); }}>{r.active ? 'Turn off' : 'Turn on'}</Btn>
        <button className="btn small primary" onClick={() => setEdit(r)}>Edit</button>
        <Btn className="small danger" onClick={async () => { if (!confirm('Delete this item?')) return; await must(supabase.from(table).delete().eq('id', r.id)); await q.reload(); }}>Delete</Btn></div></div>)}</> : <Empty>Nothing added yet.</Empty>}</Loaded>
      {edit && <Modal title={title} onClose={() => setEdit(undefined)}><Fields fields={fields} value={edit} onChange={setEdit} />
        <Btn className="primary" done="Saved." onClick={async () => { const row: Record<string, any> = {}; Object.keys(blank).forEach((k) => (row[k] = edit[k] === '' && /_url$/.test(k) ? null : edit[k]));
          await must(edit.id ? supabase.from(table).update(row).eq('id', edit.id) : supabase.from(table).insert(row)); setEdit(undefined); await q.reload(); }}>Save</Btn></Modal>}
    </section>
  );
}
export function Banners() {
  return (
    <div className="stack"><h1>Banners & Announcements</h1>
      <Manager table="banners" title="Homepage banners" order="sort" blank={{ title: '', subtitle: '', image_url: '', link_url: '', sort: 0, active: true }}
        fields={[{ key: 'title', label: 'Title' }, { key: 'subtitle', label: 'Subtitle' }, { key: 'image_url', label: 'Banner image', type: 'image' }, { key: 'link_url', label: 'Link', placeholder: '/game/spin or https://…' }, { key: 'sort', label: 'Order (small first)', type: 'number' }, { key: 'active', label: 'Active', type: 'bool' }]}
        preview={(r) => <div className="row">{r.image_url && <img className="mini wide" src={r.image_url} alt="" />}<div><b>{r.title || '(no title)'}</b><small className="muted block">Order {r.sort} · {r.link_url || 'no link'}</small></div></div>} />
      <Manager table="announcements" title="Announcements" order="created_at" blank={{ title: '', body: '', active: true }}
        fields={[{ key: 'title', label: 'Title' }, { key: 'body', label: 'Message', type: 'textarea' }, { key: 'active', label: 'Active', type: 'bool' }]} preview={(r) => <div><b>{r.title}</b><small className="muted block">{r.body}</small></div>} />
    </div>
  );
}

export function Notify() {
  const [f, setF] = useState<Record<string, any>>({ to: '', title: '', body: '' });
  const q = useLoad(() => must<any[]>(supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50)), []);
  return (
    <div className="stack"><h1>User Notifications</h1>
      <div className="card"><Fields value={f} onChange={setF} fields={[{ key: 'to', label: 'Send to (User ID)', help: 'Leave empty to send to everyone.' }, { key: 'title', label: 'Title' }, { key: 'body', label: 'Message', type: 'textarea' }]} />
        <Btn className="primary" done="Notification sent." onClick={async () => { let user_id = null;
          if (f.to.trim()) { const u = await must<any>(supabase.from('profiles').select('id').eq('user_id', f.to.trim().toLowerCase()).maybeSingle()); if (!u) throw new Error('User ID not found.'); user_id = u.id; }
          if (!f.title.trim()) throw new Error('Enter a title.');
          await must(supabase.from('notifications').insert({ user_id, title: f.title.trim(), body: f.body })); setF({ to: '', title: '', body: '' }); await q.reload(); }}>Send notification</Btn></div>
      <Loaded q={q}>{(rows) => <div className="card"><Table rows={rows.map((r) => ({ ...r, audience: r.user_id ? 'One user' : 'Everyone' }))} columns={[['created_at', 'Sent'], ['audience', 'Audience'], ['title', 'Title'], ['body', 'Message']]}
        actions={(r) => <Btn className="small danger" onClick={async () => { if (!confirm('Delete this notification?')) return; await must(supabase.from('notifications').delete().eq('id', r.id)); await q.reload(); }}>Delete</Btn>} /></div>}</Loaded>
    </div>
  );
}

export function Tickets() {
  const [status, setStatus] = useState('open');
  const q = useLoad(async () => {
    let x = supabase.from('support_tickets').select('*').order('created_at', { ascending: false }).limit(100);
    if (status) x = x.eq('status', status);
    const list = await must<any[]>(x);
    const ids = [...new Set(list.map((t) => t.user_id).filter(Boolean))];
    const users = ids.length ? await must<any[]>(supabase.from('profiles').select('id,user_id,country_code,mobile').in('id', ids)) : [];
    return list.map((t) => ({ ...t, user: users.find((u) => u.id === t.user_id) }));
  }, [status]);
  return (
    <div className="stack"><h1>Support Requests</h1>
      <div className="chips">{[['open', 'Open'], ['in_progress', 'In progress'], ['closed', 'Closed'], ['', 'All']].map(([k, l]) => <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{l}</button>)}</div>
      <Loaded q={q}>{(rows) => rows.length ? <>{rows.map((t) => <Ticket key={t.id} t={t} reload={q.reload} />)}</> : <Empty>No requests here.</Empty>}</Loaded>
    </div>
  );
}
function Ticket({ t, reload }: { t: any; reload: () => Promise<void> }) {
  const [reply, setReply] = useState(t.reply ?? ''), [status, setStatus] = useState(t.status);
  return (
    <article className="card stack small">
      <div className="row between wrap"><b>{t.subject}</b><small>{t.ref} · {new Date(t.created_at).toLocaleString()}</small></div>
      <small className="muted">{t.user ? `${t.user.user_id} · ${t.user.country_code} ${t.user.mobile}` : 'Guest'}{t.contact && ` · contact given: ${t.contact}`}</small>
      <p>{t.message}</p>
      {t.kind === 'password_reset' && <p className="error-box">Password reset: confirm the person owns the registered mobile number before resetting from User Management.</p>}
      <textarea rows={2} maxLength={2000} placeholder="Reply (the user sees this on their Support page)" aria-label="Reply" value={reply} onChange={(e) => setReply(e.target.value)} />
      <div className="row"><select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="open">Open</option><option value="in_progress">In progress</option><option value="closed">Closed</option></select>
        <Btn className="primary" done="Saved." onClick={async () => { await must(supabase.from('support_tickets').update({ reply: reply || null, status }).eq('id', t.id)); await reload(); }}>Save</Btn></div>
    </article>
  );
}

export function Legal() {
  const { toast } = useApp();
  const q = useLoad(() => Promise.all([must<any[]>(supabase.from('legal_pages').select('*').order('slug')), must<any[]>(supabase.from('legal_drafts').select('*'))]), []);
  const [slug, setSlug] = useState('privacy');
  const [f, setF] = useState<Record<string, any>>();
  const [preview, setPreview] = useState(false);
  const [add, setAdd] = useState('');
  return (
    <div className="stack"><h1>Legal Pages</h1>
      <p className="error-box">The starter text is a draft. It does not guarantee legal compliance. Fill in your real business details and get it reviewed.</p>
      <Loaded q={q}>{([pages, drafts]) => {
        const page = pages.find((p) => p.slug === slug) ?? pages[0];
        const base = drafts.find((d) => d.slug === page?.slug) ?? page;
        const val = f && f.slug === page.slug ? f : { slug: page.slug, title: base.title, content: base.content };
        const save = async () => { await must(supabase.from('legal_drafts').upsert({ slug: val.slug, title: val.title, content: val.content, updated_at: new Date().toISOString() })); };
        return <>
          <div className="chips">{pages.map((p) => <button key={p.slug} className={p.slug === page.slug ? 'on' : ''} onClick={() => { setSlug(p.slug); setF(undefined); }}>{p.title}</button>)}</div>
          <div className="card stack">
            <small className="muted">/page/{page.slug} · {page.published ? 'Published' : 'Not published'} · last modified {new Date(page.updated_at).toLocaleString()}</small>
            <Fields value={val} onChange={setF} fields={[{ key: 'title', label: 'Page title' }, { key: 'content', label: 'Content (## heading, - bullet, > note)', type: 'textarea' }]} />
            <div className="row wrap">
              <Btn className="ghost" done="Draft saved." onClick={async () => { await save(); await q.reload(); }}>Save draft</Btn>
              <button className="btn ghost" onClick={() => setPreview(true)}>Preview</button>
              <Btn className="primary" done="Page published." onClick={async () => { await save(); await rpc('admin_publish_legal', { p_slug: val.slug }); await q.reload(); }}>Publish</Btn>
              {page.published && <Btn className="danger" done="Page hidden." onClick={async () => { await must(supabase.from('legal_pages').update({ published: false }).eq('slug', page.slug)); await q.reload(); }}>Unpublish</Btn>}
            </div>
          </div>
          <div className="row"><input placeholder="New page title" aria-label="New page title" value={add} onChange={(e) => setAdd(e.target.value)} /><Btn className="ghost" onClick={async () => {
            const s = add.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40); if (s.length < 2) { toast('Enter an English title.', 'error'); return; }
            await must(supabase.from('legal_pages').insert({ slug: s, title: add.trim() })); await must(supabase.from('legal_drafts').insert({ slug: s, title: add.trim(), content: '' })); setAdd(''); setSlug(s); setF(undefined); await q.reload(); }}>Add page</Btn></div>
          {preview && <Modal title="Preview" onClose={() => setPreview(false)} wide><h1>{val.title}</h1><RichText text={val.content} /></Modal>}
        </>;
      }}</Loaded>
    </div>
  );
}
