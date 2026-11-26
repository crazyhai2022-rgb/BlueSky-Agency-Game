import { useState } from 'react';
import { rpc } from '../lib/supabase';
import { useApp } from '../lib/app';
import { Btn, Loaded, Pager, Table, downloadFile, toCsv, useLoad } from '../lib/ui';

const SIZE = 50;
const day = (offset = 0) => { const d = new Date(Date.now() + offset * 86400_000); return d.toISOString().slice(0, 10); };

function Viewer({ title, kinds }: { title: string; kinds: [string, string][] }) {
  const { toast } = useApp();
  const [kind, setKind] = useState(kinds[0][0]), [from, setFrom] = useState(day(-30)), [to, setTo] = useState(day()), [page, setPage] = useState(0);
  const q = useLoad(() => rpc<any[]>('admin_report', { p_kind: kind, p_from: from, p_to: to, p_limit: SIZE, p_offset: page * SIZE }), [kind, from, to, page]);
  return (
    <div className="stack"><h1>{title}</h1>
      <div className="chips">{kinds.map(([k, l]) => <button key={k} className={kind === k ? 'on' : ''} onClick={() => { setKind(k); setPage(0); }}>{l}</button>)}</div>
      <div className="row wrap"><label className="row">From<input type="date" value={from} max={to} onChange={(e) => { if (e.target.value) { setFrom(e.target.value); setPage(0); } }} /></label><label className="row">To<input type="date" value={to} min={from} onChange={(e) => { if (e.target.value) { setTo(e.target.value); setPage(0); } }} /></label>
        <Btn className="primary" onClick={async () => { const rows = await rpc<any[]>('admin_report', { p_kind: kind, p_from: from, p_to: to, p_limit: 5000, p_offset: 0 }); if (!rows.length) { toast('Nothing to export.', 'error'); return; } downloadFile(`${kind}_${from}_${to}.csv`, toCsv(rows)); if (rows.length === 5000) toast('Export limited to 5000 rows. Use a smaller date range for the rest.'); }}>Export CSV</Btn></div>
      <Loaded q={q}>{(rows) => <div className="card"><Table rows={rows} /><Pager page={page} setPage={setPage} count={rows.length} size={SIZE} /></div>}</Loaded>
      <small className="muted">Dates use the database time zone (UTC).</small>
    </div>
  );
}
export const Reports = () => <Viewer title="Reports" kinds={[['registrations', 'User registrations'], ['activity', 'Game activity'], ['history', 'Game history'], ['points', 'Points activity'], ['admin', 'Admin activity'], ['errors', 'System errors']]} />;
export const Logs = () => <Viewer title="Logs" kinds={[['login_logs', 'Logins'], ['admin_logs', 'Admin actions'], ['activity_logs', 'User activity'], ['config_logs', 'Configuration changes'], ['api_logs', 'API requests'], ['error_logs', 'Errors']]} />;
