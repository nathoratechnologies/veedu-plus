-- Home nurse role. Children invite a nurse who works at the parent's house.
-- The nurse handles check-ins, medicines and SOS for the parent and posts
-- care updates for the family. Nurses do not see bills or the document vault.

alter type public.member_role add value if not exists 'nurse';

-- Family = children and relatives (not parents, not nurses)
create or replace function public.is_family(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from house_members
                 where house_id = h and user_id = auth.uid() and role::text not in ('parent', 'nurse'))
$$;

-- Care team = family + nurses
create function public.is_carer(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from house_members
                 where house_id = h and user_id = auth.uid() and role::text <> 'parent')
$$;

-- Nurses read and help with the parent's care data
drop policy parents_select on public.parents;
create policy parents_select on public.parents for select to authenticated
  using (is_carer(house_id) or user_id = auth.uid());

drop policy checkins_select on public.checkins;
create policy checkins_select on public.checkins for select to authenticated
  using (is_carer(house_id) or is_self_parent(parent_id));

drop policy alerts_select on public.checkin_alerts;
create policy alerts_select on public.checkin_alerts for select to authenticated using (is_carer(house_id));

drop policy meds_select on public.medicines;
create policy meds_select on public.medicines for select to authenticated
  using (is_carer(house_id) or is_self_parent(parent_id));
drop policy meds_insert on public.medicines;
create policy meds_insert on public.medicines for insert to authenticated with check (is_carer(house_id));
drop policy meds_update on public.medicines;
create policy meds_update on public.medicines for update to authenticated
  using (is_carer(house_id)) with check (is_carer(house_id));

drop policy doses_select on public.medicine_doses;
create policy doses_select on public.medicine_doses for select to authenticated
  using (is_carer(house_id) or exists (
    select 1 from medicines m where m.id = medicine_id and is_self_parent(m.parent_id)));
drop policy doses_family_write on public.medicine_doses;
create policy doses_carer_write on public.medicine_doses for all to authenticated
  using (is_carer(house_id)) with check (is_carer(house_id));

drop policy sosc_select on public.sos_contacts;
create policy sosc_select on public.sos_contacts for select to authenticated
  using (is_carer(house_id) or is_self_parent(parent_id));

drop policy sose_select on public.sos_events;
create policy sose_select on public.sos_events for select to authenticated
  using (is_carer(house_id) or is_self_parent(parent_id));
drop policy sose_update on public.sos_events;
create policy sose_update on public.sos_events for update to authenticated
  using (is_carer(house_id)) with check (is_carer(house_id));

drop policy members_select on public.house_members;
create policy members_select on public.house_members for select to authenticated using (is_member(house_id));

-- Check-ins can now come from the nurse
alter table public.checkins drop constraint checkins_via_check;
alter table public.checkins add constraint checkins_via_check check (via in ('app', 'sms', 'family', 'nurse'));
alter table public.checkins add column checked_by uuid references auth.users (id);

-- Care updates the nurse (or family) posts for the parent
create table public.care_updates (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null references public.houses (id) on delete cascade,
  parent_id uuid not null references public.parents (id) on delete cascade,
  author_id uuid not null references auth.users (id),
  kind text not null default 'note' check (kind in ('note', 'vitals', 'meal', 'medicine', 'visit', 'concern')),
  body text,
  bp_systolic int check (bp_systolic between 50 and 260),
  bp_diastolic int check (bp_diastolic between 30 and 160),
  sugar_mg_dl int check (sugar_mg_dl between 20 and 700),
  pulse int check (pulse between 20 and 220),
  created_at timestamptz not null default now()
);
create index on public.care_updates (parent_id, created_at desc);
alter table public.care_updates enable row level security;
create policy care_select on public.care_updates for select to authenticated using (is_carer(house_id));
create policy care_insert on public.care_updates for insert to authenticated
  with check (is_carer(house_id) and author_id = auth.uid()
              and exists (select 1 from parents p where p.id = parent_id and p.house_id = care_updates.house_id));

-- Nurse or family marks the parent OK
create function public.carer_checkin(p_parent uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare p parents; cid uuid; r text;
begin
  select * into p from parents where id = p_parent;
  if p.id is null or not is_carer(p.house_id) then raise exception 'not allowed'; end if;
  select role::text into r from house_members where house_id = p.house_id and user_id = auth.uid();
  insert into checkins (parent_id, house_id, via, checked_by)
    values (p.id, p.house_id, case when r = 'nurse' then 'nurse' else 'family' end, auth.uid())
    returning id into cid;
  update checkin_alerts set resolved_at = now(), resolved_by = auth.uid()
    where parent_id = p.id and resolved_at is null;
  insert into activity (house_id, actor_id, kind, ref_table, ref_id)
    values (p.house_id, auth.uid(), 'checkin', 'checkins', cid);
  return cid;
end $$;

-- Invite a nurse or sibling: returns a token the other person types in the app
create function public.create_invite(p_house uuid, p_role text)
returns text language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if not is_family(p_house) then raise exception 'not allowed'; end if;
  if p_role not in ('member', 'nurse') then raise exception 'bad role'; end if;
  t := upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8));
  insert into invites (house_id, token, role, created_by) values (p_house, t, p_role::member_role, auth.uid());
  return t;
end $$;

-- Home screen for family and nurse
create or replace function public.family_home(p_house uuid)
returns table (
  parent_id uuid, display_name text, full_name text, checkin_due_local time,
  paired boolean, last_checkin timestamptz, open_sos uuid
) language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, p.full_name, p.checkin_due_local, p.user_id is not null,
    (select max(c.checked_at) from checkins c where c.parent_id = p.id),
    (select s.id from sos_events s where s.parent_id = p.id and s.status = 'active' order by s.started_at desc limit 1)
  from parents p
  where p.house_id = p_house and is_carer(p_house)
  order by p.created_at
$$;

-- The houses I belong to, with my role (for the app's start screen)
create function public.my_houses()
returns table (house_id uuid, name text, place text, role text)
language sql stable security definer set search_path = public as $$
  select h.id, h.name, h.place, m.role::text
  from house_members m join houses h on h.id = m.house_id
  where m.user_id = auth.uid()
  order by m.joined_at
$$;

revoke execute on function public.is_carer, public.carer_checkin, public.create_invite, public.my_houses from public, anon;
grant execute on function public.is_carer, public.carer_checkin, public.create_invite, public.my_houses,
  public.family_home to authenticated;
