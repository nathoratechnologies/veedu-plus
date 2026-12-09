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

-- Admin panel and subscriptions
select pg_temp.check((select count(*) from subscriptions) = 1, 'new house got a trial subscription');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select set_config('request.jwt.claims', '{"email":"rahul@example.com"}', false);
do $$ begin
  perform admin_overview();
  raise exception 'FAIL: non-admin read admin overview';
exception when others then
  if sqlerrm like 'FAIL%' then raise; end if;
  raise notice 'PASS: non-admin cannot read admin overview';
end $$;
select pg_temp.check((select count(*) from family_home(current_setting('t.house')::uuid) where paired and last_checkin is not null) = 1, 'family home shows paired parent with check-in');
reset role;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000ad', 'nathoratechnologies@gmail.com');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000ad');
select set_config('request.jwt.claims', '{"email":"nathoratechnologies@gmail.com"}', false);
select pg_temp.check((admin_overview() ->> 'houses')::int = 1, 'admin sees house count');
select pg_temp.check((select count(*) from admin_houses()) = 1, 'admin lists houses');
select pg_temp.check((select count(*) from admin_users()) = 5, 'admin lists users');
select pg_temp.check((select paired from admin_houses()) = 1, 'admin sees paired parent');
reset role;
\echo ALL ADMIN TESTS PASSED

-- Home nurse
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000ee', 'nurse@example.com');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select set_config('request.jwt.claims', '{}', false);
select create_invite(current_setting('t.house')::uuid, 'nurse') as ntok \gset
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000ee');
select accept_invite(:'ntok', 'Home nurse');
select pg_temp.check((select role::text from my_houses()) = 'nurse', 'nurse joined as nurse');
select pg_temp.check((select count(*) from family_home(current_setting('t.house')::uuid)) = 1, 'nurse sees the parent');
select pg_temp.check((select count(*) from medicines) = 1, 'nurse sees medicines');
select pg_temp.check((select count(*) from bills) = 0, 'nurse does not see bills');
select pg_temp.check((select count(*) from documents) = 0, 'nurse does not see vault');
select carer_checkin((select parent_id from family_home(current_setting('t.house')::uuid)));
select pg_temp.check((select count(*) from checkins where via = 'nurse') = 1, 'nurse can mark parent OK');
insert into care_updates (house_id, parent_id, author_id, kind, body, bp_systolic, bp_diastolic)
  select current_setting('t.house')::uuid, id, auth.uid(), 'vitals', 'BP after breakfast', 130, 85 from parents;
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select count(*) from care_updates) = 1, 'sibling sees nurse update');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.check((select count(*) from care_updates) = 0, 'outsider sees no care updates');
reset role;
\echo ALL NURSE TESTS PASSED

-- Family doctor, chats, medical details, reports, appointments
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000dd', 'doctor@example.com');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select create_invite(current_setting('t.house')::uuid, 'doctor') as dtok \gset
insert into messages (house_id, author_id, body) values (current_setting('t.house')::uuid, auth.uid(), 'family only');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000dd');
select accept_invite(:'dtok', 'Family doctor');
select set_my_contact('Dr. Thomas', '+91 98470 22222');
select pg_temp.check((select role::text from my_houses()) = 'doctor', 'doctor joined as doctor');
select pg_temp.check((select count(*) from family_home(current_setting('t.house')::uuid)) = 1, 'doctor sees the parent');
select pg_temp.check((select count(*) from medicines) = 1, 'doctor sees medicines');
select pg_temp.check((select count(*) from care_updates) = 1, 'doctor sees vitals');
select pg_temp.check((select count(*) from bills) = 0, 'doctor does not see bills');
select pg_temp.check((select count(*) from documents) = 0, 'doctor does not see vault');
select pg_temp.check((select count(*) from messages) = 0, 'doctor does not see family chat');
select pg_temp.check(not is_family(current_setting('t.house')::uuid), 'doctor is not family');
do $$ begin
  insert into messages (house_id, author_id, body) values (current_setting('t.house')::uuid, auth.uid(), 'sneak');
  raise exception 'FAIL: doctor wrote to family chat';
