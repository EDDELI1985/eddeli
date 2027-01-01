# WhatsEli · Conversaciones de citas

Candidato aislado del 1 de enero de 2027, basado en `7f2409fd`. No aplicar automáticamente a producción.

## Recorrido

En la cita pública del Club, «Registrar y hablar con ELI» abre la conversación en la misma pestaña después de guardar y validar la solicitud. «Registrar y abrir WhatsApp» conserva la salida existente. Una caída de chat no vuelve a insertar la reserva. Si no está disponible el almacenamiento de sesión, se conserva el comprobante y la alternativa de WhatsApp. En el carnet de socia y el formulario del estudio se ofrece la entrada después del registro habitual. El formulario del estudio conserva sus propios requisitos de acceso.

El chat de cita es una vista independiente de WhatsEli, sin sesión personal, libreta de contactos ni historial de otros usuarios. Usa una credencial aleatoria de 32 bytes en la pestaña. La dirección del chat no contiene identificadores ni credenciales. Tratar el navegador como privado, ya que el acceso depende de la posesión de esa credencial. Cerrar el chat revoca su acceso en el servidor. Cerrar la pestaña puede impedir volver a entrar. No hay recuperación por número de reserva. No usar equipos compartidos sin cerrar el chat.

El propietario ve «Chats de citas» en la pestaña general, con nombre de pila, servicio, turno, estado y contador. Puede leer, intervenir o responder directamente, lo que pausa a ELI solo en ese chat. «Devolver a ELI» reanuda las respuestas. Las conversaciones se actualizan con consultas periódicas mientras la vista está abierta. No se envían notificaciones externas.

La bienvenida y las respuestas sobre precio y horario proceden de datos registrados. Las consultas que no reconoce o que piden una gestión dejan el chat en espera del propietario. No se envían datos a Groq, no se cambian citas ni se promete disponibilidad. No hay acceso global a los chats personales de WhatsEli. El historial de citas sigue visible para el propietario al caducar la sesión de la clienta. Antes del lanzamiento, acordar plazo de conservación y borrado con el salón.

## Fronteras de acceso

1. El proyecto del Club requiere la prueba privada de la cita sin cuenta o la credencial de la socia correspondiente. Acepta registros recientes durante 30 minutos. La autorización temporal para crear el chat dura diez minutos. La prueba de carnet nunca se envía al proyecto WhatsEli.
2. La función independiente `eli-booking-entry` deriva el identificador de intercambio en el servidor y consulta el origen fijo del Club. Solo acepta el contexto que devuelve el servidor del Club. El secreto de servicio de WhatsEli no se entrega al navegador. No se permite escoger proyecto, URL, identidad ni habitación desde el cuerpo.
3. En el estudio se valida la titularidad con la sesión existente. El alta se protege con unicidad por origen y reserva. La clave de chat se guarda como huella en las tablas privadas.
4. El acceso invitado caduca en 24 horas. Los mensajes son de solo adición y se deduplican por conversación, autor e identificador de envío. La atención se serializa con bloqueo de fila. Solo el propietario identificado por las dos comprobaciones de WhatsEli puede listar e intervenir. No se acepta un rol enviado por el navegador.

## Activación futura y vuelta atrás

Requiere autorización. Volver a cotejar los dos proyectos y las funciones de propiedad antes de publicar. Aplicar `supabase/patches/eli_booking_chat_club.sql` únicamente en Club y `supabase/patches/eli_booking_chat.sql` únicamente en WhatsEli. Publicar la función independiente con el origen público de EDDELI y las credenciales gestionadas del servidor. La entrada es pública, con validación de la prueba en la función, sin alterar la verificación JWT de whatseli-chat ni otras funciones. Mantener el acceso a base de datos de cada proyecto restringido a sus respectivas claves. Validar primero con identidades de prueba, incluidas las restricciones de la cuenta propietaria real. Por último publicar los recursos de la web. Monitorizar el uso gratuito y suspender la entrada si se aproxima al límite.

Para desactivar, restaurar los recursos web de la base, retirar la función nueva y revocar los permisos de ejecución de los RPC específicos. No borrar chats ni reservas al revertir. No se han modificado los permisos de las tablas anteriores.

## Evidencia y límites de la prueba

[Prueba de aceptación 53144938117](https://github.com/EDDELI1985/eddeli/actions/runs/53144938117) en el commit `eb3eb300`, sobre el código de `bc8dad6d`. Cinco grupos correctos, sin usar datos de clientas ni secretos de producción.

- PostgreSQL y Supabase Auth locales. Inicio de sesión real con dos cuentas de prueba, control de propietario, denegación de acceso directo a tablas y a la función de alta.
- Chromium en formato móvil. Dos sesiones sin registro desde el formulario y su adaptador de Club, con reserva y conversación distintas, fecha y precio del servidor, dirección sin identificadores. Se conservó la opción de WhatsApp sin enviar un mensaje.
- Petición de ayuda, lectura de ambas filas desde el componente de la bandeja, intervención, respuesta visible en el navegador de la clienta, pausa y reanudación, limpieza de la bandeja.
- Enlace copiado en una sesión nueva, permisos de usuario ordinario, credencial incorrecta, referencia de otra sala, mensajes simultáneos con el mismo identificador, texto literal, cierre y caducidad.
- Permisos de titular del estudio y prueba de pertenencia a la tarjeta de socia en el servidor.

La ejecución usó un único servidor Supabase desechable con esquemas separados y Deno local. El formulario público, la función de comprobación del carnet, la entrada, los RPC y los componentes de chat son los del candidato. Las dependencias de catálogo, pertenencia y reconocimiento del propietario se redujeron a datos de prueba. La bandeja se montó por separado. Quedan fuera el inicio de sesión completo de la interfaz del salón, los formularios secundarios de extremo a extremo, el paso entre proyectos alojados, los navegadores físicos y la publicación. Se confirmó en modo lectura que la cuenta propietaria existente coincide en ambas comprobaciones del servidor activo.
