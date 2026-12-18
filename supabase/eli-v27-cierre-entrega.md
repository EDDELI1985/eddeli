# ELI V27 · Cierre de entrega automática

La versión de producción mantiene las tres herramientas de lectura existentes y sus permisos. Una solicitud autenticada de la propietaria que empieza por `Tarea V27 con informe:` constituye autorización expresa para guardar ese informe de lectura en su propio WhatsEli. Una tarea V27 sin informe igualmente recibe un resumen privado de los pasos verificados al terminar. No concede autorización para reparaciones, escrituras externas ni otros usuarios.

La tarea conserva el plan, los resultados y el progreso; al terminar las lecturas vuelve a la cola para generar y verificar una única copia privada mediante el mecanismo existente. Los fallos terminales generan un aviso privado deduplicado si la cuenta propietaria continúa autorizada. Las aprobaciones históricas que no se registraron al crear la tarea mantienen el comportamiento previo, salvo reanudación explícitamente solicitada por la propietaria.

No se cambia el motor Groq, los nombres de herramientas, las credenciales, el cron, el canal de reserva ni los accesos de clientas y representantes. El mecanismo de aviso de errores no impide registrar un fallo terminal si el destino no está disponible. Si el guardado del informe falla, el trabajador mantiene el mecanismo anterior de reintentos y no afirma que el informe quedó verificado.

Pruebas: `ELI_V27_TEST_DEPS=... node --test supabase/tests/eli-v27-tasks.mjs` (11 pruebas aisladas usando el código real de entrada de WhatsEli y PGlite 0.3.14; las conexiones remotas son fixtures). Reversión: `supabase/rollback/eli_v27_auto_private_delivery.sql` restaura las definiciones previamente desplegadas y retira el trigger nuevo; no elimina tareas, evidencias ni mensajes.
