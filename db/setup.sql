-- Kings AR shared records. Run once in the Supabase SQL editor of the project the app points at.
-- Safe to run again: it only creates what is missing and re-states the rules.

create table if not exists public.settings (key text primary key, value text not null);
alter table public.settings enable row level security;          -- no policies: nobody reads it through the app

create table if not exists public.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  name text not null default '',
  approved boolean not null default false,
  can_write boolean not null default false,
  is_owner boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.members add column if not exists commercial boolean not null default false;   -- office sign-ins: tender figures, hours, job cards, planner
alter table public.members enable row level security;

create table if not exists public.docs (
  path text primary key,
  data jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.docs enable row level security;

-- who is asking
create or replace function public.is_approved() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from members where user_id = auth.uid() and approved) $$;
create or replace function public.can_write() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from members where user_id = auth.uid() and approved and can_write) $$;
create or replace function public.is_owner() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from members where user_id = auth.uid() and approved and is_owner) $$;

create or replace function public.sees_commercial() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from members where user_id = auth.uid() and approved and (commercial or is_owner)) $$;
-- records a workshop sign-in is never sent and cannot write
create or replace function public.is_commercial(p text) returns boolean language sql immutable as
$$ select p like 'planner/%' or p ~ '^jobs/[^/]+/(tender|time|jc)/' $$;

-- every new sign-in gets a row that waits for approval; only the owner's email is approved straight away
create or replace function public.new_member() returns trigger language plpgsql security definer set search_path = public as $$
declare boss boolean := lower(new.email) = lower(coalesce((select value from settings where key = 'owner_email'), ''));
begin
  insert into members (user_id, email, approved, can_write, is_owner, commercial)
  values (new.id, coalesce(new.email, ''), boss, boss, boss, boss)
  on conflict (user_id) do nothing;
  return new;
end $$;
drop trigger if exists kings_new_member on auth.users;
create trigger kings_new_member after insert on auth.users for each row execute function public.new_member();

-- the owner can approve, limit or remove people, but nobody can hand out or take away ownership through the app
create or replace function public.guard_member() returns trigger language plpgsql as $$
begin
  if new.is_owner is distinct from old.is_owner or new.user_id <> old.user_id or new.email <> old.email then raise exception 'not allowed'; end if;
  if old.is_owner and (not new.approved or not new.can_write) then raise exception 'the owner keeps full access'; end if;
  return new;
end $$;
drop trigger if exists kings_guard_member on public.members;
create trigger kings_guard_member before update on public.members for each row execute function public.guard_member();

create or replace function public.set_my_name(n text) returns void language sql security definer set search_path = public as
$$ update members set name = left(coalesce(n, ''), 60) where user_id = auth.uid() $$;

create or replace function public.stamp_doc() returns trigger language plpgsql as $$
begin new.updated_at := now(); new.updated_by := auth.uid(); return new; end $$;
drop trigger if exists kings_stamp_doc on public.docs;
create trigger kings_stamp_doc before insert or update on public.docs for each row execute function public.stamp_doc();

-- rules
drop policy if exists members_read on public.members;
create policy members_read on public.members for select to authenticated using (user_id = auth.uid() or public.is_approved());
drop policy if exists members_owner on public.members;
create policy members_owner on public.members for update to authenticated using (public.is_owner()) with check (public.is_owner());

drop policy if exists docs_read on public.docs;
create policy docs_read on public.docs for select to authenticated using (public.is_approved() and (public.sees_commercial() or not public.is_commercial(path)));
drop policy if exists docs_add on public.docs;
create policy docs_add on public.docs for insert to authenticated with check (public.can_write() and (public.sees_commercial() or not public.is_commercial(path)));
drop policy if exists docs_change on public.docs;
create policy docs_change on public.docs for update to authenticated using (public.can_write() and (public.sees_commercial() or not public.is_commercial(path))) with check (public.can_write() and (public.sees_commercial() or not public.is_commercial(path)));

revoke all on public.settings, public.members, public.docs from anon;
revoke all on public.settings from authenticated;
grant select, update on public.members to authenticated;
grant select, insert, update on public.docs to authenticated;
grant execute on function public.is_approved(), public.can_write(), public.is_owner(), public.sees_commercial(), public.is_commercial(text) to authenticated;
revoke execute on function public.set_my_name(text) from anon, public;
grant execute on function public.set_my_name(text) to authenticated;

-- pictures, drawings and job models
insert into storage.buckets (id, name, public) values ('files', 'files', false) on conflict (id) do nothing;
drop policy if exists kings_files_read on storage.objects;
create policy kings_files_read on storage.objects for select to authenticated using (bucket_id = 'files' and public.is_approved());
drop policy if exists kings_files_add on storage.objects;
create policy kings_files_add on storage.objects for insert to authenticated with check (bucket_id = 'files' and public.can_write());
drop policy if exists kings_files_change on storage.objects;
create policy kings_files_change on storage.objects for update to authenticated using (bucket_id = 'files' and public.can_write()) with check (bucket_id = 'files' and public.can_write());

drop policy if exists kings_files_remove on storage.objects;
create policy kings_files_remove on storage.objects for delete to authenticated using (bucket_id = 'files' and public.can_write());

-- live updates to the other devices
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'docs') then
    alter publication supabase_realtime add table public.docs;
  end if;
end $$;
