alter table public.parents add column phone text check (phone ~ '^\+?[0-9 ]{6,20}$');
