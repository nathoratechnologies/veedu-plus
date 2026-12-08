-- Veedu+ row-level security (task T4)
-- Rule: a person sees only houses they belong to. Parents (role 'parent')
-- see their own check-ins, medicines and SOS data, not bills or the vault.

-- Helpers (security definer so policies don't recurse on house_members)
create function public.is_member(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from house_members where house_id = h and user_id = auth.uid())
$$;

create function public.is_family(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from house_members
                 where house_id = h and user_id = auth.uid() and role <> 'parent')
$$;

create function public.is_admin(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from house_members
                 where house_id = h and user_id = auth.uid() and role in ('owner', 'admin'))
$$;

create function public.is_self_parent(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from parents where id = p and user_id = auth.uid())
$$;

create function public.can_see_document(d public.documents) returns boolean
language sql stable security definer set search_path = public as $$
  select is_family(d.house_id) and (
    not d.restricted
    or d.uploaded_by = auth.uid()
    or exists (select 1 from document_shares s where s.document_id = d.id and s.user_id = auth.uid())
  )
$$;

-- Turn RLS on everywhere
alter table public.profiles        enable row level security;
alter table public.houses          enable row level security;
alter table public.house_members   enable row level security;
alter table public.invites         enable row level security;
alter table public.parents         enable row level security;
alter table public.pairing_codes   enable row level security;
alter table public.checkins        enable row level security;
alter table public.checkin_alerts  enable row level security;
alter table public.medicines       enable row level security;
alter table public.medicine_doses  enable row level security;
alter table public.sos_contacts    enable row level security;
alter table public.sos_events      enable row level security;
alter table public.bills           enable row level security;
alter table public.documents       enable row level security;
alter table public.document_shares enable row level security;
alter table public.activity        enable row level security;
alter table public.push_tokens     enable row level security;
alter table public.consents        enable row level security;

-- Profiles: yourself, plus people in your houses
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or exists (
    select 1 from house_members a join house_members b on a.house_id = b.house_id
    where a.user_id = auth.uid() and b.user_id = profiles.id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Houses: created only through create_house(); members read; admins edit
create policy houses_select on public.houses for select to authenticated using (is_member(id));
create policy houses_update on public.houses for update to authenticated
  using (is_admin(id)) with check (is_admin(id));
create policy houses_delete on public.houses for delete to authenticated
  using (exists (select 1 from house_members where house_id = id and user_id = auth.uid() and role = 'owner'));

-- Members: members read the list; admins remove; anyone may leave
create policy members_select on public.house_members for select to authenticated using (is_member(house_id));
create policy members_update on public.house_members for update to authenticated
  using (is_admin(house_id)) with check (is_admin(house_id) and role <> 'owner');
create policy members_delete on public.house_members for delete to authenticated
  using ((is_admin(house_id) and role <> 'owner') or user_id = auth.uid());

-- Invites: admins only; redeemed through accept_invite()
create policy invites_all on public.invites for all to authenticated
  using (is_admin(house_id)) with check (is_admin(house_id) and created_by = auth.uid());

-- Parents: family manages; the parent reads their own row
create policy parents_select on public.parents for select to authenticated
  using (is_family(house_id) or user_id = auth.uid());
create policy parents_write on public.parents for insert to authenticated with check (is_family(house_id));
create policy parents_update on public.parents for update to authenticated
  using (is_family(house_id)) with check (is_family(house_id));
create policy parents_delete on public.parents for delete to authenticated using (is_admin(house_id));

-- Pairing codes: only through the RPCs below
create policy pairing_none on public.pairing_codes for select to authenticated using (false);

-- Check-ins: family reads; inserts go through parent_checkin() or family "mark OK"
create policy checkins_select on public.checkins for select to authenticated
  using (is_family(house_id) or is_self_parent(parent_id));
create policy checkins_family_insert on public.checkins for insert to authenticated
  with check (is_family(house_id) and via = 'family');

create policy alerts_select on public.checkin_alerts for select to authenticated using (is_family(house_id));
create policy alerts_resolve on public.checkin_alerts for update to authenticated
  using (is_family(house_id)) with check (is_family(house_id));

-- Medicines: family manages; parent reads own
create policy meds_select on public.medicines for select to authenticated
  using (is_family(house_id) or is_self_parent(parent_id));
create policy meds_insert on public.medicines for insert to authenticated with check (is_family(house_id));
create policy meds_update on public.medicines for update to authenticated
  using (is_family(house_id)) with check (is_family(house_id));
create policy meds_delete on public.medicines for delete to authenticated using (is_family(house_id));

create policy doses_select on public.medicine_doses for select to authenticated
  using (is_family(house_id) or exists (
    select 1 from medicines m where m.id = medicine_id and is_self_parent(m.parent_id)));
-- parent marks doses via mark_dose(); family can fix a dose by hand
create policy doses_family_write on public.medicine_doses for all to authenticated
  using (is_family(house_id)) with check (is_family(house_id));

-- SOS
create policy sosc_select on public.sos_contacts for select to authenticated
  using (is_family(house_id) or is_self_parent(parent_id));
create policy sosc_write on public.sos_contacts for all to authenticated
  using (is_family(house_id)) with check (is_family(house_id));

create policy sose_select on public.sos_events for select to authenticated
  using (is_family(house_id) or is_self_parent(parent_id));
-- family can close an SOS ("he's fine"); parent starts/ends via RPCs
create policy sose_update on public.sos_events for update to authenticated
  using (is_family(house_id)) with check (is_family(house_id));

-- Bills: family only
create policy bills_all on public.bills for all to authenticated
  using (is_family(house_id)) with check (is_family(house_id));

-- Documents
create policy docs_select on public.documents for select to authenticated using (can_see_document(documents));
create policy docs_insert on public.documents for insert to authenticated
  with check (is_family(house_id) and uploaded_by = auth.uid()
              and split_part(storage_path, '/', 1) = house_id::text);
create policy docs_update on public.documents for update to authenticated
  using (uploaded_by = auth.uid() or is_admin(house_id))
  with check (is_family(house_id));
create policy docs_delete on public.documents for delete to authenticated
  using (uploaded_by = auth.uid() or is_admin(house_id));

create policy shares_select on public.document_shares for select to authenticated
  using (user_id = auth.uid() or exists (
    select 1 from documents d where d.id = document_id and d.uploaded_by = auth.uid()));
create policy shares_write on public.document_shares for all to authenticated
  using (exists (select 1 from documents d where d.id = document_id and d.uploaded_by = auth.uid()))
  with check (exists (select 1 from documents d where d.id = document_id and d.uploaded_by = auth.uid()
                      and is_member(d.house_id)));

-- Activity: family reads and comments
create policy activity_select on public.activity for select to authenticated using (is_family(house_id));
create policy activity_comment on public.activity for insert to authenticated
  with check (is_family(house_id) and actor_id = auth.uid() and kind = 'comment');

-- Push tokens and consents: your own only
create policy push_own on public.push_tokens for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy consents_own on public.consents for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
