create or replace function private.whatseli_queue_push()
returns trigger language plpgsql security definer set search_path='' as $$
declare recipient uuid; queued integer;
begin
 if tg_table_name='whatseli_messages' then
  if new.sender<>'eli' then return new;end if;
  recipient:=new.user_id;
 else
  select case when t.a=new.sender_id then t.b when t.b=new.sender_id then t.a end into recipient from public.whatseli_threads t where t.id=new.thread_id and not t.a_block and not t.b_block;
 end if;
 if recipient is not null then
  update private.whatseli_push_devices set pending=pending+1 where user_id=recipient and updated_at>now()-interval '90 days';
  get diagnostics queued=row_count;
  if queued>0 then
   begin
    perform private.whatseli_push_tick();
   exception when others then
    raise warning 'WhatsEli immediate push unavailable; queued for retry';
   end;
  end if;
 end if;
 return new;
exception when others then raise warning 'WhatsEli push queue unavailable; message preserved';return new;
end$$;
revoke all on function private.whatseli_queue_push() from public,anon,authenticated;
