-- ELI V27: entrega automática de resultados privados y aviso de fallo terminal.
-- No changes to the task catalog, cron, edge function, existing permissions or booking channels.
CREATE OR REPLACE FUNCTION public.eli_v27_chat(p_actor uuid, p_action text, p_id uuid, p_objective text DEFAULT NULL::text, p_notify boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  job private.eli_v27_tasks%rowtype;
begin
  if p_actor is null or p_actor is distinct from private.eli_owner_id() then
    raise insufficient_privilege using message = 'ELI V27: owner only';
  end if;
  if p_action = 'enqueue' then
    perform pg_advisory_xact_lock(hashtextextended('eli-v27:' || p_actor, 0));
    if not exists (select 1 from private.eli_v27_tasks where id = p_id and actor = p_actor)
       and (select count(*) from private.eli_v27_tasks where actor = p_actor
            and (status in ('queued','working','approval') or created_at > now() - interval '1 hour')) >= 8 then
      return jsonb_build_object('error','limit');
    end if;
    -- A verified owner explicitly requesting a private report authorizes only its delivery.
    insert into private.eli_v27_tasks (id, actor, objective, notify_owner, approved_at)
      values (p_id, p_actor, trim(p_objective), p_notify, case when p_notify then now() else null end)
      on conflict (id) do nothing;
  end if;

  select * into job from private.eli_v27_tasks where id = p_id and actor = p_actor for update;
  if not found then return null; end if;
  if job.status in ('queued','working','approval') and job.created_at < now() - interval '24 hours' then
    update private.eli_v27_tasks set status = 'failed', lease = null, lease_until = null,
      last_error = 'expired', updated_at = now() where id = p_id returning * into job;
  elsif p_action = 'approve' and job.status = 'approval' then
    update private.eli_v27_tasks set status = 'queued', approved_at = now(), ready_at = now(), updated_at = now()
      where id = p_id returning * into job;
  elsif p_action = 'cancel' and job.status in ('queued','working','approval') then
    update private.eli_v27_tasks set status = 'cancelled', lease = null, lease_until = null, updated_at = now()
      where id = p_id returning * into job;
  end if;
  return to_jsonb(job) - array['actor','lease','lease_until'];
end;
$function$;

CREATE OR REPLACE FUNCTION public.eli_v27_worker(p_action text, p_id uuid DEFAULT NULL::uuid, p_lease uuid DEFAULT NULL::uuid, p_data jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  job private.eli_v27_tasks%rowtype;
  owner_id uuid := private.eli_owner_id();
  next_plan text[];
  step text;
  snapshot jsonb;
  daily jsonb;
  local_now timestamp := statement_timestamp() at time zone 'America/Havana';
  notice_key text;
  notice_body text;
  notice_id uuid;
begin
  if p_action = 'claim' then
    -- Expired authorizations and exhausted leases cannot become runnable again.
    update private.eli_v27_tasks set status = 'failed', lease = null, lease_until = null,
      last_error = case when actor is distinct from owner_id then 'permission' else 'expired' end,
      updated_at = now()
    where status in ('queued','working','approval') and (
      actor is distinct from owner_id or created_at < now() - interval '24 hours'
      or (status = 'working' and attempts >= 3 and lease_until <= now())
    );
    select * into job from private.eli_v27_tasks
      where actor = owner_id and ready_at <= now() and attempts < 3 and (
        status = 'queued' or (status = 'working' and lease_until <= now())
      ) order by ready_at, id limit 1 for update skip locked;
    if not found then return null; end if;
    update private.eli_v27_tasks set status = 'working', lease = gen_random_uuid(),
      lease_until = now() + interval '60 seconds', attempts = attempts + 1, updated_at = now()
      where id = job.id returning * into job;
    return to_jsonb(job);
  end if;

  select * into job from private.eli_v27_tasks
    where id = p_id and lease = p_lease and lease_until > now() and status = 'working' for update;
  if not found then return null; end if;
  if job.actor is distinct from owner_id or job.created_at < now() - interval '24 hours' then
    update private.eli_v27_tasks set status = 'failed', lease = null, lease_until = null,
      last_error = 'permission', updated_at = now() where id = job.id;
    return null;
  end if;

  step := job.plan[job.cursor + 1];
  if p_action = 'internal' and step = 'agenda' then
    -- Existing unified EDDELI/Club query. Persist only the aggregate counts.
    snapshot := private.eli_booking_evidence(local_now::date, local_now::date, local_now, true);
    daily := snapshot -> 'days' -> local_now::date::text;
    if snapshot -> 'club_verified' is distinct from 'true'::jsonb or daily is null then
      raise exception 'Agenda evidence unavailable';
    end if;
    return jsonb_build_object('day',local_now::date,'pending',daily->'pending','completed',daily->'completed',
      'to_confirm',daily->'to_confirm','club_verified',true);
  elsif p_action = 'internal' and step = 'academia' then
    return jsonb_build_object('courses',(select count(*) from public.courses),
      'enrollments',(select count(*) from public.enrollments));
  elsif p_action = 'plan' and cardinality(job.plan) = 0 then
    if jsonb_typeof(p_data) is distinct from 'array' or jsonb_array_length(p_data) not between 1 and 3 then
      raise invalid_parameter_value;
    end if;
    select array_agg(item order by ord) into next_plan
      from jsonb_array_elements_text(p_data) with ordinality as x(item,ord);
    if not (next_plan <@ array['agenda','academia','github']) or
        cardinality(next_plan) <> (select count(distinct item) from unnest(next_plan) as x(item)) then
      raise invalid_parameter_value;
    end if;
    update private.eli_v27_tasks set plan = next_plan, status = 'queued', ready_at = now(),
      attempts = 0, last_error = null where id = job.id;
  elsif p_action = 'evidence' and step is not null then
    if jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text) > 1024 then
      raise invalid_parameter_value;
    end if;
    update private.eli_v27_tasks set
      evidence = evidence || jsonb_build_array(jsonb_build_object('tool',step,'data',p_data,'checked_at',now())),
      cursor = cursor + 1, ready_at = now(), attempts = 0, last_error = null,
      status = case when job.cursor + 1 < cardinality(job.plan) then 'queued'
        when notify_owner and approved_at is null then 'approval' else 'queued' end
      where id = job.id;
  elsif p_action = 'report' and step is null and (not job.notify_owner or job.approved_at is not null)
      and job.cursor > 0 and job.cursor = cardinality(job.plan)
      and jsonb_array_length(job.evidence) = job.cursor then
    if jsonb_typeof(p_data) is distinct from 'string' or char_length(p_data #>> '{}') not between 1 and 2200 then
      raise invalid_parameter_value;
    end if;
    notice_key := 'v27-task:' || job.id;
    notice_body := p_data #>> '{}';
    notice_id := md5('eli-private-notice:' || job.actor || ':' || notice_key)::uuid;
    perform private.eli_send_private_notice(notice_key, notice_body);
    if not exists (select 1 from public.whatseli_messages where user_id = job.actor
                 and request_id = notice_id and sender = 'eli' and body = notice_body) then
      raise exception 'Private report could not be verified';
    end if;
    update private.eli_v27_tasks set status = 'completed', report_id = notice_id,
      attempts = 0, last_error = null where id = job.id;
  elsif p_action in ('retry','fail') then
    if coalesce(p_data #>> '{}','') not in ('temporary','invalid_plan','unsupported','unverified','configuration') then
      raise invalid_parameter_value;
    end if;
    update private.eli_v27_tasks set last_error = p_data #>> '{}',
      status = case when p_action = 'fail' or attempts >= 3 then 'failed' else 'queued' end,
      ready_at = now() + interval '1 minute' * attempts where id = job.id;
  else
    raise invalid_parameter_value;
  end if;
  update private.eli_v27_tasks set lease = null, lease_until = null, updated_at = now()
    where id = job.id returning * into job;
  return to_jsonb(job);
end;
$function$;

-- Notify a terminal failure once, without disclosing objectives or data to any other account.
-- The established notice function performs its own owner check and deduplicates by event key.
CREATE FUNCTION private.eli_v27_notify_failure() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  reason text;
BEGIN
  IF NEW.actor IS DISTINCT FROM private.eli_owner_id() THEN RETURN NEW; END IF;
  reason := CASE NEW.last_error
    WHEN 'unsupported' THEN 'El objetivo supera las herramientas habilitadas.'
    WHEN 'expired' THEN 'La tarea venció antes de poder completarse.'
    WHEN 'configuration' THEN 'Una conexión o configuración necesaria no está disponible.'
    WHEN 'invalid_plan' THEN 'No pude verificar un plan válido.'
    ELSE 'No pude verificar todos los pasos tras los intentos permitidos.'
  END;
  BEGIN
    PERFORM private.eli_send_private_notice('v27-task-failure:' || NEW.id,
      'Tarea ELI V27 ' || NEW.id || ' · No completada. ' || reason ||
      ' Pasos verificados: ' || NEW.cursor || ' de ' || cardinality(NEW.plan) || '.');
  EXCEPTION WHEN OTHERS THEN
    -- A notification problem must not prevent recording the terminal failure.
    RAISE WARNING 'ELI V27 failure notice could not be saved';
  END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.eli_v27_notify_failure() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER eli_v27_failure_notice AFTER UPDATE OF status ON private.eli_v27_tasks
FOR EACH ROW WHEN (NEW.status = 'failed' AND OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION private.eli_v27_notify_failure();

-- Preserve the existing authorization boundary explicitly.
REVOKE ALL ON FUNCTION public.eli_v27_chat(uuid,text,uuid,text,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.eli_v27_chat(uuid,text,uuid,text,boolean) TO service_role;
REVOKE ALL ON FUNCTION public.eli_v27_worker(text,uuid,uuid,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.eli_v27_worker(text,uuid,uuid,jsonb) TO service_role;
