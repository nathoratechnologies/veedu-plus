-- RLS test: two families must never see each other's data.
\set ON_ERROR_STOP on
insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-00000000000a', '+971500000001'),  -- Rahul (Dubai), family A
  ('00000000-0000-0000-0000-00000000000b', '+447700000002'),  -- Anu (London), family A sibling
  ('00000000-0000-0000-0000-00000000000c', null),             -- Amma's phone (anonymous)
  ('00000000-0000-0000-0000-00000000000d', '+974500000004');  -- someone in family B

create function pg_temp.as_user(u text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u, false);
  execute 'set role authenticated';
end $$;
create function pg_temp.check(ok boolean, msg text) returns void language plpgsql as $$
begin
  if not ok then raise exception 'FAIL: %', msg; end if;
  raise notice 'PASS: %', msg;
end $$;

-- Rahul creates a house, a parent, a medicine and a bill
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select create_house('Kunnath House', 'Aluva') as h \gset
insert into parents (house_id, display_name, full_name) values (:'h', 'Amma', 'Sarala Gopalan') returning id as p \gset
insert into medicines (parent_id, house_id, name, dose, times_local, stock_count, refill_alert_at)
  values (:'p', :'h', 'Amlodipine', '5mg', '{08:00,20:00}', 5, 4) returning id as m \gset
insert into medicine_doses (medicine_id, house_id, scheduled_for) values (:'m', :'h', now()) returning id as dose \gset
insert into bills (house_id, title, amount_inr, due_date, repeat, created_by)
  values (:'h', 'KSEB electricity', 1240, '2026-12-11', 'bimonthly', auth.uid()) returning id as bill \gset
insert into documents (house_id, title, storage_path, uploaded_by, restricted)
  values (:'h', 'Title deed', :'h' || '/deed.pdf', auth.uid(), true) returning id as doc \gset
insert into invites (house_id, created_by) values (:'h', auth.uid()) returning token as tok \gset
select create_pairing_code(:'p') as code \gset
reset role;

-- Anu joins with the invite
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select accept_invite(:'tok', 'Daughter');
select pg_temp.check((select count(*) from bills) = 1, 'sibling sees house bills');
select pg_temp.check((select count(*) from documents) = 0, 'sibling cannot see restricted deed until shared');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into document_shares values (:'doc', '00000000-0000-0000-0000-00000000000b');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select count(*) from documents) = 1, 'sibling sees deed after share');
reset role;

-- Amma's phone pairs and checks in
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select redeem_pairing_code(:'code');
select parent_checkin();
select mark_dose(:'dose', 'taken');
select pg_temp.check((select count(*) from medicines) = 1, 'parent sees own medicines');
select pg_temp.check((select count(*) from bills) = 0, 'parent does not see bills');
select pg_temp.check((select count(*) from documents) = 0, 'parent does not see vault');
select start_sos(9.9312, 76.2673) as sos \gset
reset role;

-- Rahul sees the check-in, the refill alert and the SOS
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from checkins) = 1, 'family sees check-in');
select pg_temp.check((select stock_count from medicines) = 4, 'stock went down on taken dose');
select pg_temp.check(exists (select 1 from activity where kind = 'refill_needed'), 'refill alert raised');
select pg_temp.check((select status from sos_events) = 'active', 'family sees active SOS');
select end_sos(:'sos', 'resolved');
select mark_bill_paid(:'bill');
select pg_temp.check((select count(*) from bills where paid_at is null and due_date = '2027-02-11') = 1, 'bimonthly bill rolled forward');
reset role;

-- Family B sees nothing of family A
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.check((select count(*) from houses) = 0, 'outsider sees no houses');
select pg_temp.check((select count(*) from parents) = 0, 'outsider sees no parents');
select pg_temp.check((select count(*) from checkins) = 0, 'outsider sees no check-ins');
select pg_temp.check((select count(*) from medicines) = 0, 'outsider sees no medicines');
select pg_temp.check((select count(*) from bills) = 0, 'outsider sees no bills');
select pg_temp.check((select count(*) from documents) = 0, 'outsider sees no documents');
select pg_temp.check((select count(*) from activity) = 0, 'outsider sees no activity');
do $$ begin
  insert into bills (house_id, title, due_date, created_by)
    select id, 'hack', '2027-01-01', auth.uid() from houses limit 1;
  perform pg_temp.check(true, 'outsider insert found no house to target');
end $$;
select set_config('t.house', :'h', false);
do $$ begin
  insert into bills (house_id, title, due_date, created_by)
    values (current_setting('t.house')::uuid, 'hack', '2027-01-01', auth.uid());
  raise exception 'FAIL: outsider wrote a bill into family A';
exception when others then
  if sqlerrm like 'FAIL%' then raise; end if;
  raise notice 'PASS: outsider cannot write into a known house id';
end $$;
do $$ begin
  perform create_pairing_code((select id from parents limit 1));
  raise exception 'FAIL: outsider made a pairing code';
exception when others then
  if sqlerrm like 'FAIL%' then raise; end if;
  raise notice 'PASS: outsider cannot make pairing codes';
end $$;
do $$ begin
  perform parent_checkin();
  raise exception 'FAIL: outsider checked in';
exception when others then
  if sqlerrm like 'FAIL%' then raise; end if;
  raise notice 'PASS: unpaired phone cannot check in';
end $$;
reset role;
\echo ALL RLS TESTS PASSED
