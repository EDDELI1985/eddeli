create table club.eli_club_tool_audit (
 request_id uuid primary key,
 executed_at timestamptz not null default now(),
 outcome text not null check(outcome in ('found','not_found'))
);
alter table club.eli_club_tool_audit enable row level security;
revoke all on club.eli_club_tool_audit from public,anon,authenticated;
create function public.eli_club_member_audited(p_member bigint,p_request uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare report jsonb;
begin
 if p_member<=0 or p_request is null then raise invalid_parameter_value; end if;
 report:=public.eli_club_member_snapshot(p_member);
 insert into club.eli_club_tool_audit(request_id,outcome)
 values(p_request,case when report is null then 'not_found' else 'found' end) on conflict do nothing;
 return report;
end $$;
revoke all on function public.eli_club_member_audited(bigint,uuid) from public,anon,authenticated;
grant execute on function public.eli_club_member_audited(bigint,uuid) to service_role;