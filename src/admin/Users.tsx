import { useState } from 'react';
import { supabase, must, rpc, api } from '../lib/supabase';
import { useApp } from '../lib/app';
import { Btn, Loaded, Modal, Pager, Table, useLoad } from '../lib/ui';
import { Avatar } from '../layout/Shell';

const SIZE = 25;
export default function Users() {
  const [search, setSearch] = useState(''), [term, setTerm] = useState(''), [status, setStatus] = useState(''), [page, setPage] = useState(0);
  const [sel, setSel] = useState<string>();
  const q = useLoad(async () => {
    let x = supabase.from('profiles').select('*').order('created_at', { ascending: false }).range(page * SIZE, page * SIZE + SIZE - 1);
    const s = term.replace(/[^a-z0-9_]/gi, '').toLowerCase();
    if (s) x = x.or(`user_id.ilike.*${s}*,mobile.ilike.*${s}*`);
    if (status) x = x.eq('status', status);
    return must<any[]>(x);
  }, [term, status, page]);
  return (
    <div className="stack">
      <h1>User Management</h1>
      <form className="row wrap" onSubmit={(e) => { e.preventDefault(); setPage(0); setTerm(search); }}>
        <input className="grow" placeholder="Search by User ID or mobile number" aria-label="Search users" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select value={status} onChange={(e) => { setPage(0); setStatus(e.target.value); }} aria-label="Status"><option value="">All statuses</option><option value="active">Active</option><option value="suspended">Suspended</option></select>
        <button className="btn primary">Search</button>
      </form>
      <Loaded q={q}>{(rows) => <div className="card"><Table rows={rows} columns={[['user_id', 'User ID'], ['country_code', 'Code'], ['mobile', 'Mobile'], ['status', 'Status'], ['points', 'Points'], ['created_at', 'Registered']]}
        actions={(r) => <button className="btn small primary" onClick={() => setSel(r.id)}>View</button>} /><Pager page={page} setPage={setPage} count={rows.length} size={SIZE} /></div>}</Loaded>
      {sel && <UserDetail id={sel} onClose={() => { setSel(undefined); void q.reload(); }} />}
    </div>
  );
}

function UserDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { can, me, toast } = useApp();
  const [tab, setTab] = useState('history');
  const [temp, setTemp] = useState(''), [pts, setPts] = useState(''), [reason, setReason] = useState('');
  const q = useLoad(() => Promise.all([
    must<any>(supabase.from('profiles').select('*').eq('id', id).single()),
    must<any>(supabase.from('user_roles').select('role').eq('user_id', id).maybeSingle()),
  ]), [id]);
  const data = useLoad(() => {
    const table = tab === 'history' ? 'game_history' : tab === 'points' ? 'points_ledger' : 'activity_logs';
    const cols = tab === 'history' ? 'created_at,game_name,outcome,points_awarded,verified' : tab === 'points' ? 'created_at,delta,balance_after,kind,reason' : 'created_at,action,details';
    return must<any[]>(supabase.from(table).select(cols).eq('user_id', id).order('created_at', { ascending: false }).limit(50));
  }, [id, tab]);
  const refresh = async () => { await q.reload(); await data.reload(); };
  const self = me!.profile.id === id, superAdmin = me!.role === 'super_admin';
  return (
    <Modal title="User profile" onClose={onClose} wide>
      <Loaded q={q}>{([u, r]) => {
        const manageable = can('users.manage') && !self && (!r || superAdmin);
        return <div className="stack">
          <div className="row"><Avatar url={u.avatar_url} name={u.user_id} size={64} /><div><h3>{u.user_id} {r && <span className="badge">{r.role}</span>}</h3><div>{u.country_code} {u.mobile} {u.mobile_verified ? '(verified)' : '(not verified)'}</div>
            <small className="muted">Registered {new Date(u.created_at).toLocaleString()} · Last seen {u.last_seen_at ? new Date(u.last_seen_at).toLocaleString() : 'never'}</small></div></div>
          <div className="row wrap"><span className={`badge ${u.status === 'active' ? '' : 'warn'}`}>{u.status}</span><span className="badge">◆ {u.points} points</span></div>
          {manageable && <div className="row wrap">
            <Btn className={u.status === 'active' ? 'danger' : 'primary'} done="Account status updated." onClick={async () => { if (u.status === 'active' && !confirm(`Suspend ${u.user_id}?`)) return; await api('admin-api', { action: 'set_status', user_id: id, status: u.status === 'active' ? 'suspended' : 'active' }); await refresh(); }}>{u.status === 'active' ? 'Suspend account' : 'Activate account'}</Btn>
            <Btn className="ghost" onClick={async () => { if (!confirm(`Reset password for ${u.user_id}? Verify the person's identity first.`)) return; const x = await api('admin-api', { action: 'reset_password', user_id: id }); setTemp(x.temporary_password); }}>Reset password</Btn>
          </div>}
          {temp && <div className="ok-box">Temporary password (shown only once): <code>{temp}</code> <button className="btn small ghost" onClick={() => void navigator.clipboard.writeText(temp).then(() => toast('Copied.'))}>Copy</button><br />The user must set a new password at next login.</div>}
          {superAdmin && <label className="row">Admin role
            <select value={r?.role ?? ''} onChange={async (e) => { const role = e.target.value; if (!confirm(`Change role of ${u.user_id} to "${role || 'normal user'}"?`)) return; try { await rpc('admin_set_role', { p_user: id, p_role: role }); toast('Role updated.'); await refresh(); } catch (x) { toast((x as Error).message, 'error'); } }}>
              <option value="">Normal user</option><option value="support">Support Staff</option><option value="admin">Admin</option><option value="super_admin">Super Admin</option></select></label>}
          {can('points.manage') && <div className="row wrap"><input type="number" placeholder="+/- points" aria-label="Points amount" value={pts} onChange={(e) => setPts(e.target.value)} style={{ width: 130 }} /><input className="grow" placeholder="Reason (saved in audit log)" aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
            <Btn className="primary" onClick={async () => { const n = await rpc<number>('admin_adjust_points', { p_user: id, p_delta: Math.trunc(Number(pts)) || 0, p_reason: reason }); toast(`Applied ${n} points.`); setPts(''); setReason(''); await refresh(); }}>Adjust points</Btn></div>}
        </div>;
      }}</Loaded>
      <div className="chips">{[['history', 'Game history'], ['activity', 'Activity'], ['points', 'Points history']].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
      <Loaded q={data}>{(rows) => <Table rows={rows} />}</Loaded>
    </Modal>
  );
}
