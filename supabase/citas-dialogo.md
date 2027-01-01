# WhatsEli · Conversaciones de citas · 1 de enero de 2027

Se corrigió la derivación automática que dejaba el chat a la espera de atención humana ante cualquier pregunta desconocida. Ahora ELI resuelve las consultas habituales en el servidor. El operador conserva la prioridad de su intervención. La clienta puede volver a ELI mientras espera. La cuenta personal del salón se presenta como «Operador real» en los avisos, el chat y la vista de mensajes anteriores. Se conserva el contenido original en la base.

El catálogo de 37 servicios y los horarios proceden de club-reservas-plantilla.js. Mantener sincronizados los importes de catálogo con private.eli_cita_orienta cuando cambie el formulario. La solicitud individual conserva el total y la hora registrados. No se altera ni se confirma ninguna reserva.

La opción de Groq permanece desmarcada por defecto. Se desactiva al pasar al operador. Solo se remite al modelo la pregunta actual tras los filtros. El filtro puede omitir datos escritos libremente. Evitar datos personales. No se adjuntan ficha, foto, tokens ni historial. Si no hay autorización, la pregunta no supera el filtro o se agota el cupo, se mantiene el canal local. El límite de intentos es 3 por minuto y 10 por chat, con 80 globales por 24 horas. Las cuotas del proveedor se comparten con el resto del proyecto.

## Pruebas y publicación

[Pruebas de 940e1178](https://github.com/EDDELI1985/eddeli/actions/runs/53153608289) en Chromium móvil, Auth, PostgreSQL, PostgREST y Deno aislados. Diez grupos satisfactorios, incluidos el acceso sin registro, el historial, la intervención humana durante la generación y el reintento sin duplicar la reserva. Se probó el servidor alojado con una conversación sintética de cita sin reserva y una pregunta de estilo. El modelo respondió sobre tonos de esmalte para un vestido azul marino.

Servidor de WhatsEli con la migración eli_citas_dialogo_operador y la función eli-citas-dialogo v1. El acceso invitado se verifica mediante la credencial efímera del chat. Solo el servicio puede publicar respuestas generadas. La tabla privada de cuotas tiene RLS sin políticas de cliente intencionalmente. Para desactivar la IA externa, retirar la función de diálogo y restaurar el cliente anterior de 635252aa. Los canales locales y los historiales siguen disponibles. No volver a aplicar las migraciones iniciales.
