-- Veedu+ phase 1 schema (task T3)
-- One "house" is the unit of privacy: every row hangs off a house_id.

create extension if not exists pgcrypto;

-- Types ---------------------------------------------------------------
create type public.member_role as enum ('owner', 'admin', 'member', 'parent');
create type public.lang as enum ('ml', 'en');
create type public.dose_status as enum ('scheduled', 'taken', 'snoozed', 'missed');
create type public.sos_status as enum ('countdown', 'active', 'cancelled', 'resolved');
create type public.bill_repeat as enum ('none', 'monthly', 'bimonthly', 'quarterly', 'yearly');

-- Profiles (one per auth user) ---------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  phone text,
  country text,                      -- 'AE', 'GB', 'CA', 'IN' ...
  timezone text not null default 'Asia/Kolkata',
  language public.lang not null default 'en',
  created_at timestamptz not null default now()
);

-- Houses and membership ---------------------------------------------
create table public.houses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  place text,
  timezone text not null default 'Asia/Kolkata',
  plan text not null default 'free' check (plan in ('free', 'family', 'family_plus')),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.house_members (
  house_id uuid not null references public.houses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null default 'member',
  relation text,                     -- 'Son', 'Daughter', 'Neighbour'
  joined_at timestamptz not null default now(),
  primary key (house_id, user_id)
);
create index on public.house_members (user_id);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null references public.houses (id) on delete cascade,
  token text not null unique default encode(gen_random_bytes(16), 'hex'),
  role public.member_role not null default 'member' check (role <> 'parent'),
  created_by uuid not null references auth.users (id),
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references auth.users (id),
  used_at timestamptz
);

-- Parents -------------------------------------------------------------
create table public.parents (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null references public.houses (id) on delete cascade,
  user_id uuid unique references auth.users (id) on delete set null,  -- paired phone
  display_name text not null,        -- 'Amma'
  full_name text not null,
  birth_year int check (birth_year between 1900 and 2100),
  language public.lang not null default 'ml',
  checkin_due_local time not null default '10:00',
  health_notes text,
  created_at timestamptz not null default now()
);
create index on public.parents (house_id);

-- One-time pairing codes shown on a child's phone, typed or scanned on the parent's phone.
create table public.pairing_codes (
  code text primary key check (code ~ '^[0-9]{6}$'),
  parent_id uuid not null references public.parents (id) on delete cascade,
  created_by uuid not null references auth.users (id),
  expires_at timestamptz not null default now() + interval '15 minutes',
  used_at timestamptz
);

-- Check-ins -----------------------------------------------------------
create table public.checkins (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.parents (id) on delete cascade,
  house_id uuid not null references public.houses (id) on delete cascade,
  checked_at timestamptz not null default now(),
  via text not null default 'app' check (via in ('app', 'sms', 'family'))
);
create index on public.checkins (parent_id, checked_at desc);

-- Missed check-in alerts, written by the scheduled Edge Function (T9).
create table public.checkin_alerts (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.parents (id) on delete cascade,
  house_id uuid not null references public.houses (id) on delete cascade,
  local_date date not null,
  raised_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id),
  unique (parent_id, local_date)
);

-- Medicines -----------------------------------------------------------
create table public.medicines (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.parents (id) on delete cascade,
  house_id uuid not null references public.houses (id) on delete cascade,
  name text not null,
  dose text,
  notes text,
  times_local time[] not null default '{}',
  stock_count int check (stock_count >= 0),
  refill_alert_at int not null default 5 check (refill_alert_at >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.medicines (parent_id) where active;

create table public.medicine_doses (
  id uuid primary key default gen_random_uuid(),
  medicine_id uuid not null references public.medicines (id) on delete cascade,
  house_id uuid not null references public.houses (id) on delete cascade,
  scheduled_for timestamptz not null,
  status public.dose_status not null default 'scheduled',
  acted_at timestamptz,
  unique (medicine_id, scheduled_for)
);
create index on public.medicine_doses (house_id, scheduled_for);

-- SOS -----------------------------------------------------------------
create table public.sos_contacts (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.parents (id) on delete cascade,
  house_id uuid not null references public.houses (id) on delete cascade,
  name text not null,
  relation text,
  phone text not null,
  priority int not null default 1,   -- 1 = the number the phone dials first
  user_id uuid references auth.users (id)
);
create index on public.sos_contacts (parent_id, priority);

create table public.sos_events (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.parents (id) on delete cascade,
  house_id uuid not null references public.houses (id) on delete cascade,
  status public.sos_status not null default 'countdown',
  latitude double precision,
  longitude double precision,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  ended_by uuid references auth.users (id)
);
create index on public.sos_events (house_id, started_at desc);

-- House calendar ------------------------------------------------------
create table public.bills (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null references public.houses (id) on delete cascade,
  title text not null,               -- 'KSEB electricity'
  category text not null default 'utility'
    check (category in ('utility', 'tax', 'insurance', 'vehicle', 'gas', 'warranty', 'other')),
  provider text,
  account_ref text,
  amount_inr numeric(12, 2) check (amount_inr >= 0),
  due_date date not null,
  repeat public.bill_repeat not null default 'none',
  usual_payer uuid references auth.users (id),
  paid_at timestamptz,
  paid_by uuid references auth.users (id),
  receipt_document_id uuid,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);
create index on public.bills (house_id, due_date);

-- Document vault ------------------------------------------------------
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null references public.houses (id) on delete cascade,
  title text not null,
  category text not null default 'other'
    check (category in ('property', 'identity', 'insurance', 'health', 'vehicle', 'receipt', 'other')),
  storage_path text not null unique,  -- '<house_id>/<uuid>-<filename>' in bucket 'vault'
  mime_type text,
  size_bytes bigint,
  expires_on date,
  restricted boolean not null default false,  -- true: only uploader + document_shares can see it
  uploaded_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);
create index on public.documents (house_id);
create index on public.documents (expires_on) where expires_on is not null;

alter table public.bills
  add constraint bills_receipt_fk foreign key (receipt_document_id)
  references public.documents (id) on delete set null;

create table public.document_shares (
  document_id uuid not null references public.documents (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (document_id, user_id)
);

-- Family group activity feed -----------------------------------------
create table public.activity (
  id bigint generated always as identity primary key,
  house_id uuid not null references public.houses (id) on delete cascade,
  actor_id uuid references auth.users (id),
  kind text not null,                -- 'checkin', 'bill_paid', 'doc_added', 'sos', 'comment' ...
  body text,
  ref_table text,
  ref_id uuid,
  created_at timestamptz not null default now()
);
create index on public.activity (house_id, created_at desc);

-- Push tokens and consent --------------------------------------------
create table public.push_tokens (
  token text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('android', 'ios', 'web')),
  updated_at timestamptz not null default now()
);

-- DPDP Act 2023: record what each person agreed to and when (T16).
create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  purpose text not null,             -- 'health_data', 'documents', 'location_sos'
  policy_version text not null,
  granted boolean not null,
  created_at timestamptz not null default now()
);

-- New auth user -> profile row
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), new.phone);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
