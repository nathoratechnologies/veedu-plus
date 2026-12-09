-- Medical details, doctor reports and appointments for each parent.
-- Family, home nurse and the family doctor can all read and add these.
-- Parents see their own appointments.

-- Medical details on the parent
alter table public.parents
  add column blood_group text check (blood_group in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  add column allergies text,
  add column conditions text,       -- diabetes, BP, heart, kidney ...
  add column history text,          -- surgeries, past admissions
  add column medical_updated_at timestamptz,
  add column medical_updated_by uuid references auth.users (id);

create function public.set_medical_details(p_parent uuid, p_blood text, p_allergies text, p_conditions text, p_history text)
returns void language plpgsql security definer set search_path = public as $$
declare h uuid;
begin
  select house_id into h from parents where id = p_parent;
  if h is null or not is_carer(h) then raise exception 'not allowed'; end if;
  update parents set blood_group = nullif(p_blood, ''), allergies = nullif(trim(p_allergies), ''),
    conditions = nullif(trim(p_conditions), ''), history = nullif(trim(p_history), ''),
    medical_updated_at = now(), medical_updated_by = auth.uid()
  where id = p_parent;
end $$;

-- Reports, prescriptions and scans. Files live in the private 'health' bucket
-- at '<house_id>/<parent_id>/<uuid>-<filename>'.
create table public.health_records (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null references public.houses (id) on delete cascade,
  parent_id uuid not null references public.parents (id) on delete cascade,
  kind text not null default 'report' check (kind in ('report', 'prescription', 'scan', 'discharge', 'other')),
  title text not null check (length(title) between 1 and 200),
  record_date date not null default current_date,
  storage_path text unique,
  mime_type text,
  notes text,
  uploaded_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);
create index on public.health_records (parent_id, record_date desc);
alter table public.health_records enable row level security;
create policy hr_select on public.health_records for select to authenticated using (is_carer(house_id));
create policy hr_insert on public.health_records for insert to authenticated
  with check (is_carer(house_id) and uploaded_by = auth.uid()
              and exists (select 1 from parents p where p.id = parent_id and p.house_id = health_records.house_id));
create policy hr_update on public.health_records for update to authenticated
  using (is_carer(house_id)) with check (is_carer(house_id));
create policy hr_delete on public.health_records for delete to authenticated
  using (uploaded_by = auth.uid() or is_admin(house_id));

insert into storage.buckets (id, name, public, file_size_limit)
values ('health', 'health', false, 15728640)  -- 15 MB per file
on conflict (id) do nothing;

create policy health_read on storage.objects for select to authenticated
  using (bucket_id = 'health' and public.is_carer((storage.foldername(name))[1]::uuid));
create policy health_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'health' and public.is_carer((storage.foldername(name))[1]::uuid));
create policy health_delete on storage.objects for delete to authenticated
  using (bucket_id = 'health' and owner = auth.uid());

-- Appointments: clinic, home visit, video or phone
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null references public.houses (id) on delete cascade,
  parent_id uuid not null references public.parents (id) on delete cascade,
  doctor_name text,
  starts_at timestamptz not null,
  kind text not null default 'clinic' check (kind in ('clinic', 'home_visit', 'video', 'phone')),
  place text,
  reason text,
  status text not null default 'requested' check (status in ('requested', 'confirmed', 'done', 'cancelled')),
  outcome text,                     -- what the doctor said, filled after the visit
  created_by uuid not null references auth.users (id),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on public.appointments (parent_id, starts_at);
alter table public.appointments enable row level security;
create policy appt_select on public.appointments for select to authenticated
  using (is_carer(house_id) or is_self_parent(parent_id));
create policy appt_insert on public.appointments for insert to authenticated
  with check (is_carer(house_id) and created_by = auth.uid()
              and exists (select 1 from parents p where p.id = parent_id and p.house_id = appointments.house_id));
create policy appt_update on public.appointments for update to authenticated
  using (is_carer(house_id)) with check (is_carer(house_id));

grant select, insert, update, delete on public.health_records, public.appointments to authenticated;
revoke execute on function public.set_medical_details from public, anon;
grant execute on function public.set_medical_details to authenticated;
