-- Apply only to Club. A short-lived receipt proves a successful booking.
begin;
create table club.eli_chat_tickets(
 ticket bytea primary key, source text not null, booking uuid not null,
 details jsonb not null, until_at timestamptz not null, unique(source,booking)
);
alter table club.eli_chat_tickets enable row level security;
revoke all on club.eli_chat_tickets from public,anon,authenticated;
create function public.club_eli_chat_ticket(p_id uuid,p_ticket text,p_proof text default null,
 p_token text default null,p_card boolean default false) returns boolean
language plpgsql security definer set search_path='' as $$
declare
 b club.public_booking_requests%rowtype;
 mid bigint; doc jsonb; origin text; stamp timestamptz; digest bytea;
begin
 if p_id is null or p_ticket is null or p_ticket !~ '^[a-f0-9]{64}$' then return false; end if;
 digest:=sha256(convert_to(p_ticket,'UTF8'));
 if nullif(p_token,'') is not null then mid:=club.member_from_token(p_token); end if;
 if p_card then
  origin:='carnet';
  select jsonb_build_object('name',split_part(trim(verification_snapshot->>'name'),' ',1),
    'service',split_part(service,'|',2),'slot',left(preference,120),'total',verification_snapshot->>'total'),created_at
   into doc,stamp from club.appointment_requests
   where id=p_id and member_id=mid and verification_snapshot is not null;
 else
  origin:='club';
  select * into b from club.public_booking_requests where id=p_id;
  if not found then return false; end if;
  if b.member_id is null then
   if not exists(select 1 from club.booking_card_claims where booking_id=b.id
     and p_proof ~ '^[0-9a-f]{64}$' and proof_hash=sha256(convert_to(p_proof,'UTF8'))) then return false; end if;
  elsif b.member_id is distinct from mid then return false;
  end if;
  stamp:=b.created_at;
  doc:=jsonb_build_object('name',split_part(trim(b.name),' ',1),'service',split_part(b.service,'|',2),
    'slot',to_char(b.requested_date+b.requested_time,'DD/MM/YYYY HH24:MI'),'total',b.price*0.95);
 end if;
 if doc is null or stamp is null or stamp<now()-interval '30 minutes' then return false; end if;
 delete from club.eli_chat_tickets where until_at<now();
 insert into club.eli_chat_tickets values(digest,origin,p_id,doc,now()+interval '10 minutes')
 on conflict do nothing;
 return exists(select 1 from club.eli_chat_tickets where ticket=digest and source=origin and booking=p_id and until_at>now());
end $$;
create function public.club_eli_chat_context(p_ticket text) returns jsonb
language sql stable security definer set search_path='' as $$
 select details||jsonb_build_object('source',source,'booking',booking)
 from club.eli_chat_tickets where ticket=sha256(convert_to(p_ticket,'UTF8')) and until_at>now()
 and p_ticket ~ '^[a-f0-9]{64}$'
$$;
revoke all on function public.club_eli_chat_ticket(uuid,text,text,text,boolean),public.club_eli_chat_context(text) from public,anon,authenticated;
grant execute on function public.club_eli_chat_ticket(uuid,text,text,text,boolean),public.club_eli_chat_context(text) to anon,authenticated;
commit;