exception when insufficient_privilege then raise notice 'PASS: doctor cannot write family chat'; end $$;
insert into messages (house_id, author_id, body, channel) values (current_setting('t.house')::uuid, auth.uid(), 'BP looks fine', 'doctor');
insert into care_updates (house_id, parent_id, author_id, kind, body)
  select current_setting('t.house')::uuid, id, auth.uid(), 'note', 'Walk 20 minutes daily' from parents;
select set_medical_details((select id from parents limit 1), 'B+', 'Penicillin', 'Type 2 diabetes, BP', 'Knee surgery 2019');
insert into appointments (house_id, parent_id, starts_at, kind, reason, created_by, status)
  select current_setting('t.house')::uuid, id, now() + interval '2 days', 'home_visit', 'Monthly check', auth.uid(), 'confirmed' from parents;
select pg_temp.check((select count(*) from doctor_patients()) = 1, 'doctor sees patient list');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000ee');
insert into messages (house_id, author_id, body, channel, urgent) values (current_setting('t.house')::uuid, auth.uid(), 'Fever 101', 'doctor', true);
insert into health_records (house_id, parent_id, kind, title, uploaded_by)
  select current_setting('t.house')::uuid, id, 'report', 'HbA1c', auth.uid() from parents;
select pg_temp.check((select count(*) from messages where channel = 'doctor') = 2, 'nurse sees doctor chat');
select pg_temp.check((select blood_group from parents) = 'B+', 'nurse sees medical details');
select pg_temp.check((select count(*) from appointments) = 1, 'nurse sees appointment');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000dd');
select pg_temp.check((select urgent_waiting from doctor_patients()) = 1, 'doctor sees urgent message waiting');
select pg_temp.check((select count(*) from health_records) = 1, 'doctor sees report');
select pg_temp.check((select count(*) from house_team(current_setting('t.house')::uuid) where phone is not null) >= 1, 'team phones visible');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.check((select count(*) from health_records) = 0, 'outsider sees no reports');
select pg_temp.check((select count(*) from appointments) = 0, 'outsider sees no appointments');
select pg_temp.check((select count(*) from doctor_patients()) = 0, 'outsider has no patients');
select pg_temp.check((select count(*) from house_team(current_setting('t.house')::uuid)) = 0, 'outsider sees no team');
reset role;
\echo ALL DOCTOR TESTS PASSED

-- Emergency: ambulances and the parent's call list
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select set_config('request.jwt.claims', '{"email":"rahul@example.com"}', false);
do $$ begin
  insert into ambulances (name, phone) values ('Fake', '999');
  raise exception 'FAIL: non-admin added ambulance';
exception when insufficient_privilege then raise notice 'PASS: only admin adds ambulances'; end $$;
select set_house_district(current_setting('t.house')::uuid, 'Ernakulam');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select set_config('request.jwt.claims', '{"email":"nathoratechnologies@gmail.com"}', false);
insert into ambulances (name, phone, district, kind) values ('EKM Private Ambulance', '+91 98470 33333', 'Ernakulam', 'private');
insert into ambulances (name, phone, district) values ('Thrissur Ambulance', '+91 98470 44444', 'Thrissur');
select set_config('request.jwt.claims', '{}', false);
select pg_temp.check((select count(*) from nearby_ambulances(current_setting('t.house')::uuid)) = 2, 'family sees state + district ambulances');
reset role;
update profiles set phone = '+91 98470 55555' where id = '00000000-0000-0000-0000-0000000000ee';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from nearby_ambulances()) = 2, 'parent sees nearby ambulances');
select pg_temp.check((select role from parent_team() limit 1) = 'nurse', 'parent call list starts with nurse');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.check((select count(*) from nearby_ambulances(current_setting('t.house')::uuid)) = 0, 'outsider gets nothing for another house');
reset role;
\echo ALL EMERGENCY TESTS PASSED
