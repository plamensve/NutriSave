begin;
alter table public.nutrisave_quota drop constraint nutrisave_quota_kind_check;
alter table public.nutrisave_quota add constraint nutrisave_quota_kind_check check(kind in ('research','menu','image'));
create or replace function public.nutrisave_take_quota(p_kind text) returns boolean language plpgsql security invoker set search_path = '' as $$
declare n integer;
begin
 if p_kind not in ('research','menu','image') then return false; end if;
 insert into public.nutrisave_quota(day,kind,used) values ((now() at time zone 'UTC')::date,p_kind,1)
 on conflict(day,kind) do update set used=public.nutrisave_quota.used+1
 where public.nutrisave_quota.used < case when p_kind='image' then 8 else 2 end
 returning used into n;
 return n is not null;
end; $$;
revoke all on function public.nutrisave_take_quota(text) from public, anon, authenticated;
grant execute on function public.nutrisave_take_quota(text) to service_role;
create table public.nutrisave_research (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 payload jsonb not null
);
alter table public.nutrisave_research enable row level security;
revoke all on public.nutrisave_research from anon, authenticated, public;
grant select,insert,delete on public.nutrisave_research to service_role;
commit;