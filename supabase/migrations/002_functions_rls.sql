-- 002: business logic, Row Level Security and grants.

---------------- helpers ----------------
create or replace function private.is_active() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists(select 1 from public.profiles where id = auth.uid() and status = 'active') $$;

create or replace function private.my_role() returns text
language sql stable security definer set search_path = '' as
$$ select r.role from public.user_roles r join public.profiles p on p.id = r.user_id
   where r.user_id = auth.uid() and p.status = 'active' $$;

create or replace function private.has_perm(p text) returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce(private.my_role() = 'super_admin'
     or exists(select 1 from public.role_permissions rp where rp.role = private.my_role() and rp.permission = p), false) $$;

create or replace function private.require_perm(p text) returns void
language plpgsql stable security definer set search_path = '' as
$$ begin if not private.has_perm(p) then raise exception 'Not allowed' using errcode = '42501'; end if; end $$;

create or replace function private.require_active() returns uuid
language plpgsql stable security definer set search_path = '' as
$$ begin if not private.is_active() then raise exception 'Account is not active' using errcode = '42501'; end if; return auth.uid(); end $$;

create or replace function private.setting(p_key text) returns jsonb
language sql stable security definer set search_path = '' as
$$ select coalesce((select value from public.site_settings where key = p_key), '{}'::jsonb) $$;

create or replace function private.admin_log(p_action text, p_target text, p_details jsonb default '{}') returns void
language sql security definer set search_path = '' as
$$ insert into public.admin_logs(actor, action, target, details) values (auth.uid(), p_action, p_target, p_details) $$;

-- Single place where points change. Game rewards respect the daily cap.
create or replace function private.add_points(p_user uuid, p_delta int, p_kind text, p_reason text, p_admin uuid default null)
returns int language plpgsql security definer set search_path = '' as $$
declare cfg jsonb := private.setting('points'); d int := p_delta; bal int; earned int;
begin
  if p_kind <> 'admin' and not coalesce((cfg->>'enabled')::boolean, false) then return 0; end if;
  select points into bal from public.profiles where id = p_user for update;
  if bal is null then return 0; end if;
  if p_kind = 'game' then
    select coalesce(sum(delta),0) into earned from public.points_ledger
      where user_id = p_user and kind = 'game' and created_at >= date_trunc('day', now());
    d := least(d, greatest(coalesce((cfg->>'daily_game_cap')::int, 100) - earned, 0));
  end if;
  d := greatest(d, -bal);
  if d = 0 then return 0; end if;
  update public.profiles set points = bal + d where id = p_user;
  insert into public.points_ledger(user_id, delta, balance_after, kind, reason, admin_id)
    values (p_user, d, bal + d, p_kind, p_reason, p_admin);
  return d;
end $$;

---------------- live rounds (commit - reveal) ----------------
create or replace function private.hmac_int(p_h bytea, p_off int) returns bigint
language sql immutable set search_path = '' as $$
  select (get_byte(p_h,p_off)::bigint<<40) + (get_byte(p_h,p_off+1)::bigint<<32) + (get_byte(p_h,p_off+2)::bigint<<24)
       + (get_byte(p_h,p_off+3)::bigint<<16) + (get_byte(p_h,p_off+4)::bigint<<8) + get_byte(p_h,p_off+5)::bigint $$;

