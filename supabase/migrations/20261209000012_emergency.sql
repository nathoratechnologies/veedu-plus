-- Emergency help: ambulance numbers by area (kept by Veedu+ admins) and the
-- care team's phone numbers for the parent's emergency screen.

create table public.ambulances (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 2 and 120),
  phone text not null check (phone ~ '^\+?[0-9 ]{3,20}$'),
  district text,                 -- Ernakulam, Thrissur ... null = all Kerala
  area text,                     -- Aluva, Angamaly ... null = whole district
  kind text not null default 'private' check (kind in ('government', 'private', 'hospital')),
  hours text,                    -- '24 hours'
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.ambulances (district, area);
alter table public.ambulances enable row level security;
create policy amb_read on public.ambulances for select to authenticated using (active or is_platform_admin());
create policy amb_admin_insert on public.ambulances for insert to authenticated with check (is_platform_admin());
create policy amb_admin_update on public.ambulances for update to authenticated using (is_platform_admin()) with check (is_platform_admin());
grant select, insert, update on public.ambulances to authenticated;

-- The house's district, so ambulances can be matched
alter table public.houses add column district text;

create function public.set_house_district(p_house uuid, p_district text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_family(p_house) then raise exception 'not allowed'; end if;
  update houses set district = nullif(trim(p_district), '') where id = p_house;
end $$;

-- Ambulances near a house: same area first, then same district, then state-wide.
-- p_house null = the signed-in parent's own house.
create function public.nearby_ambulances(p_house uuid default null)
returns table (id uuid, name text, phone text, district text, area text, kind text, hours text, rank int)
language sql stable security definer set search_path = public as $$
  with h as (
    select hs.id, hs.place, hs.district from houses hs
    where hs.id = coalesce(p_house, (select p.house_id from parents p where p.user_id = auth.uid() limit 1))
      and (is_member(hs.id))
  )
  select a.id, a.name, a.phone, a.district, a.area, a.kind, a.hours,
    case when a.area is not null and lower(a.area) = lower(h.place) then 0
         when a.district is not null and lower(a.district) = lower(coalesce(h.district, '')) and a.area is null then 1
         when a.district is not null and lower(a.district) = lower(coalesce(h.district, '')) then 2
         else 3 end as rank
  from ambulances a cross join h
  where a.active and (a.district is null
         or lower(a.district) = lower(coalesce(h.district, ''))
         or (a.area is not null and lower(a.area) = lower(h.place)))
  order by rank, a.kind = 'government' desc, a.name
  limit 15
$$;

-- People the parent can call in an emergency: children, nurse, doctor
create function public.parent_team()
returns table (full_name text, phone text, role text)
language sql stable security definer set search_path = public as $$
  select pr.full_name, pr.phone, m.role::text
  from parents p
  join house_members m on m.house_id = p.house_id and m.role::text <> 'parent'
  join profiles pr on pr.id = m.user_id
  where p.user_id = auth.uid() and pr.phone is not null
  order by case m.role::text when 'nurse' then 0 when 'owner' then 1 when 'admin' then 1 when 'member' then 2 else 3 end, m.joined_at
$$;

revoke execute on function public.set_house_district, public.nearby_ambulances, public.parent_team from public, anon;
grant execute on function public.set_house_district, public.nearby_ambulances, public.parent_team to authenticated;

insert into public.ambulances (name, phone, kind, hours) values ('Kerala 108 ambulance (Kanivu)', '108', 'government', '24 hours');
