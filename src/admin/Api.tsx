import { useState } from 'react';
import { supabase, must, api } from '../lib/supabase';
import { Btn, Empty, Fields, Loaded, Modal, Table, useLoad, type Field } from '../lib/ui';

const BLANK = { name: '', provider: '', purpose: 'other', base_url: '', docs_url: '', method: 'GET', auth_header: 'Authorization', auth_prefix: 'Bearer ', body_template: '', enabled: false };
const FIELDS: Field[] = [
  { key: 'name', label: 'Name' }, { key: 'provider', label: 'Provider name' }, { key: 'purpose', label: 'Purpose', type: 'select', options: [['sms', 'SMS / OTP'], ['content', 'Game content'], ['notification', 'Notifications'], ['auth', 'Authentication'], ['other', 'Other']] },
  { key: 'base_url', label: 'API base URL', placeholder: 'https://…', help: 'SMS: you may use {{mobile}} (with country code), {{number}} and {{otp}}.' }, { key: 'docs_url', label: 'Documentation link' },
  { key: 'method', label: 'Request method', type: 'select', options: [['GET', 'GET'], ['POST', 'POST']] }, { key: 'auth_header', label: 'Key header name' }, { key: 'auth_prefix', label: 'Key prefix', help: '"Bearer " or empty' },
  { key: 'body_template', label: 'POST body template (JSON or form)', type: 'textarea', placeholder: '{"to":"{{mobile}}","message":"Your OTP is {{otp}}"}' }, { key: 'enabled', label: 'Enabled', type: 'bool' },
];

export default function ApiPage() {
  const q = useLoad(() => {
    const since = new Date(Date.now() - 7 * 86400_000).toISOString();
    return Promise.all([must<any[]>(supabase.from('api_configs').select('*').order('created_at')), must<any[]>(supabase.from('api_logs').select('*').gte('created_at', since).order('created_at', { ascending: false }).limit(500))]);
  }, []);
  const [edit, setEdit] = useState<Record<string, any>>();
  const [key, setKey] = useState<{ id: string; value: string }>();
  return (
    <div className="stack">
      <div className="row between"><h1>API Management</h1><button className="btn primary" onClick={() => setEdit({ ...BLANK })}>+ Add API</button></div>
      <p className="muted">Only for legitimate services such as SMS, content or notifications. Betting, gambling or payout providers are not supported. Keys are encrypted in Supabase Vault and never shown again.</p>
      <Loaded q={q}>{([list, logs]) => <>
        {list.length ? list.map((c) => { const mine = logs.filter((l) => l.config_id === c.id); return (
          <div key={c.id} className="card stack small">
            <div className="row between wrap"><div><b>{c.name}</b> <small className="muted">{c.provider} · {c.purpose}</small><small className="muted block mono">{c.base_url}</small></div><span className={`badge ${c.enabled ? '' : 'warn'}`}>{c.enabled ? 'Enabled' : 'Disabled'}</span></div>
            <small>Key: {c.key_last4 ? `•••••••• ${c.key_last4}` : 'not saved'} · Status: {c.last_status ?? 'not tested'}{c.last_checked_at && ` (${new Date(c.last_checked_at).toLocaleString()})`}</small>
            <small>Last 7 days: {mine.length} requests, {mine.filter((l) => !l.ok).length} errors{mine.length ? `, average ${Math.round(mine.reduce((a, l) => a + (l.duration_ms || 0), 0) / mine.length)} ms` : ''}</small>
            <div className="row wrap">
              <button className="btn small primary" onClick={() => setEdit(c)}>Edit</button>
              <button className="btn small ghost" onClick={() => setKey({ id: c.id, value: '' })}>{c.key_last4 ? 'Rotate key' : 'Save key'}</button>
              <Btn className="small ghost" done="Test finished. See status." onClick={async () => { await api('admin-api', { action: 'api_test', config_id: c.id }); await q.reload(); }}>Test connection</Btn>
              <Btn className="small ghost" onClick={async () => { await must(supabase.from('api_configs').update({ enabled: !c.enabled }).eq('id', c.id)); await q.reload(); }}>{c.enabled ? 'Disable' : 'Enable'}</Btn>
              {c.docs_url && <a className="btn small ghost" href={c.docs_url} target="_blank" rel="noopener noreferrer">Docs</a>}
              <Btn className="small danger" onClick={async () => { if (!confirm(`Delete "${c.name}" and its logs?`)) return; await must(supabase.from('api_configs').delete().eq('id', c.id)); await q.reload(); }}>Delete</Btn>
            </div>
          </div>); }) : <Empty>No APIs configured.</Empty>}
        <div className="card"><h3>Request and error logs (7 days)</h3><Table rows={logs.slice(0, 50).map((l) => ({ ...l, api: list.find((c) => c.id === l.config_id)?.name }))} columns={[['created_at', 'Time'], ['api', 'API'], ['action', 'Action'], ['status', 'HTTP'], ['ok', 'OK'], ['duration_ms', 'ms'], ['error', 'Error']]} /></div>
      </>}</Loaded>
      {edit && <Modal title={edit.id ? 'Edit API' : 'Add API'} onClose={() => setEdit(undefined)} wide><Fields fields={FIELDS} value={edit} onChange={setEdit} />
        <Btn className="primary" done="Saved." onClick={async () => { const row: Record<string, any> = {}; Object.keys(BLANK).forEach((k) => (row[k] = edit[k] === '' && ['docs_url', 'body_template'].includes(k) ? null : edit[k]));
          await must(edit.id ? supabase.from('api_configs').update(row).eq('id', edit.id) : supabase.from('api_configs').insert(row)); setEdit(undefined); await q.reload(); }}>Save</Btn></Modal>}
      {key && <Modal title="Save API key" onClose={() => setKey(undefined)}><p className="muted">The new key replaces the old one. It cannot be viewed after saving.</p>
        <input type="password" autoComplete="off" aria-label="API key" placeholder="Paste the key" value={key.value} onChange={(e) => setKey({ ...key, value: e.target.value })} />
        <Btn className="primary" done="Key saved." onClick={async () => { await api('admin-api', { action: 'api_save_secret', config_id: key.id, secret: key.value }); setKey(undefined); await q.reload(); }}>Save key</Btn></Modal>}
    </div>
  );
}
