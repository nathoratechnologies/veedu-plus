-- Count nurses separately from family accounts in the admin overview.
create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_platform_admin() then raise exception 'not allowed'; end if;
  return jsonb_build_object(
    'users', (select count(*) from auth.users),
    'family_users', (select count(distinct user_id) from house_members where role::text not in ('parent', 'nurse')),
    'nurses', (select count(distinct user_id) from house_members where role::text = 'nurse'),
    'parent_devices', (select count(*) from parents where user_id is not null),
    'houses', (select count(*) from houses),
    'parents', (select count(*) from parents),
    'checkins_today', (select count(*) from checkins where (checked_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date),
    'open_sos', (select count(*) from sos_events where status = 'active'),
    'subs', (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from
              (select plan || ':' || status as k, count(*) as n from subscriptions group by 1) x)
  );
end $$;
