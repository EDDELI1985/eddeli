# ELI V27 · Orden 38

La candidata añade una cola al chat activo de WhatsEli. El flujo anterior sigue atendiendo las consultas habituales. Las tareas nuevas se habilitan con `ELI_V27_ENABLED=true` y solo están disponibles para la propietaria verificada por EDDELI.

## Uso

- `Tarea V27: revisa las citas de hoy, el total de cursos y matrículas y el commit de main`
- `Tarea V27 con informe: resume las citas de hoy y los totales de academia`
- `Estado tarea V27 <id>`, `Aprueba tarea V27 <id>` y `Cancela tarea V27 <id>`

Groq GPT-OSS 20B recibe el objetivo escrito para elegir entre tres lecturas fijas. Los resultados de las lecturas quedan en Supabase. La agenda usa la consulta unificada existente de EDDELI y Club ELI, con fecha de Cuba y comprobación de la fuente del Club. Academia devuelve el total de cursos y matrículas. GitHub devuelve el SHA de `main` del repositorio EDDELI. La aprobación habilita únicamente el guardado de un informe privado en WhatsEli sobre las lecturas verificadas.

Cada paso conserva su evidencia y su fecha. Tras una interrupción, el trabajador puede reclamar la tarea después de 60 segundos. El sistema limita cada paso a tres intentos, restringe la cola a ocho tareas recientes o activas y vence las tareas activas a las 24 horas. El informe y su comprobación se guardan en la misma transacción de Postgres.

## Prueba aislada

Desde la raíz del repositorio, con Node.js 24 y dependencias de prueba en un directorio temporal:

```bash
eli_v27_test_deps=$(mktemp -d)
npm install --prefix "$eli_v27_test_deps" --no-audit --no-fund @electric-sql/pglite@0.3.14
ELI_V27_TEST_DEPS="$eli_v27_test_deps" node --test supabase/tests/eli-v27-tasks.mjs
deno check supabase/functions/_shared/eli-v27-tasks.ts
```

La prueba ejecuta la migración en Postgres aislado mediante PGlite e importa el mismo punto de entrada de WhatsEli. Las respuestas HTTP de autenticación, Groq y GitHub, la agenda remota y el transporte de cron son fixtures.

## Criterio de publicación

En un entorno Supabase aislado que ya esté disponible, verifica la migración con sus dependencias existentes, el despacho real de `pg_cron` y `pg_net`, una planificación con la configuración Groq vigente y los tres perfiles autenticados. Confirma la entrega privada de una sola copia y revisa los asesores del proyecto aislado antes de publicar.

Conserva `verify_jwt` del chat. El despacho usa en Vault `eli_v27_worker_url` con la ruta completa `/functions/v1/whatseli-chat/v27-worker`, `eli_v27_worker_gateway` con el JWT de pasarela y `eli_v27_worker_secret` con el mismo secreto aleatorio que `ELI_V27_WORKER_SECRET` en la función. Usa una credencial de pasarela de mínimo privilegio y un secreto de trabajador de al menos 32 caracteres. El trabajador queda deshabilitado hasta que se activa el indicador y el secreto coincide. El despacho de la cola empieza al vencer el siguiente minuto programado.

Para pausar V27, desactiva `ELI_V27_ENABLED` y desprograma únicamente `eli-v27-tasks`. Los registros de la cola permanecen disponibles para auditoría y pueden retomarse mientras sigan vigentes.
