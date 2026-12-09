-- Family doctor. The family invites their doctor with a join code. One doctor
-- can look after many families. The doctor sees parents, medicines, check-ins
-- and care updates, can add medicines and advice, and talks to the family and
-- nurse in a separate doctor chat. Doctors do not see bills, the vault or the
-- family's own chat.

alter type public.member_role add value if not exists 'doctor';

-- Family = children and relatives only
create or replace function public.is_family(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from house_members
                 where house_id = h and user_id = auth.uid() and role::text not in ('parent', 'nurse', 'doctor'))
$$;

create function public.is_doctor(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from house_members
                 where house_id = h and user_id = auth.uid() and role::text = 'doctor')
$$;

-- Two chats per house: the family chat (family + nurse) and the doctor chat
-- (family + nurse + doctor). Urgent messages show in red for the doctor.
alter table public.messages add column channel text not null default 'family' check (channel in ('family', 'doctor'));
alter table public.messages add column urgent boolean not null default false;
drop index if exists messages_house_id_created_at_idx;
create index on public.messages (house_id, channel, created_at desc);

drop policy msg_select on public.messages;
create policy msg_select on public.messages for select to authenticated
  using (is_carer(house_id) and (channel = 'doctor' or not is_doctor(house_id)));
drop policy msg_insert on public.messages;
create policy msg_insert on public.messages for insert to authenticated
  with check (is_carer(house_id) and author_id = auth.uid()
              and (channel = 'doctor' or not is_doctor(house_id)));

-- Doctor's advice is a care update of its own kind
alter table public.care_updates drop constraint care_updates_kind_check;
alter table public.care_updates add constraint care_updates_kind_check
  check (kind in ('note', 'vitals', 'meal', 'medicine', 'visit', 'concern', 'advice'));

-- Invites can be for a doctor
create or replace function public.create_invite(p_house uuid, p_role text)
returns text language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if not is_family(p_house) then raise exception 'not allowed'; end if;
  if p_role not in ('member', 'nurse', 'doctor') then raise exception 'bad role'; end if;
  t := upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8));
  insert into invites (house_id, token, role, created_by) values (p_house, t, p_role::member_role, auth.uid());
  return t;
end $$;

-- Phone numbers of the care team (to call or video call the doctor or nurse)
create function public.house_team(p_house uuid)
returns table (user_id uuid, full_name text, phone text, role text)
language sql stable security definer set search_path = public as $$
  select m.user_id, pr.full_name, pr.phone, m.role::text
  from house_members m join profiles pr on pr.id = m.user_id
  where m.house_id = p_house and m.role::text <> 'parent' and is_carer(p_house)
  order by m.joined_at
$$;

-- Save my name and phone (doctor and nurse set these when they join)
create function public.set_my_contact(p_name text, p_phone text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_phone is not null and p_phone !~ '^\+?[0-9 ]{6,20}$' then raise exception 'phone number looks wrong'; end if;
  update profiles set full_name = coalesce(nullif(trim(p_name), ''), full_name), phone = nullif(trim(p_phone), '')
  where id = auth.uid();
end $$;

-- Doctor's patient list: every family they look after, with what needs attention
create function public.doctor_patients()
returns table (house_id uuid, house_name text, place text, parents text,
               last_vitals timestamptz, open_sos int, urgent_waiting int, last_message timestamptz)
language sql stable security definer set search_path = public as $$
  select h.id, h.name, h.place,
    (select string_agg(p.display_name || ' (' || p.full_name || ')', ', ' order by p.created_at) from parents p where p.house_id = h.id),
    (select max(c.created_at) from care_updates c where c.house_id = h.id and c.kind = 'vitals'),
    (select count(*)::int from sos_events s where s.house_id = h.id and s.status = 'active'),
    (select count(*)::int from messages g where g.house_id = h.id and g.channel = 'doctor' and g.urgent
       and g.created_at > coalesce((select max(d.created_at) from messages d
                                    where d.house_id = h.id and d.channel = 'doctor' and d.author_id = auth.uid()), '-infinity')),
    (select max(g.created_at) from messages g where g.house_id = h.id and g.channel = 'doctor')
  from house_members m join houses h on h.id = m.house_id
  where m.user_id = auth.uid() and m.role::text = 'doctor'
  order by 7 desc, 6 desc, 8 desc nulls last
$$;

-- Admin overview counts doctors separately
create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_platform_admin() then raise exception 'not allowed'; end if;
  return jsonb_build_object(
    'users', (select count(*) from auth.users),
    'family_users', (select count(distinct user_id) from house_members where role::text not in ('parent', 'nurse', 'doctor')),
    'nurses', (select count(distinct user_id) from house_members where role::text = 'nurse'),
    'doctors', (select count(distinct user_id) from house_members where role::text = 'doctor'),
    'parent_devices', (select count(*) from parents where user_id is not null),
    'houses', (select count(*) from houses),
    'parents', (select count(*) from parents),
    'checkins_today', (select count(*) from checkins where (checked_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date),
    'open_sos', (select count(*) from sos_events where status = 'active'),
    'subs', (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from
              (select plan || ':' || status as k, count(*) as n from subscriptions group by 1) x)
  );
end $$;

revoke execute on function public.is_doctor, public.house_team, public.set_my_contact, public.doctor_patients from public, anon;
grant execute on function public.is_doctor, public.house_team, public.set_my_contact, public.doctor_patients,
  public.create_invite to authenticated;
