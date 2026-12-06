create function public.eli_club_health_snapshot() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('consultado',now(),'resultados',jsonb_build_object(
 'Socias registradas',(select count(*) from club.members),
 'Membresías por estado',(select coalesce(jsonb_object_agg(membership_state,n),'{}') from (select coalesce(membership_state::text,'sin estado') membership_state,count(*) n from club.members group by 1) x),
 'Socias con contraseña configurada',(select count(*) from club.members where password_hash is not null),
 'Socias con bloqueo temporal de acceso',(select count(*) from club.members where login_retry_at>now()),
 'Solicitudes de tarjeta registradas',(select count(*) from club.booking_card_claims),
 'Solicitudes de tarjeta sin cita vinculada',(select count(*) from club.booking_card_claims c left join club.public_booking_requests b on b.id=c.booking_id where b.member_id is null),
 'Escaneos QR registrados',(select count(*) from club.qr_stamp_scans),
 'Aprobaciones de sello registradas',(select count(*) from club.booking_stamp_approvals),
 'Visitas registradas',(select count(*) from club.visits),
 'Visitas con pago registrado',(select count(*) from club.visits where paid_at is not null),
 'Visitas con premio canjeado',(select count(*) from club.visits where redeemed_reward is not null and redeemed_reward::text not in ('','false','none')),
 'Beneficios históricos registrados',(select count(*) from club.reward_transition),
 'Solicitudes de cita públicas',(select count(*) from club.public_booking_requests),
 'Solicitudes de cita vinculadas a una socia',(select count(*) from club.public_booking_requests where member_id is not null)
 ),'limites','Las solicitudes y visitas son registros distintos; el pago registrado no equivale por sí solo a asistencia confirmada. Una contraseña configurada no equivale a tarjeta activada. Los escaneos y las aprobaciones no se suman como sellos únicos.');
$$;
revoke all on function public.eli_club_health_snapshot() from public,anon,authenticated;
grant execute on function public.eli_club_health_snapshot() to service_role;