create or replace function private.compute_result(p_engine text, p_seed text, p_round bigint, p_config jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare h bytea := extensions.hmac(convert_to('round:' || p_round, 'UTF8'), convert_to(p_seed,'UTF8'), 'sha256');
  segs jsonb; i int; d int; t int;
begin
  if p_engine = 'spin' then
    segs := p_config->'segments';
    i := (private.hmac_int(h,0) % jsonb_array_length(segs))::int;
    return jsonb_build_object('index', i, 'value', segs->>i);
  end if;
  d := (private.hmac_int(h,0) % 52)::int; t := (private.hmac_int(h,6) % 52)::int;
  return jsonb_build_object('dragon', d, 'tiger', t, 'winner',
    case when d % 13 > t % 13 then 'dragon' when d % 13 < t % 13 then 'tiger' else 'tie' end);
end $$;

create or replace function private.publish_due(p_game uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r record; pk record; res jsonb; won boolean; pts int; cfg jsonb := private.setting('points'); g public.games;
begin
  select * into g from public.games where id = p_game;
  for r in select gr.*, s.seed from public.game_rounds gr join private.round_seeds s on s.round_id = gr.id
           where gr.game_id = p_game and gr.published_at is null and gr.ends_at <= clock_timestamp()
           order by gr.round_no for update of gr
  loop
    res := private.compute_result(g.engine, r.seed, r.round_no, r.config);
    update public.game_rounds set result = res, server_seed = r.seed, published_at = clock_timestamp() where id = r.id;
    for pk in select * from public.round_picks where round_id = r.id loop
      won := pk.pick = case when g.engine = 'spin' then res->>'value' else res->>'winner' end;
      pts := private.add_points(pk.user_id,
        coalesce((cfg->>'play_reward')::int,1) + case when won then coalesce((cfg->>'win_reward')::int,5) else 0 end,
        'game', g.name || ' round ' || r.round_no);
      insert into public.game_history(user_id, game_id, game_name, round_id, outcome, details, verified, points_awarded)
        values (pk.user_id, g.id, g.name, r.id, case when won then 'win' else 'loss' end,
                jsonb_build_object('pick', pk.pick, 'result', res, 'round_no', r.round_no), true, pts);
    end loop;
  end loop;
end $$;

create or replace function public.live_state(p_slug text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_active(); g public.games; cur public.game_rounds; dur int; lck int;
  st timestamptz; seed text; rc jsonb; segs jsonb; tnow timestamptz;
begin
  select * into g from public.games where slug = p_slug and visible and status = 'active' and engine in ('spin','dragon_tiger');
  if g.id is null then raise exception 'This game is not available right now'; end if;
  perform pg_advisory_xact_lock(hashtextextended(g.id::text, 7));
  perform private.publish_due(g.id);
  tnow := clock_timestamp();
  select * into cur from public.game_rounds where game_id = g.id order by round_no desc limit 1;
  if cur.id is null or cur.ends_at <= tnow then
    dur := greatest(15, least(300, coalesce(nullif(g.config->>'round_seconds','')::int, 30)));
    lck := greatest(3, least(dur - 5, coalesce(nullif(g.config->>'lock_seconds','')::int, 5)));
    rc := jsonb_build_object('lock_seconds', lck);
    if g.engine = 'spin' then
      segs := g.config->'segments';
      if segs is null or jsonb_typeof(segs) <> 'array' or jsonb_array_length(segs) not between 2 and 36 then
        segs := '["0","1","2","3","4","5","6","7","8","9"]'::jsonb;
      end if;
      select jsonb_agg(v #>> '{}') into segs from jsonb_array_elements(segs) v;
      rc := rc || jsonb_build_object('segments', segs);
    end if;
    st := to_timestamp(floor(extract(epoch from tnow) / dur) * dur);
    if cur.id is not null and st < cur.ends_at then st := cur.ends_at; end if;
    seed := encode(extensions.gen_random_bytes(32), 'hex');
    insert into public.game_rounds(game_id, round_no, starts_at, ends_at, config, seed_hash)
      values (g.id, coalesce(cur.round_no,0) + 1, st, st + make_interval(secs => dur), rc,
              encode(extensions.digest(convert_to(seed,'UTF8'),'sha256'),'hex'))
      returning * into cur;
    insert into private.round_seeds values (cur.id, seed);
  end if;
  return jsonb_build_object(
    'server_now', clock_timestamp(),
    'current', to_jsonb(cur) - 'result' - 'server_seed',
    'my_pick', (select pick from public.round_picks where round_id = cur.id and user_id = uid),
    'history', coalesce((select jsonb_agg(h) from (
        select id, round_no, ends_at, config, seed_hash, server_seed, result from public.game_rounds
        where game_id = g.id and published_at is not null order by round_no desc limit 20) h), '[]'::jsonb));
end $$;

-- A free guess. Nothing is staked or deducted.
create or replace function public.make_pick(p_round bigint, p_pick text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_active(); r public.game_rounds; g public.games;
begin
  select * into r from public.game_rounds where id = p_round;
  if r.id is null then raise exception 'Round not found'; end if;
  select * into g from public.games where id = r.game_id and visible and status = 'active';
  if g.id is null then raise exception 'This game is not available right now'; end if;
  if clock_timestamp() >= r.ends_at - make_interval(secs => (r.config->>'lock_seconds')::int) then
    raise exception 'Picks are closed for this round'; end if;
  if (g.engine = 'spin' and not (r.config->'segments') ? p_pick)
     or (g.engine = 'dragon_tiger' and p_pick not in ('dragon','tiger','tie')) then raise exception 'Invalid pick'; end if;
  insert into public.round_picks(round_id, user_id, pick) values (p_round, uid, p_pick)
    on conflict (round_id, user_id) do update set pick = excluded.pick, created_at = now();
end $$;

---------------- Teen Patti (social, no chips, no pot) ----------------
-- card = 0..51 ; rank = card % 13 (0 = Ace) ; suit = card / 13
create or replace function private.tp_score(a int, b int, c int) returns int[]
language plpgsql immutable set search_path = '' as $$
declare v int[]; flush boolean; seq int := 0;
begin
  select array_agg(x order by x desc) into v from (select case when k % 13 = 0 then 14 else k % 13 + 1 end x from unnest(array[a,b,c]) k) q;
  flush := a/13 = b/13 and b/13 = c/13;
  if v[1] = v[3] then return array[6, v[1], 0, 0]; end if;
  if v = array[14,13,12] then seq := 15; elsif v = array[14,3,2] then seq := 14;
  elsif v[1] - v[2] = 1 and v[2] - v[3] = 1 then seq := v[1]; end if;
  if seq > 0 then return array[case when flush then 5 else 4 end, seq, 0, 0]; end if;
  if flush then return array[3, v[1], v[2], v[3]]; end if;
  if v[1] = v[2] then return array[2, v[1], v[3], 0]; end if;
  if v[2] = v[3] then return array[2, v[2], v[1], 0]; end if;
  return array[1, v[1], v[2], v[3]];
end $$;

create or replace function public.teen_patti_deal(p_slug text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_active(); g public.games; d int[]; n int; h uuid;
begin
  select * into g from public.games where slug = p_slug and engine = 'teen_patti' and visible and status = 'active';
  if g.id is null then raise exception 'This game is not available right now'; end if;
  if (select count(*) from private.teen_patti_hands where user_id = uid and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Please slow down'; end if;
  delete from private.teen_patti_hands where user_id = uid and created_at < now() - interval '1 day';
  n := greatest(1, least(3, coalesce(nullif(g.config->>'bots','')::int, 2)));
  select array_agg(c order by extensions.gen_random_bytes(16)) into d from generate_series(0,51) c;
  insert into private.teen_patti_hands(user_id, game_id, deck, bots) values (uid, g.id, d, n) returning id into h;
  return jsonb_build_object('hand_id', h, 'cards', to_jsonb(d[1:3]), 'bots', n);
end $$;

-- p_swap: 1..3 swaps that card once with the next unused card, null keeps the hand.
create or replace function public.teen_patti_show(p_hand uuid, p_swap int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_active(); h private.teen_patti_hands; mine int[]; ms int[]; bs int[];
  bots jsonb := '[]'; best int[] := array[0,0,0,0]; i int; bc int[]; oc text; g public.games; pts int; cfg jsonb := private.setting('points');
begin
  select * into h from private.teen_patti_hands where id = p_hand and user_id = uid for update;
  if h.id is null or h.finished then raise exception 'Hand not available'; end if;
  mine := h.deck[1:3];
  if p_swap is not null then
    if p_swap not between 1 and 3 then raise exception 'Invalid card'; end if;
    mine[p_swap] := h.deck[4 + h.bots * 3];
  end if;
  ms := private.tp_score(mine[1], mine[2], mine[3]);
  for i in 1..h.bots loop
    bc := h.deck[(1 + i*3):(3 + i*3)];
    bs := private.tp_score(bc[1], bc[2], bc[3]);
    if bs > best then best := bs; end if;
    bots := bots || jsonb_build_array(jsonb_build_object('cards', to_jsonb(bc), 'rank', bs[1]));
  end loop;
  oc := case when ms > best then 'win' when ms < best then 'loss' else 'draw' end;
  update private.teen_patti_hands set finished = true where id = h.id;
  select * into g from public.games where id = h.game_id;
  pts := private.add_points(uid, coalesce((cfg->>'play_reward')::int,1) + case when oc = 'win' then coalesce((cfg->>'win_reward')::int,5) else 0 end, 'game', g.name);
  insert into public.game_history(user_id, game_id, game_name, outcome, details, verified, points_awarded)
    values (uid, g.id, g.name, oc, jsonb_build_object('cards', mine, 'rank', ms[1], 'opponents', bots), true, pts);
  return jsonb_build_object('cards', to_jsonb(mine), 'rank', ms[1], 'opponents', bots, 'outcome', oc, 'points', pts);
end $$;

-- Games that run in the browser. Result is self-reported (marked unverified); only a small play reward.
create or replace function public.record_casual_result(p_slug text, p_outcome text, p_details jsonb default '{}') returns int
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_active(); g public.games; pts int := 0;
begin
  select * into g from public.games where slug = p_slug and engine in ('ludo','tictactoe','memory') and visible and status = 'active';
  if g.id is null then raise exception 'This game is not available right now'; end if;
  if p_outcome not in ('win','loss','draw','played') or length(p_details::text) > 1000 then raise exception 'Invalid result'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 9));
  if exists(select 1 from public.game_history where user_id = uid and not verified and created_at > now() - interval '20 seconds') then return 0; end if;
  pts := private.add_points(uid, coalesce((private.setting('points')->>'play_reward')::int,1), 'game', g.name);
  insert into public.game_history(user_id, game_id, game_name, outcome, details, verified, points_awarded)
    values (uid, g.id, g.name, p_outcome, p_details, false, pts);
  return pts;
end $$;

---------------- user RPCs ----------------
create or replace function public.my_context() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); p public.profiles; r text;
begin
  select * into p from public.profiles where id = uid;
  if p.id is null then return null; end if;
  r := private.my_role();
  return jsonb_build_object('profile', to_jsonb(p), 'role', r,
    'permissions', case when r = 'super_admin' then '["dashboard","users.view","users.manage","points.manage","games.manage","content.manage","settings.manage","support.manage","reports.view","logs.view","api.manage","roles.manage"]'::jsonb
        else coalesce((select jsonb_agg(permission) from public.role_permissions where role = r), '[]'::jsonb) end,
    'unread', (select count(*) from public.notifications n where (n.user_id = uid or n.user_id is null) and n.created_at >= p.created_at
        and not exists(select 1 from public.notification_reads x where x.notification_id = n.id and x.user_id = uid)));
end $$;

create or replace function public.heartbeat() returns void
language sql security definer set search_path = '' as
$$ update public.profiles set last_seen_at = now() where id = auth.uid() and status = 'active' $$;

create or replace function public.mark_notifications_read() returns void
language sql security definer set search_path = '' as $$
  insert into public.notification_reads(notification_id, user_id)
  select n.id, p.id from public.notifications n join public.profiles p on p.id = auth.uid()
  where n.user_id = p.id or n.user_id is null on conflict do nothing $$;

create or replace function public.create_ticket(p_subject text, p_message text) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_active(); v text;
begin
  if (select count(*) from public.support_tickets where user_id = uid and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many requests. Please try again later.'; end if;
  insert into public.support_tickets(user_id, subject, message) values (uid, trim(p_subject), trim(p_message)) returning ref into v;
  insert into public.activity_logs(user_id, action, details) values (uid, 'support.ticket', jsonb_build_object('ref', v));
  return v;
end $$;

create or replace function public.log_error(p_message text, p_context jsonb default '{}') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.error_logs where created_at > now() - interval '1 minute') >= 60 then return; end if;
  insert into public.error_logs(source, message, context, user_id)
  values ('web', left(p_message, 500), case when length(p_context::text) > 2000 then '{}'::jsonb else p_context end, auth.uid());
end $$;

---------------- admin RPCs ----------------
create or replace function public.admin_dashboard() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_perm('dashboard');
  return jsonb_build_object(
    'total_users', (select count(*) from public.profiles),
    'active_users', (select count(*) from public.profiles where status = 'active' and last_seen_at > now() - interval '7 days'),
    'online_users', (select count(*) from public.profiles where last_seen_at > now() - interval '2 minutes'),
    'suspended_users', (select count(*) from public.profiles where status = 'suspended'),
    'total_games', (select count(*) from public.games),
    'active_games', (select count(*) from public.games where status = 'active' and visible),
    'plays_today', (select count(*) from public.game_history where created_at >= date_trunc('day', now())),
    'pending_tickets', (select count(*) from public.support_tickets where status <> 'closed'),
    'daily', (select jsonb_agg(jsonb_build_object('day', d::date,
        'signups', (select count(*) from public.profiles where created_at >= d and created_at < d + interval '1 day'),
        'plays', (select count(*) from public.game_history where created_at >= d and created_at < d + interval '1 day')) order by d)
      from generate_series(date_trunc('day', now()) - interval '6 days', date_trunc('day', now()), interval '1 day') d),
    'recent_users', case when private.has_perm('users.view') then coalesce((select jsonb_agg(x) from (select user_id, status, created_at from public.profiles order by created_at desc limit 6) x), '[]') else '[]' end,
    'recent_activity', case when private.has_perm('users.view') then coalesce((select jsonb_agg(x) from (select p.user_id, a.action, a.created_at from public.activity_logs a left join public.profiles p on p.id = a.user_id order by a.created_at desc limit 8) x), '[]') else '[]' end,
    'recent_admin', case when private.has_perm('logs.view') then coalesce((select jsonb_agg(x) from (select p.user_id, a.action, a.target, a.created_at from public.admin_logs a left join public.profiles p on p.id = a.actor order by a.created_at desc limit 8) x), '[]') else '[]' end);
end $$;

-- Staff accounts can only be changed by a super admin (prevents privilege escalation).
create or replace function private.require_can_manage(p_target uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_perm('users.manage');
  if exists(select 1 from public.user_roles where user_id = p_target) and coalesce(private.my_role(),'') <> 'super_admin' then
    raise exception 'Only a Super Admin can change staff accounts' using errcode = '42501'; end if;
end $$;

create or replace function public.admin_can_manage(p_target uuid) returns boolean
language plpgsql stable security definer set search_path = '' as
$$ begin perform private.require_can_manage(p_target); return true; end $$;

create or replace function public.admin_set_user_status(p_user uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_can_manage(p_user);
  if p_user = auth.uid() then raise exception 'You cannot change your own status'; end if;
  update public.profiles set status = p_status where id = p_user;
  if not found then raise exception 'User not found'; end if;
  perform private.admin_log('user.status', p_user::text, jsonb_build_object('status', p_status));
end $$;

create or replace function public.admin_adjust_points(p_user uuid, p_delta int, p_reason text) returns int
language plpgsql security definer set search_path = '' as $$
declare d int;
begin
  perform private.require_perm('points.manage');
  if p_delta = 0 or abs(p_delta) > 100000 or length(trim(coalesce(p_reason,''))) < 3 then raise exception 'Enter an amount and a reason'; end if;
  d := private.add_points(p_user, p_delta, 'admin', left(trim(p_reason),200), auth.uid());
  perform private.admin_log('points.adjust', p_user::text, jsonb_build_object('requested', p_delta, 'applied', d, 'reason', p_reason));
  return d;
end $$;

create or replace function public.admin_set_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(private.my_role(),'') <> 'super_admin' then raise exception 'Only a Super Admin can assign roles' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('roles'));
  if exists(select 1 from public.user_roles where user_id = p_user and role = 'super_admin') and coalesce(p_role,'') <> 'super_admin'
     and (select count(*) from public.user_roles where role = 'super_admin') <= 1 then
    raise exception 'At least one Super Admin is required'; end if;
  if p_role is null or p_role = '' then delete from public.user_roles where user_id = p_user;
  else insert into public.user_roles(user_id, role, assigned_by) values (p_user, p_role, auth.uid())
    on conflict (user_id) do update set role = excluded.role, assigned_by = excluded.assigned_by; end if;
  perform private.admin_log('role.set', p_user::text, jsonb_build_object('role', p_role));
end $$;

create or replace function public.admin_publish_legal(p_slug text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_perm('content.manage');
  update public.legal_pages l set title = d.title, content = d.content, published = true, updated_at = now()
    from public.legal_drafts d where d.slug = l.slug and l.slug = p_slug;
  if not found then raise exception 'Save a draft first'; end if;
  perform private.admin_log('legal.publish', p_slug);
end $$;

create or replace function public.admin_publish_game(p_game uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare d jsonb;
begin
  perform private.require_perm('games.manage');
  select data into d from public.game_drafts where game_id = p_game;
  if d is null then raise exception 'Save a draft first'; end if;
  update public.games g set
    name = coalesce(d->>'name', g.name), category = case when d ? 'category' then nullif(d->>'category','') else g.category end,
    description = coalesce(d->>'description', g.description), instructions = coalesce(d->>'instructions', g.instructions),
    rules = coalesce(d->>'rules', g.rules),
    logo_url = case when d ? 'logo_url' then nullif(d->>'logo_url','') else g.logo_url end,
    thumbnail_url = case when d ? 'thumbnail_url' then nullif(d->>'thumbnail_url','') else g.thumbnail_url end,
    banner_url = case when d ? 'banner_url' then nullif(d->>'banner_url','') else g.banner_url end,
    status = coalesce(d->>'status', g.status), visible = coalesce((d->>'visible')::boolean, g.visible),
    sort = coalesce((d->>'sort')::int, g.sort), trending = coalesce((d->>'trending')::boolean, g.trending),
    popular = coalesce((d->>'popular')::boolean, g.popular), config = coalesce(d->'config', g.config),
    active_skin_id = case when d ? 'active_skin_id' then nullif(d->>'active_skin_id','')::uuid else g.active_skin_id end
  where g.id = p_game;
  delete from public.game_drafts where game_id = p_game;
  perform private.admin_log('game.publish', p_game::text);
end $$;

create or replace function public.admin_review_event(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_perm('dashboard');
  update public.admin_events set reviewed_at = now(), reviewed_by = auth.uid() where reviewed_at is null and (p_id is null or id = p_id);
end $$;

-- Reports and logs: one filtered, paginated entry point.
create or replace function public.admin_report(p_kind text, p_from date, p_to date, p_limit int default 100, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare a timestamptz := p_from; b timestamptz := p_to + 1; l int := least(greatest(p_limit,1),5000); o int := greatest(p_offset,0); q text; res jsonb; perm text;
begin
  perm := case when p_kind in ('registrations','activity','history','points','admin','errors') then 'reports.view'
               when p_kind in ('login_logs','admin_logs','activity_logs','config_logs','api_logs','error_logs') then 'logs.view' end;
  if perm is null then raise exception 'Unknown report'; end if;
  perform private.require_perm(perm);
  q := case p_kind
    when 'registrations' then 'select created_at, user_id, country_code, mobile, status from public.profiles where created_at >= $1 and created_at < $2'
    when 'activity' then 'select game_name, count(*) as plays, count(distinct user_id) as players, count(*) filter (where outcome = ''win'') as wins from public.game_history where created_at >= $1 and created_at < $2 group by game_name order by plays desc'
    when 'history' then 'select h.created_at, p.user_id, h.game_name, h.outcome, h.points_awarded, h.verified, h.round_id from public.game_history h join public.profiles p on p.id = h.user_id where h.created_at >= $1 and h.created_at < $2'
    when 'points' then 'select l.created_at, p.user_id, l.delta, l.balance_after, l.kind, l.reason from public.points_ledger l join public.profiles p on p.id = l.user_id where l.created_at >= $1 and l.created_at < $2'
    when 'admin' then 'select a.created_at, p.user_id as admin, a.action, a.target from public.admin_logs a left join public.profiles p on p.id = a.actor where a.created_at >= $1 and a.created_at < $2'
    when 'admin_logs' then 'select a.created_at, p.user_id as admin, a.action, a.target, a.details from public.admin_logs a left join public.profiles p on p.id = a.actor where a.action not like ''config.%'' and a.created_at >= $1 and a.created_at < $2'
    when 'config_logs' then 'select a.created_at, p.user_id as admin, a.action, a.target, a.details from public.admin_logs a left join public.profiles p on p.id = a.actor where a.action like ''config.%'' and a.created_at >= $1 and a.created_at < $2'
    when 'login_logs' then 'select created_at, identifier, success, reason, ip, user_agent from public.login_logs where created_at >= $1 and created_at < $2'
    when 'activity_logs' then 'select a.created_at, p.user_id, a.action, a.details from public.activity_logs a left join public.profiles p on p.id = a.user_id where a.created_at >= $1 and a.created_at < $2'
    when 'api_logs' then 'select l.created_at, c.name as api, l.action, l.status, l.ok, l.duration_ms, l.error from public.api_logs l left join public.api_configs c on c.id = l.config_id where l.created_at >= $1 and l.created_at < $2'
    else 'select created_at, source, message, context from public.error_logs where created_at >= $1 and created_at < $2'
  end;
  if p_kind <> 'activity' then q := q || ' order by 1 desc'; end if;
  execute format('select coalesce(jsonb_agg(t), ''[]'') from (%s limit %s offset %s) t', q, l, o) into res using a, b;
  return res;
end $$;

-- Run once from the Supabase SQL editor to make the first Super Admin.
create or replace function public.bootstrap_super_admin(p_user_id text) returns text
language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  if exists(select 1 from public.user_roles where role = 'super_admin') then return 'A Super Admin already exists'; end if;
  select id into u from public.profiles where user_id = lower(p_user_id);
  if u is null then return 'User ID not found - sign up on the website first'; end if;
  insert into public.user_roles(user_id, role) values (u, 'super_admin') on conflict (user_id) do update set role = 'super_admin';
  insert into public.admin_logs(actor, action, target) values (u, 'role.bootstrap', u::text);
  return 'OK - ' || p_user_id || ' is now Super Admin';
end $$;

---------------- service-role only (used by Edge Functions) ----------------
create or replace function public.svc_rate_limit(p_key text, p_max int, p_window int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window) * p_window); n int;
begin
  if random() < 0.02 then delete from private.rate_limits where window_start < now() - interval '2 days'; end if;
  insert into private.rate_limits(key, window_start) values (p_key, w)
    on conflict (key, window_start) do update set hits = private.rate_limits.hits + 1 returning hits into n;
  return n <= p_max;
end $$;

create or replace function public.svc_create_profile(p_id uuid, p_user_id text, p_cc text, p_mobile text, p_verified boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, user_id, country_code, mobile, mobile_verified, terms_accepted_at, last_seen_at)
    values (p_id, p_user_id, p_cc, p_mobile, p_verified, now(), now());
  perform private.add_points(p_id, coalesce((private.setting('points')->>'signup_bonus')::int, 0), 'signup', 'Welcome demo points');
  insert into public.activity_logs(user_id, action) values (p_id, 'account.created');
end $$;

create or replace function public.svc_find_login(p_identifier text) returns table(id uuid, status text, user_id text)
language sql stable security definer set search_path = '' as $$
  with m as (
    select p.id, p.status, p.user_id from public.profiles p
    where p.user_id = lower(p_identifier)
       or (p_identifier ~ '^\+?[0-9]{6,19}$' and (p.country_code || p.mobile = p_identifier or p.mobile = p_identifier)))
  select * from m where (select count(*) from m) = 1 $$;

create or replace function public.svc_otp_create(p_mobile text, p_purpose text, p_hash text, p_ttl int) returns void
language sql security definer set search_path = '' as $$
  update private.otp_codes set consumed = true where mobile = p_mobile and purpose = p_purpose and not consumed;
  insert into private.otp_codes(mobile, purpose, code_hash, expires_at) values (p_mobile, p_purpose, p_hash, now() + make_interval(secs => p_ttl)) $$;

create or replace function public.svc_otp_verify(p_mobile text, p_purpose text, p_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare o private.otp_codes;
begin
  select * into o from private.otp_codes where mobile = p_mobile and purpose = p_purpose and not consumed
    and expires_at > now() order by id desc limit 1 for update;
  if o.id is null or o.attempts >= 5 then return false; end if;
  if o.code_hash = p_hash then update private.otp_codes set consumed = true where id = o.id; return true; end if;
  update private.otp_codes set attempts = attempts + 1 where id = o.id;
  return false;
end $$;

create or replace function public.svc_set_api_secret(p_config uuid, p_secret text) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid;
begin
  select secret_id into s from private.api_secret_refs where config_id = p_config;
  if s is null then
    s := vault.create_secret(p_secret, 'api_' || p_config::text);
    insert into private.api_secret_refs values (p_config, s);
  else perform vault.update_secret(s, p_secret); end if;
  update public.api_configs set key_last4 = case when length(p_secret) >= 12 then right(p_secret, 4) else '****' end where id = p_config;
end $$;

create or replace function public.svc_get_api_secret(p_config uuid) returns text
language sql stable security definer set search_path = '' as $$
  select v.decrypted_secret from private.api_secret_refs r join vault.decrypted_secrets v on v.id = r.secret_id where r.config_id = p_config $$;

---------------- triggers ----------------
create or replace function private.touch() returns trigger language plpgsql set search_path = '' as
$$ begin new.updated_at := now(); return new; end $$;
create trigger t_touch before update on public.games for each row execute function private.touch();
create trigger t_touch before update on public.support_tickets for each row execute function private.touch();
create trigger t_touch before update on public.site_settings for each row execute function private.touch();

create or replace function private.protect_published() returns trigger language plpgsql set search_path = '' as
$$ begin if old.published_at is not null then raise exception 'Published results are permanent'; end if;
   if tg_op = 'DELETE' then return old; end if; return new; end $$;
create trigger t_protect before update or delete on public.game_rounds for each row execute function private.protect_published();

create or replace function private.skin_check() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.active_skin_id is not null and not exists(select 1 from public.game_skins where id = new.active_skin_id and game_id = new.id) then
    raise exception 'That skin belongs to a different game'; end if;
  return new;
end $$;
create trigger t_skin_check before insert or update of active_skin_id on public.games for each row execute function private.skin_check();

create or replace function private.skin_history() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.game_skin_history(skin_id, version, snapshot, changed_by) values (old.id, old.version, to_jsonb(old), auth.uid());
  new.version := old.version + 1; new.updated_at := now(); return new;
end $$;
create trigger t_skin_history before update on public.game_skins for each row execute function private.skin_history();

create or replace function private.config_audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare r jsonb := to_jsonb(coalesce(new, old));
begin
  if auth.uid() is not null then
    insert into public.admin_logs(actor, action, target, details)
    values (auth.uid(), 'config.' || lower(tg_op), tg_table_name, jsonb_build_object('item', coalesce(r->>'key', r->>'slug', r->>'name', r->>'title', r->>'label', r->>'id', r->>'role')));
  end if;
  return coalesce(new, old);
end $$;
do $$ declare t text; begin
  foreach t in array array['site_settings','banners','announcements','legal_drafts','games','game_drafts','game_skins','game_categories','role_permissions','api_configs','notifications'] loop
    execute format('create trigger t_audit after insert or update or delete on public.%I for each row execute function private.config_audit()', t);
  end loop;
end $$;

create or replace function private.event_user() returns trigger language plpgsql security definer set search_path = '' as
$$ begin insert into public.admin_events(type, ref, message) values ('registration', new.user_id, 'New user registered: ' || new.user_id) on conflict do nothing; return new; end $$;
create trigger t_event after insert on public.profiles for each row execute function private.event_user();
create or replace function private.event_ticket() returns trigger language plpgsql security definer set search_path = '' as
$$ begin insert into public.admin_events(type, ref, message) values ('support', new.ref, case new.kind when 'password_reset' then 'Password reset request ' else 'New support request ' end || new.ref) on conflict do nothing; return new; end $$;
create trigger t_event after insert on public.support_tickets for each row execute function private.event_ticket();

---------------- Row Level Security + grants ----------------
do $$ declare t record; begin
  for t in select schemaname, tablename from pg_tables where schemaname in ('public','private') loop
    execute format('alter table %I.%I enable row level security', t.schemaname, t.tablename);
    execute format('revoke all on %I.%I from anon, authenticated', t.schemaname, t.tablename);
  end loop;
end $$;

-- helper: grant + policy
create or replace function private.tmp_policy(p_table text, p_cmd text, p_role text, p_using text) returns void language plpgsql as $$
declare n text := p_table || '_' || p_cmd || '_' || replace(p_role, ', ', '_');
begin
  execute format('grant %s on public.%I to %s', p_cmd, p_table, p_role);
  if p_cmd = 'insert' then execute format('create policy %I on public.%I for insert to %s with check (%s)', n, p_table, p_role, p_using);
  elsif p_cmd = 'update' then execute format('create policy %I on public.%I for update to %s using (%s) with check (%s)', n, p_table, p_role, p_using, p_using);
  else execute format('create policy %I on public.%I for %s to %s using (%s)', n, p_table, p_cmd, p_role, p_using); end if;
end $$;

do $$ declare x record; c text; begin
  -- content managed by staff: (table, permission, public read condition, roles that may read)
  for x in select * from (values
    ('site_settings','settings.manage','is_public','anon, authenticated'),
    ('banners','content.manage','active','anon, authenticated'),
    ('announcements','content.manage','active','anon, authenticated'),
    ('legal_pages','content.manage','published','anon, authenticated'),
    ('legal_drafts','content.manage','false','authenticated'),
    ('game_categories','games.manage','true','anon, authenticated'),
    ('games','games.manage','visible and status <> ''disabled''','anon, authenticated'),
    ('game_drafts','games.manage','false','authenticated'),
    ('game_skins','games.manage','active','anon, authenticated'),
    ('demo_patterns','games.manage','true','authenticated'),
    ('api_configs','api.manage','false','authenticated')
  ) v(tbl, perm, pub, readers) loop
    if x.readers like 'anon%' then perform private.tmp_policy(x.tbl, 'select', 'anon', x.pub); end if;
    perform private.tmp_policy(x.tbl, 'select', 'authenticated', format('(%s) or (select private.has_perm(%L))', x.pub, x.perm));
    foreach c in array array['insert','update','delete'] loop
      perform private.tmp_policy(x.tbl, c, 'authenticated', format('(select private.has_perm(%L))', x.perm));
    end loop;
  end loop;
end $$;

select private.tmp_policy('profiles','select','authenticated','id = (select auth.uid()) or (select private.has_perm(''users.view''))');
grant update (avatar_url, language) on public.profiles to authenticated;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid()) and status = 'active') with check (id = (select auth.uid()) and status = 'active');
select private.tmp_policy('user_roles','select','authenticated','user_id = (select auth.uid()) or (select private.has_perm(''users.view''))');
select private.tmp_policy('role_permissions','select','authenticated','(select private.my_role()) is not null');
select private.tmp_policy('role_permissions','insert','authenticated','(select private.my_role()) = ''super_admin''');
select private.tmp_policy('role_permissions','delete','authenticated','(select private.my_role()) = ''super_admin''');
select private.tmp_policy('game_skin_history','select','authenticated','(select private.has_perm(''games.manage''))');
select private.tmp_policy('game_rounds','select','authenticated','(select private.is_active())');
select private.tmp_policy('round_picks','select','authenticated','user_id = (select auth.uid()) or (select private.has_perm(''reports.view''))');
select private.tmp_policy('game_history','select','authenticated','user_id = (select auth.uid()) or (select private.has_perm(''users.view'')) or (select private.has_perm(''reports.view''))');
select private.tmp_policy('points_ledger','select','authenticated','user_id = (select auth.uid()) or (select private.has_perm(''users.view'')) or (select private.has_perm(''points.manage''))');
select private.tmp_policy('activity_logs','select','authenticated','user_id = (select auth.uid()) or (select private.has_perm(''users.view'')) or (select private.has_perm(''logs.view''))');
select private.tmp_policy('notifications','select','authenticated','user_id = (select auth.uid()) or (user_id is null and (select private.is_active())) or (select private.has_perm(''content.manage''))');
select private.tmp_policy('notifications','insert','authenticated','(select private.has_perm(''content.manage''))');
select private.tmp_policy('notifications','delete','authenticated','(select private.has_perm(''content.manage''))');
select private.tmp_policy('notification_reads','select','authenticated','user_id = (select auth.uid())');
select private.tmp_policy('support_tickets','select','authenticated','user_id = (select auth.uid()) or (select private.has_perm(''support.manage''))');
grant update (status, reply) on public.support_tickets to authenticated;
create policy tickets_update on public.support_tickets for update to authenticated
  using ((select private.has_perm('support.manage'))) with check ((select private.has_perm('support.manage')));
select private.tmp_policy('admin_events','select','authenticated','(select private.has_perm(''dashboard''))');
select private.tmp_policy('api_logs','select','authenticated','(select private.has_perm(''api.manage'')) or (select private.has_perm(''logs.view''))');
select private.tmp_policy('admin_logs','select','authenticated','(select private.has_perm(''logs.view''))');
select private.tmp_policy('login_logs','select','authenticated','(select private.has_perm(''logs.view''))');
select private.tmp_policy('error_logs','select','authenticated','(select private.has_perm(''logs.view''))');
drop function private.tmp_policy(text,text,text,text);
-- key_last4 is written only by the server
revoke insert, update on public.api_configs from authenticated;
grant insert (name,provider,purpose,base_url,docs_url,method,auth_header,auth_prefix,body_template,enabled) on public.api_configs to authenticated;
grant update (name,provider,purpose,base_url,docs_url,method,auth_header,auth_prefix,body_template,enabled) on public.api_configs to authenticated;

-- service role (Edge Functions) works directly on public tables
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage on schema private to anon, authenticated, service_role;
revoke execute on all functions in schema public, private from public, anon, authenticated;
grant execute on function private.has_perm(text), private.my_role(), private.is_active() to anon, authenticated;
grant execute on function public.live_state(text), public.make_pick(bigint,text), public.teen_patti_deal(text), public.teen_patti_show(uuid,int),
  public.record_casual_result(text,text,jsonb), public.my_context(), public.heartbeat(), public.mark_notifications_read(),
  public.create_ticket(text,text), public.admin_dashboard(), public.admin_can_manage(uuid), public.admin_set_user_status(uuid,text),
  public.admin_adjust_points(uuid,int,text), public.admin_set_role(uuid,text), public.admin_publish_legal(text),
  public.admin_publish_game(uuid), public.admin_review_event(bigint), public.admin_report(text,date,date,int,int) to authenticated;
grant execute on function public.log_error(text,jsonb) to anon, authenticated;
grant execute on function public.svc_rate_limit(text,int,int), public.svc_create_profile(uuid,text,text,text,boolean), public.svc_find_login(text),
  public.svc_otp_create(text,text,text,int), public.svc_otp_verify(text,text,text), public.svc_set_api_secret(uuid,text), public.svc_get_api_secret(uuid) to service_role;
revoke execute on function public.bootstrap_super_admin(text) from service_role;

---------------- storage ----------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('assets','assets', true, 3145728, array['image/png','image/jpeg','image/webp','image/svg+xml','image/x-icon']),
  ('avatars','avatars', true, 1048576, array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;
create policy assets_staff_select on storage.objects for select to authenticated using (bucket_id = 'assets' and (private.has_perm('games.manage') or private.has_perm('content.manage') or private.has_perm('settings.manage')));
create policy assets_staff_insert on storage.objects for insert to authenticated with check (bucket_id = 'assets' and (private.has_perm('games.manage') or private.has_perm('content.manage') or private.has_perm('settings.manage')));
create policy assets_staff_delete on storage.objects for delete to authenticated using (bucket_id = 'assets' and (private.has_perm('games.manage') or private.has_perm('content.manage') or private.has_perm('settings.manage')));
create policy avatar_select on storage.objects for select to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatar_insert on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text and private.is_active());
create policy avatar_delete on storage.objects for delete to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
