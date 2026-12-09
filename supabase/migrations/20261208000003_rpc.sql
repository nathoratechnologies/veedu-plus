-- Veedu+ server functions. Writes that need several steps or that parents
-- make go through these, so RLS stays strict on the tables.

-- Create a house and make the caller its owner
create function public.create_house(p_name text, p_place text default null, p_timezone text default 'Asia/Kolkata')
returns uuid language plpgsql security definer set search_path = public as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into houses (name, place, timezone, created_by) values (p_name, p_place, p_timezone, auth.uid())
    returning id into h;
  insert into house_members (house_id, user_id, role) values (h, auth.uid(), 'owner');
  insert into activity (house_id, actor_id, kind, body) values (h, auth.uid(), 'house_created', p_name);
  return h;
end $$;

-- Join a house with an invite link token
create function public.accept_invite(p_token text, p_relation text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare inv invites;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into inv from invites where token = p_token for update;
  if not found or inv.used_at is not null or inv.expires_at < now() then
    raise exception 'invite is invalid or expired';
  end if;
  insert into house_members (house_id, user_id, role, relation)
    values (inv.house_id, auth.uid(), inv.role, p_relation)
    on conflict (house_id, user_id) do nothing;
  update invites set used_by = auth.uid(), used_at = now() where id = inv.id;
  insert into activity (house_id, actor_id, kind) values (inv.house_id, auth.uid(), 'member_joined');
  return inv.house_id;
end $$;

-- Family member makes a 6-digit code to pair the parent's phone
create function public.create_pairing_code(p_parent uuid)
returns text language plpgsql security definer set search_path = public as $$
declare h uuid; c text;
begin
  select house_id into h from parents where id = p_parent;
  if h is null or not is_family(h) then raise exception 'not allowed'; end if;
  update pairing_codes set expires_at = now() where parent_id = p_parent and used_at is null and expires_at > now();
  loop
    c := lpad((floor(random() * 1000000))::int::text, 6, '0');
    begin
      insert into pairing_codes (code, parent_id, created_by) values (c, p_parent, auth.uid());
      exit;
    exception when unique_violation then
      -- try another code
    end;
  end loop;
  return c;
end $$;

-- Parent's phone (signed in anonymously) redeems the code once
create function public.redeem_pairing_code(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare pc pairing_codes; h uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into pc from pairing_codes where code = p_code for update;
  if not found or pc.used_at is not null or pc.expires_at < now() then
    raise exception 'code is invalid or expired';
  end if;
  update parents set user_id = auth.uid() where id = pc.parent_id returning house_id into h;
  insert into house_members (house_id, user_id, role, relation)
    values (h, auth.uid(), 'parent', 'Parent')
    on conflict (house_id, user_id) do update set role = 'parent';
  update pairing_codes set used_at = now() where code = p_code;
  insert into activity (house_id, actor_id, kind, ref_table, ref_id)
    values (h, auth.uid(), 'parent_paired', 'parents', pc.parent_id);
  return pc.parent_id;
end $$;

-- The big "I'm OK" button
create function public.parent_checkin(p_via text default 'app')
returns uuid language plpgsql security definer set search_path = public as $$
declare p parents; cid uuid;
begin
  select * into p from parents where user_id = auth.uid();
  if not found then raise exception 'this phone is not paired to a parent'; end if;
  insert into checkins (parent_id, house_id, via) values (p.id, p.house_id, p_via) returning id into cid;
  update checkin_alerts set resolved_at = now(), resolved_by = auth.uid()
    where parent_id = p.id and resolved_at is null;
  insert into activity (house_id, actor_id, kind, ref_table, ref_id)
    values (p.house_id, auth.uid(), 'checkin', 'checkins', cid);
  return cid;
end $$;

-- Parent marks a dose taken or snoozed; stock goes down on "taken"
create function public.mark_dose(p_dose uuid, p_status public.dose_status)
returns void language plpgsql security definer set search_path = public as $$
declare d medicine_doses; m medicines;
begin
  if p_status not in ('taken', 'snoozed') then raise exception 'bad status'; end if;
  select * into d from medicine_doses where id = p_dose for update;
  select * into m from medicines where id = d.medicine_id;
  if m.id is null or not (is_self_parent(m.parent_id) or is_family(m.house_id)) then
    raise exception 'not allowed';
  end if;
  update medicine_doses set status = p_status, acted_at = now() where id = p_dose;
  if p_status = 'taken' and d.status <> 'taken' and m.stock_count is not null then
    update medicines set stock_count = greatest(stock_count - 1, 0) where id = m.id;
    if m.stock_count - 1 <= m.refill_alert_at then
      insert into activity (house_id, kind, body, ref_table, ref_id)
        values (m.house_id, 'refill_needed', m.name, 'medicines', m.id);
    end if;
  end if;
end $$;

-- SOS: start (after the 5-second countdown on the phone) and end
create function public.start_sos(p_lat double precision default null, p_lng double precision default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare p parents; sid uuid;
begin
  select * into p from parents where user_id = auth.uid();
  if not found then raise exception 'this phone is not paired to a parent'; end if;
  insert into sos_events (parent_id, house_id, status, latitude, longitude)
    values (p.id, p.house_id, 'active', p_lat, p_lng) returning id into sid;
  insert into activity (house_id, actor_id, kind, ref_table, ref_id)
    values (p.house_id, auth.uid(), 'sos', 'sos_events', sid);
  return sid;
end $$;

create function public.end_sos(p_sos uuid, p_status public.sos_status default 'resolved')
returns void language plpgsql security definer set search_path = public as $$
declare s sos_events;
begin
  if p_status not in ('cancelled', 'resolved') then raise exception 'bad status'; end if;
  select * into s from sos_events where id = p_sos for update;
  if s.id is null or not (is_self_parent(s.parent_id) or is_family(s.house_id)) then
    raise exception 'not allowed';
  end if;
  update sos_events set status = p_status, ended_at = now(), ended_by = auth.uid() where id = p_sos;
end $$;

-- Mark a bill paid, optionally with a receipt in the vault; roll repeats forward
create function public.mark_bill_paid(p_bill uuid, p_receipt uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare b bills; next_due date;
begin
  select * into b from bills where id = p_bill for update;
  if b.id is null or not is_family(b.house_id) then raise exception 'not allowed'; end if;
  update bills set paid_at = now(), paid_by = auth.uid(), receipt_document_id = p_receipt where id = p_bill;
  next_due := case b.repeat
    when 'monthly' then b.due_date + interval '1 month'
    when 'bimonthly' then b.due_date + interval '2 months'
    when 'quarterly' then b.due_date + interval '3 months'
    when 'yearly' then b.due_date + interval '1 year'
    else null end;
  if next_due is not null then
    insert into bills (house_id, title, category, provider, account_ref, amount_inr, due_date, repeat, usual_payer, created_by)
      values (b.house_id, b.title, b.category, b.provider, b.account_ref, b.amount_inr, next_due, b.repeat, b.usual_payer, auth.uid());
  end if;
  insert into activity (house_id, actor_id, kind, body, ref_table, ref_id)
    values (b.house_id, auth.uid(), 'bill_paid', b.title, 'bills', b.id);
end $$;

-- Lock down: only signed-in users may call these
revoke execute on function public.create_house, public.accept_invite, public.create_pairing_code,
  public.redeem_pairing_code, public.parent_checkin, public.mark_dose, public.start_sos,
  public.end_sos, public.mark_bill_paid, public.is_member, public.is_family, public.is_admin,
  public.is_self_parent, public.can_see_document, public.handle_new_user from public, anon;
grant execute on function public.create_house, public.accept_invite, public.create_pairing_code,
  public.redeem_pairing_code, public.parent_checkin, public.mark_dose, public.start_sos,
  public.end_sos, public.mark_bill_paid, public.is_member, public.is_family, public.is_admin,
  public.is_self_parent, public.can_see_document to authenticated;
