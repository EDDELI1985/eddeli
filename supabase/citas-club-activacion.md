# Citas públicas del Club y WhatsEli · 1 de enero de 2027

[Acceso público](https://eddeli1985.github.io/eddeli/#citas-club-eli). La portada de Pedir citas incluye «Reservar con WhatsEli». Al final del formulario, «Registrar y hablar con ELI» guarda la misma solicitud que el canal anterior y abre WhatsEli en la misma pestaña. «Registrar y abrir WhatsApp» conserva su comportamiento. El recibo permite reintentar sin volver a registrar la cita. Un envío real puede ocupar un horario y activar los avisos ya asociados a la reserva.

Se observó que la restauración de una sesión aprobada llevaba al usuario desde el enlace de Citas a Administración o Estudiantes. Se omite la navegación automática exclusivamente en #citas-club-eli. Se comprobó la función en seis combinaciones de ruta y rol, conservando el inicio de presencia del estudiante.

## Alcance

Se mantiene el chat publicado en c75fd229 con las iniciales o la foto opcional por conversación, el logo de ELI y el traspaso al propietario. El servidor valida la prueba de la reserva o la pertenencia de la socia en cada apertura. No se envían el teléfono ni el comprobante en la URL. La clienta dispone de 24 horas en la misma pestaña como máximo. Cerrar el chat revoca su acceso. El historial sigue en la bandeja del propietario. No se activan el formulario independiente de Estudio ni el carnet separado. La respuesta automática de citas cubre el importe y el horario registrados y deriva otras consultas. No confirma el turno, no envía WhatsApp y no remite datos a Groq.

## Comprobaciones y reversión

[Pruebas del candidato 6e2e4d21](https://github.com/EDDELI1985/eddeli/actions/runs/53150641806). Chromium en formato móvil, PostgreSQL, Supabase Auth y PostgREST aislados. El catálogo y las identidades de prueba son ficticios. El control de navegación de la página principal se comprueba por separado. La prueba en el sitio publicado debe detenerse antes de registrar una reserva real.

Los parches de apertura se aplican después de los del piloto y la identidad. El permiso de alta de chat permanece reservado al servicio que valida el comprobante. Para suspender entradas, revocar execute en public.club_eli_chat_ticket(uuid,text,text,text,boolean) a anon en Club y restaurar index.html, club-reservas-plantilla.js y club-de-fans-eli.js de c75fd229. Los comprobantes previamente expedidos duran hasta diez minutos. Para una suspensión inmediata, revocar también la ejecución de public.eli_cita_bridge(jsonb,text) a service_role en WhatsEli. Preservar el historial y las citas guardadas. No reinstalar el límite de identificadores sintéticos sobre registros reales.
