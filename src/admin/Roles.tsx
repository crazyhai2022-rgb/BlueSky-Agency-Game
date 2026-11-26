import { supabase, must, rpc } from '../lib/supabase';
import { useState } from 'react';
import { Btn, Loaded, Table, useLoad } from '../lib/ui';
import { useApp } from '../lib/app';

const PERMS: [string, string][] = [['dashboard', 'View dashboard & admin alerts'], ['users.view', 'View users and their history'], ['users.manage', 'Suspend users, reset passwords'], ['points.manage', 'Adjust points'], ['games.manage', 'Games, skins, demo patterns'], ['content.manage', 'Banners, news, notifications, legal'], ['settings.manage', 'General settings'], ['support.manage', 'Support requests'], ['reports.view', 'Reports'], ['logs.view', 'Logs'], ['api.manage', 'API management']];

export default function Roles() {
  const { toast } = useApp();
  const q = useLoad(async () => {
    const [perms, staff] = await Promise.all([must<any[]>(supabase.from('role_permissions').select('*')), must<any[]>(supabase.from('user_roles').select('*'))]);
    const users = staff.length ? await must<any[]>(supabase.from('profiles').select('id,user_id,status').in('id', staff.map((s) => s.user_id))) : [];
    return { perms, staff: staff.map((s) => ({ ...s, ...users.find((u) => u.id === s.user_id), id: s.user_id })) };
  }, []);
  const [add, setAdd] = useState({ user: '', role: 'support' });
  return (
    <div className="stack"><h1>Admin Roles & Permissions</h1>
      <Loaded q={q}>{({ perms, staff }) => <>
        <div className="card table-wrap"><table className="perm"><thead><tr><th>Permission</th><th>Super Admin</th><th>Admin</th><th>Support Staff</th></tr></thead><tbody>{PERMS.map(([p, l]) => <tr key={p}><td>{l}</td><td>✓</td>{['admin', 'support'].map((role) => { const has = perms.some((x) => x.role === role && x.permission === p);
          return <td key={role}><input type="checkbox" className="switch" aria-label={`${role}: ${l}`} checked={has} onChange={async () => { try { await must(has ? supabase.from('role_permissions').delete().eq('role', role).eq('permission', p) : supabase.from('role_permissions').insert({ role, permission: p })); await q.reload(); } catch (e) { toast((e as Error).message, 'error'); } }} /></td>; })}</tr>)}</tbody></table></div>
        <div className="card stack"><h3>Staff members</h3>
          <Table rows={staff} columns={[['user_id', 'User ID'], ['role', 'Role'], ['status', 'Status']]} actions={(r) => <Btn className="small danger" done="Role removed." onClick={async () => { if (!confirm(`Remove admin access from ${r.user_id}?`)) return; await rpc('admin_set_role', { p_user: r.id, p_role: '' }); await q.reload(); }}>Remove</Btn>} />
          <div className="row wrap"><input placeholder="User ID (must be registered)" aria-label="User ID" value={add.user} onChange={(e) => setAdd({ ...add, user: e.target.value })} /><select value={add.role} aria-label="Role" onChange={(e) => setAdd({ ...add, role: e.target.value })}><option value="support">Support Staff</option><option value="admin">Admin</option><option value="super_admin">Super Admin</option></select>
            <Btn className="primary" done="Role assigned." onClick={async () => { const u = await must<any>(supabase.from('profiles').select('id').eq('user_id', add.user.trim().toLowerCase()).maybeSingle()); if (!u) throw new Error('User ID not found.'); await rpc('admin_set_role', { p_user: u.id, p_role: add.role }); setAdd({ ...add, user: '' }); await q.reload(); }}>Assign role</Btn></div></div>
      </>}</Loaded>
    </div>
  );
}
