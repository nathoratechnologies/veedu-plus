-- One mobile app for parents and family; the website is an admin panel for
-- Nathora only. Adds platform admins, subscriptions and admin read functions.

-- Platform admins (by sign-in email)
create table public.platform_admins (
  email text primary key check (email = lower(email)),
  added_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
-- no policies: only security definer functions read it

create function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from platform_admins where email = lower(coalesce(auth.jwt() ->> 'email', '')))
$$;

-- Subscriptions, one per house. Payments come later; for now every house
-- starts on a free beta trial.
create type public.sub_status as enum ('trial', 'active', 'past_due', 'cancelled');

create table public.subscriptions (
  house_id uuid primary key references public.houses (id) on delete cascade,
  plan text not null default 'family' check (plan in ('free', 'family', 'family_plus')),
  status public.sub_status not null default 'trial',
  trial_ends_on date not null default (current_date + 90),
  current_period_end date,
  provider text check (provider in ('razorpay', 'stripe', 'manual')),
  updated_at timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
create policy subs_select on public.subscriptions for select to authenticated using (is_family(house_id));

create function public.new_house_subscription() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into subscriptions (house_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger on_house_created after insert on public.houses
  for each row execute function public.new_house_subscription();

-- Parent pairing for the pair-parent Edge Function (service role only):
-- the function creates a login for the parent's phone, then links it here.
create function public.link_parent_device(p_code text, p_user uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare pc pairing_codes; h uuid;
begin
  select * into pc from pairing_codes where code = p_code for update;
  if not found or pc.used_at is not null or pc.expires_at < now() then
    raise exception 'code is invalid or expired';
  end if;
  update parents set user_id = p_user where id = pc.parent_id returning house_id into h;
  insert into house_members (house_id, user_id, role, relation)
    values (h, p_user, 'parent', 'Parent')
    on conflict (house_id, user_id) do update set role = 'parent';
  update pairing_codes set used_at = now() where code = p_code;
  insert into activity (house_id, actor_id, kind, ref_table, ref_id)
    values (h, p_user, 'parent_paired', 'parents', pc.parent_id);
  return pc.parent_id;
end $$;

create function public.pairing_code_parent(p_code text)
returns uuid language sql stable security definer set search_path = public as $$
  select parent_id from pairing_codes where code = p_code and used_at is null and expires_at > now()
$$;

-- Family home screen in one call: parents with today's status
create function public.family_home(p_house uuid)
returns table (
  parent_id uuid, display_name text, full_name text, checkin_due_local time,
  paired boolean, last_checkin timestamptz, open_sos uuid
) language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, p.full_name, p.checkin_due_local, p.user_id is not null,
    (select max(c.checked_at) from checkins c where c.parent_id = p.id),
    (select s.id from sos_events s where s.parent_id = p.id and s.status = 'active' order by s.started_at desc limit 1)
  from parents p
  where p.house_id = p_house and is_family(p_house)
  order by p.created_at
$$;

-- Admin panel ---------------------------------------------------------
create function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_platform_admin() then raise exception 'not allowed'; end if;
  return jsonb_build_object(
    'users', (select count(*) from auth.users),
    'family_users', (select count(distinct user_id) from house_members where role <> 'parent'),
    'parent_devices', (select count(*) from parents where user_id is not null),
    'houses', (select count(*) from houses),
    'parents', (select count(*) from parents),
    'checkins_today', (select count(*) from checkins where (checked_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date),
    'open_sos', (select count(*) from sos_events where status = 'active'),
    'subs', (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from
              (select plan || ':' || status as k, count(*) as n from subscriptions group by 1) x)
  );
end $$;

create function public.admin_houses()
returns table (
  house_id uuid, name text, place text, created_at timestamptz, owner_email text,
  members bigint, parents bigint, paired bigint, last_checkin timestamptz,
  plan text, status public.sub_status, trial_ends_on date
) language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_platform_admin() then raise exception 'not allowed'; end if;
  return query
  select h.id, h.name, h.place, h.created_at, u.email::text,
    (select count(*) from house_members m where m.house_id = h.id and m.role <> 'parent'),
    (select count(*) from parents p where p.house_id = h.id),
    (select count(*) from parents p where p.house_id = h.id and p.user_id is not null),
    (select max(c.checked_at) from checkins c where c.house_id = h.id),
    s.plan, s.status, s.trial_ends_on
  from houses h
  left join auth.users u on u.id = h.created_by
  left join subscriptions s on s.house_id = h.id
  order by h.created_at desc;
end $$;

create function public.admin_users()
returns table (user_id uuid, email text, kind text, houses bigint, created_at timestamptz, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_platform_admin() then raise exception 'not allowed'; end if;
  return query
  select u.id, u.email::text,
    case when exists (select 1 from parents p where p.user_id = u.id) then 'parent' else 'family' end,
    (select count(*) from house_members m where m.user_id = u.id),
    u.created_at, u.last_sign_in_at
  from auth.users u
  order by u.created_at desc;
end $$;

create function public.admin_set_subscription(p_house uuid, p_plan text, p_status public.sub_status)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_platform_admin() then raise exception 'not allowed'; end if;
  update subscriptions set plan = p_plan, status = p_status, provider = coalesce(provider, 'manual'), updated_at = now()
  where house_id = p_house;
end $$;

revoke execute on function public.is_platform_admin, public.new_house_subscription, public.link_parent_device,
  public.pairing_code_parent, public.family_home, public.admin_overview, public.admin_houses,
  public.admin_users, public.admin_set_subscription from public, anon;
grant execute on function public.is_platform_admin, public.family_home, public.admin_overview,
  public.admin_houses, public.admin_users, public.admin_set_subscription to authenticated;
grant execute on function public.link_parent_device, public.pairing_code_parent to service_role;

insert into public.platform_admins (email) values ('nathoratechnologies@gmail.com');
