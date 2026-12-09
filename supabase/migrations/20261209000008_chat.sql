-- Family chat (family + home nurse), live through Supabase Realtime.
create table public.messages (
  id bigint generated always as identity primary key,
  house_id uuid not null references public.houses (id) on delete cascade,
  author_id uuid not null references auth.users (id),
  body text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index on public.messages (house_id, created_at desc);
alter table public.messages enable row level security;
create policy msg_select on public.messages for select to authenticated using (is_carer(house_id));
create policy msg_insert on public.messages for insert to authenticated
  with check (is_carer(house_id) and author_id = auth.uid());
alter publication supabase_realtime add table public.messages;
