# WhatsEli · Prueba controlada del 1 de enero de 2027

[Publicación 0b2f8faf](https://github.com/EDDELI1985/eddeli/commit/0b2f8faf53290778f63741d036b060f18918bda3) · [GitHub Pages](https://github.com/EDDELI1985/eddeli/actions/runs/53146535437) · [Pruebas aisladas previas](https://github.com/EDDELI1985/eddeli/actions/runs/53144938117)

## Resultado

Se comprobó la bandeja de propietario de WhatsEli en la web publicada con la sesión legítima, los dos proyectos Supabase alojados y la función independiente eli-booking-entry v1. La función whatseli-chat v40 sigue activa con JWT. Los formularios públicos de reserva y sus enlaces de WhatsApp no se cambiaron. No se contrató ningún servicio y se verificó el plan Free. La prueba consumió parte de las cuotas incluidas.

Los registros ficticios se guardan aparte. La ruta de reserva habitual dispara avisos y ocupa turnos, por lo que se evitó en esta comprobación. Solo la cuenta propietaria puede iniciar las tres pruebas. El acceso invitado al chat emplea la credencial de la pestaña sin remitir la sesión propietaria. La prueba anterior con Chromium sin cuentas complementa la comprobación alojada. En esta última se usaron pestañas distintas del mismo navegador. Se comprobó el rechazo de la página de prueba antes del inicio de sesión y de la dirección del chat en otra pestaña.

- AlbaQA a las 09:00 y BelaQA a las 10:00. El primer chat contestó 332,50 CUP y el segundo indicó su propio horario. Las dos conversaciones aparecieron en Chats, dentro de la bandeja general.
- Se pidió intervención en AlbaQA. Tras tomar el control y enviar un mensaje de prueba, ELI no respondió a la siguiente pregunta de esa conversación. En paralelo, sí contestó en BelaQA. Al devolver el control, ELI indicó las 09:00 en AlbaQA.
- La recarga conservó el chat. El cierre impidió volver a entrar por el enlace y mantuvo la consulta del historial desde la bandeja. Recuento de servidor tras el cierre de ambas pruebas, 13 mensajes en dos chats, cero solicitudes en la tabla de reservas del Club y cero avisos para esos identificadores.
- Queda ClaraQA para una comprobación privada hasta el 2 de enero a las 14:38 de Italia, 09:38 de Cuba. El permiso de iniciar pruebas caduca y cada chat se cierra al revocar el acceso o a las 24 horas. No se eliminan historiales automáticamente.

## Límites y operación

El asesor de Supabase señala funciones SECURITY DEFINER accesibles a los roles de API. Se revisó que los permisos de escritura general estén denegados, que las tablas tengan RLS sin acceso directo y que cada función requiera la prueba de acceso o la cuenta propietaria. La función de entrada pública valida el comprobante en el Club. No constituye una auditoría externa. El flujo de invitadas usa respuestas acotadas de precio y horario y deriva consultas al propietario. No remite la conversación a Groq.

Las migraciones aplicadas son eli_citas_whatseli_solo_piloto y eli_citas_club_solo_piloto. En cada proyecto se combinó el archivo base de citas con el parche controlado correspondiente en la misma transacción. No volver a aplicar los archivos de base. La autorización del sistema real de reservas está desactivada. No fusionar la rama de desarrollo con main en bloque. Una apertura posterior requiere coordinar los permisos de producción, retirar el límite de identificadores sintéticos, probar los tres formularios finales y acordar conservación y borrado. 

Para cerrar el piloto antes de la caducidad, expirar las autorizaciones y sesiones de prueba en ambos proyectos, retirar la función nueva y revocar los permisos específicos. Para revertir la bandeja, recuperar whatseli/index.html de 7f2409fd y retirar los recursos nuevos del piloto conservando registros. No cambiar las funciones anteriores.
