begin;
create table public.nutrisave_plans (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 week_start date not null,
 locale text not null check (locale in ('bg','ro')),
 payload jsonb not null
);
create index nutrisave_plans_created_idx on public.nutrisave_plans(created_at desc);
alter table public.nutrisave_plans enable row level security;
revoke all on public.nutrisave_plans from anon, authenticated, public;
grant select,insert,delete on public.nutrisave_plans to service_role;
create table public.nutrisave_quota (
 day date not null,
 kind text not null check(kind in ('menu','image')),
 used integer not null check(used > 0),
 primary key(day,kind)
);
alter table public.nutrisave_quota enable row level security;
revoke all on public.nutrisave_quota from anon, authenticated, public;
grant select,insert,update on public.nutrisave_quota to service_role;
create function public.nutrisave_take_quota(p_kind text) returns boolean language plpgsql security invoker set search_path = '' as $$
declare n integer;
begin
 if p_kind not in ('menu','image') then return false; end if;
 insert into public.nutrisave_quota(day,kind,used) values ((now() at time zone 'UTC')::date,p_kind,1)
 on conflict(day,kind) do update set used=public.nutrisave_quota.used+1
 where public.nutrisave_quota.used < case when p_kind='menu' then 2 else 8 end
 returning used into n;
 return n is not null;
end; $$;
revoke all on function public.nutrisave_take_quota(text) from public, anon, authenticated;
grant execute on function public.nutrisave_take_quota(text) to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('nutrisave-recipes','nutrisave-recipes',false,5242880,array['image/webp'])
on conflict(id) do nothing;
commit;