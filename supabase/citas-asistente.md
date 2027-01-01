# WhatsEli · respuestas automáticas y retrato de ELI

La interfaz de citas permite escribir sin casilla. Las respuestas de ELI llevan el retrato elegido y el rótulo de asistente virtual. El operador y la clienta conservan sus identificadores. En la pantalla inicial de EDDELI y en el asistente de WhatsEli se usa la misma miniatura WebP de 256 × 256 (11 892 bytes), sin cambiar el icono de instalación. El original se mantiene fuera del repositorio.

## Funcionamiento y privacidad

- El chat de citas usa la misma credencial temporal y el mismo identificador de reintento. El servidor del salón procesa el texto de la consulta. La ficha, el historial, la foto, el texto libre y la credencial de la sesión quedan fuera de la llamada al proveedor.
- La función eli-citas-dialogo acepta el canal salon. Solo forma peticiones a Groq con una instrucción fija y etiquetas de un vocabulario cerrado para belleza. El selector puede perder matices o pedir más información. Precios, horarios, cambios de cita y derivaciones se resuelven en el sistema del salón.
- Cuando no hay cuota, el proveedor tarda demasiado o el tema queda fuera del vocabulario, el chat sigue por la vía local. Se mantienen los topes de 3 intentos por minuto y 10 por sala, con 80 globales en 24 horas. Las respuestas no confirman ni cambian reservas.
- El operador tiene prioridad aunque la generación ya esté en marcha. Los mensajes anteriores permanecen guardados. La vista omite las antiguas invitaciones a activar la IA en dos respuestas predefinidas.
- En la versión anterior las recomendaciones abiertas requerían seleccionar una casilla. Al actualizar, las pestañas antiguas usan la respuesta local hasta recargarse.

## Comprobaciones

- Base de publicación `345c7f14fca50952fec86965c7abdaa121ce96b1`. Rama de pruebas `eli-citas-privadas-20270101-qa`, revisión `64278575a725c7faca6f1bb78af44d1ec4f02b3a`. [Resultados de las pruebas](https://github.com/EDDELI1985/eddeli/actions/runs/53157369268).
- Se comprobó la separación entre el perfil de ELI y un contacto del mismo nombre, las respuestas propias y la mensajería directa. La prueba de privacidad inspecciona el cuerpo enviado con un proveedor simulado. Las pruebas móviles utilizan Chromium y un entorno Supabase temporal sin clientas reales.
- Los 16 grupos pasaron. En el servidor de WhatsEli se comprobó la versión 2 con una sesión sintética de diez minutos, sin reservar ni escribir a clientas. La consulta de esmalte y vestido azul marino para una boda obtuvo respuesta de Groq con HTTP 200. Al añadir un correo ficticio se devolvió la indicación local. El operador pudo recibir y devolver el turno. Se confirmó la eliminación de la sesión sintética.

## Instalación y reversión

El parche supabase/patches/eli_citas_automaticas.sql se aplica sobre eli_citas_dialogo.sql solo en WhatsEli y sustituye dos funciones privadas. Desplegar la función eli-citas-dialogo con la validación de sesión existente, seguida de la interfaz. No se requieren cambios en la base del Club.

Para volver atrás, restaurar la interfaz de la revisión base con una versión nueva de la caché, restaurar solo las definiciones anteriores de private.eli_cita_orienta y private.eli_cita_enviar desde el parche eli_citas_dialogo.sql y desplegar de nuevo la función de la revisión base. No volver a crear tablas ni eliminar mensajes. Antes de revertir comprobar que no haya cambios posteriores en esos archivos y funciones.
