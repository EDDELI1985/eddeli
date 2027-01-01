-- Only public Club booking receipts. Keep cards excluded from this release.
create or replace function public.club_eli_chat_ticket(p_id uuid,p_ticket text,p_proof text default null,
 p_token text default null,p_card boolean default false) returns boolean
language plpgsql security definer set search_path='' as $$
declare
 b club.public_booking_requests%rowtype;
 mid bigint; doc jsonb; origin text; stamp timestamptz; digest bytea;
begin
 if p_card is distinct from false then return false; end if;
 if p_id is null or p_ticket is null or p_ticket !~ '^[a-f0-9]{64}$' then return false; end if;
 digest:=sha256(convert_to(p_ticket,'UTF8'));
 if nullif(p_token,'') is not null then mid:=club.member_from_token(p_token); end if;
  origin:='club';
  select * into b from club.public_booking_requests where id=p_id;
  if not found then return false; end if;
  if b.member_id is null then
   if not exists(select 1 from club.booking_card_claims where booking_id=b.id
     and p_proof ~ '^[0-9a-f]{64}$' and proof_hash=sha256(convert_to(p_proof,'UTF8'))) then return false; end if;
  elsif b.member_id is distinct from mid then return false;
  end if;
  stamp:=b.created_at;
  doc:=jsonb_build_object('name',trim(b.name),'service',split_part(b.service,'|',2),
    'slot',to_char(b.requested_date+b.requested_time,'DD/MM/YYYY HH24:MI'),'total',b.price*0.95);
 if doc is null or stamp is null or stamp<now()-interval '30 minutes' then return false; end if;
 delete from club.eli_chat_tickets where until_at<now();
 insert into club.eli_chat_tickets values(digest,origin,p_id,doc,now()+interval '10 minutes')
 on conflict do nothing;
 return exists(select 1 from club.eli_chat_tickets where ticket=digest and source=origin and booking=p_id and until_at>now());
end $$;
revoke all on function public.club_eli_chat_ticket(uuid,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.club_eli_chat_ticket(uuid,text,text,text,boolean) to anon;
notify pgrst,'reload schema';
