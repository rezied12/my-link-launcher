create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  role text not null default 'user' check (role in ('user', 'admin')),
  banned_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.user_links (
  id uuid primary key,
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  name text not null,
  url text not null,
  cover_url text,
  created_at timestamptz not null default now()
);

alter table public.user_links add column if not exists cover_url text;

create table if not exists public.usage_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  link_name text not null,
  link_url text not null,
  occurred_at timestamptz not null default now()
);

create index if not exists usage_logs_user_occurred_idx
  on public.usage_logs (user_id, occurred_at desc);

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  chosen_username text;
begin
  chosen_username := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'username'), ''),
    split_part(new.email, '@', 1)
  );

  insert into public.profiles (id, username)
  values (new.id, chosen_username);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

alter table public.profiles enable row level security;
alter table public.user_links enable row level security;
alter table public.usage_logs enable row level security;
grant usage on schema public to authenticated;

drop policy if exists "users can read their own active profile" on public.profiles;
create policy "users can read their own active profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) and banned_at is null);

drop policy if exists "users manage their own active links" on public.user_links;
create policy "users manage their own active links"
  on public.user_links for all to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.banned_at is null
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.banned_at is null
    )
  );

drop policy if exists "users insert their own active usage logs" on public.usage_logs;
create policy "users insert their own active usage logs"
  on public.usage_logs for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.banned_at is null
    )
  );

create or replace function public.get_my_profile()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  select jsonb_build_object(
    'id', p.id,
    'username', p.username,
    'role', p.role,
    'banned', p.banned_at is not null,
    'created_at', p.created_at
  )
  into result
  from public.profiles p
  where p.id = auth.uid();

  if result is null then
    raise exception 'Profile not found';
  end if;
  if (result ->> 'banned')::boolean then
    raise exception 'This account has been banned';
  end if;
  return result;
end;
$$;

create or replace function public.admin_list_users()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and banned_at is null
  ) then
    raise exception 'Admin access required';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id,
      'username', p.username,
      'role', p.role,
      'banned', p.banned_at is not null,
      'created_at', p.created_at,
      'links', coalesce((
        select jsonb_agg(jsonb_build_object(
          'name', l.name,
          'url', l.url,
          'cover_url', l.cover_url
        ) order by l.created_at desc)
        from public.user_links l where l.user_id = p.id
      ), '[]'::jsonb),
      'history', coalesce((
        select jsonb_agg(jsonb_build_object(
          'link_name', h.link_name,
          'link_url', h.link_url,
          'occurred_at', h.occurred_at
        ) order by h.occurred_at desc)
        from public.usage_logs h where h.user_id = p.id
      ), '[]'::jsonb)
    ) order by p.created_at desc)
    from public.profiles p
  ), '[]'::jsonb);
end;
$$;

create or replace function public.admin_set_ban(target_user uuid, should_ban boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and banned_at is null
  ) then
    raise exception 'Admin access required';
  end if;

  if target_user = auth.uid() then
    raise exception 'Admins cannot ban their own account';
  end if;

  update public.profiles
  set banned_at = case when should_ban then now() else null end
  where id = target_user and role <> 'admin';
  return found;
end;
$$;

grant execute on function public.get_my_profile() to authenticated;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_set_ban(uuid, boolean) to authenticated;
revoke all on function public.get_my_profile() from public, anon;
revoke all on function public.admin_list_users() from public, anon;
revoke all on function public.admin_set_ban(uuid, boolean) from public, anon;
revoke all on function public.create_profile_for_new_user() from public, anon, authenticated;
grant select, insert, update, delete on public.user_links to authenticated;
grant insert on public.usage_logs to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'link-covers',
  'link-covers',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']::text[]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "users upload their own link covers" on storage.objects;
create policy "users upload their own link covers"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'link-covers'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "users update their own link covers" on storage.objects;
create policy "users update their own link covers"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'link-covers'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'link-covers'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "users delete their own link covers" on storage.objects;
create policy "users delete their own link covers"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'link-covers'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
