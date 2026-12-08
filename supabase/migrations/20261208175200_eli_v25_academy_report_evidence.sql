CREATE OR REPLACE FUNCTION public.eli_internal_diagnostics(p_area text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare report jsonb; limits text;
begin
 if not private.eli_control_is_owner() then raise insufficient_privilege; end if;
 case p_area
 when 'access' then
  report:=jsonb_build_object(
   'Altas sin confirmar en 24 h',(select count(*) from auth.users where created_at>=now()-interval '24 hours' and email_confirmed_at is null),
   'Cuentas confirmadas sin perfil EDDELI',(select count(*) from auth.users u where u.email_confirmed_at is not null and not exists(select 1 from public.profiles p where p.id=u.id)),
   'Perfiles pendientes de aprobación',(select count(*) from public.profiles where approval_status='pending'));
  limits:='Estos estados separan confirmación, alta de perfil y aprobación. No identifican contraseñas incorrectas ni el motivo de un registro individual.';
 when 'academy' then
  report:=jsonb_build_object(
   'Cursos publicados sin módulos publicados',(select count(*) from public.courses c where c.published and not exists(select 1 from public.academy_modules m where m.course_id=c.id and m.published)),
   'Matrículas pendientes de aprobación',(select count(*) from public.enrollments where status='pending'),
   'Certificados sin curso vinculado',(select count(*) from public.certificates c where c.course_id is null),
   'Certificados emitidos',(select count(*) from public.certificates),
   'Evaluaciones registradas',(select count(*) from public.assessments),
   'Intentos de evaluación registrados',(select count(*) from public.assessment_attempts));
  limits:='Los conteos de evaluaciones e intentos describen registros. La experiencia individual de una alumna requiere comprobación separada.';
 when 'delivery' then
  report:=private.eli_investigate_plan('delivery')->'resultados'||jsonb_build_object(
   'Último despacho push registrado',(select max(last_sent) from private.whatseli_push_devices),
   'Entregas push registradas por servidor',(select coalesce(sum(delivered),0) from private.whatseli_push_devices),
   'Última ejecución de la tarea push',(select r.status from cron.job_run_details r join cron.job j using(jobid) where j.jobname='whatseli-push-dispatch' order by r.runid desc limit 1));
  limits:='El registro del servidor no confirma que el aviso se haya mostrado en un teléfono. Un mensaje sin acuse no demuestra que haya fallado.';
 when 'resources' then
  report:=coalesce((select jsonb_build_object('Medición Groq',observed_at,'HTTP Groq',http_status,'Solicitudes restantes informadas',remaining_requests,'Tokens restantes informados',remaining_tokens) from private.eli_groq_quota where owner_id=auth.uid()),'{}');
  limits:='Groq informa saldos de ventanas de cuota, no facturación. Supabase y GitHub no exponen aquí el consumo del plan.';
 else raise invalid_parameter_value;
 end case;
 return jsonb_build_object('consultado',now(),'resultados',report,'limites',limits);
end $function$;
