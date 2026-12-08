# Pruebas obligatorias para publicar ELI V25

La publicación requiere superar las diez pruebas. Revisión del 8 de diciembre de 2026.

| Prueba | Estado | Evidencia y criterio de aceptación |
| --- | --- | --- |
| Integridad de V24 | Superada | Supabase devuelve `whatseli-chat` v24 activa. Comparé el contenido exacto de `index.ts` y `admin-tools.ts` con `backup/whatseli-chat-v24-production-20261208`. Coinciden ambos archivos. |
| Acceso privado y presupuesto | Superada | Dairovis usó su sesión existente. El 8 de diciembre se autorizaron dos consultas adicionales solo para su cuenta y con vencimiento automático. Tras ambas, Supabase confirmó que el límite original de tres estaba restablecido y el contador conservaba cinco consultas. |
| Groq y diagnóstico real | Validación parcial en v4 | Desde la sesión real de Dairovis, Groq devolvió HTTP 200 al explicar cómo distinguir hipótesis y hechos al revisar un aviso tardío. El diagnóstico de Supabase quedó verificado antes de la unificación y aún debe repetirse en v4. |
| Paridad del motor | Pendiente de prueba autenticada | Ambas entradas importan el mismo módulo y los 49 símbolos exportados cubren sus importaciones. Los tres archivos de la función de pruebas v4 coinciden con la rama. Falta comparar razonamiento y planificación en sesión real. |
| Memoria aplicada | Pendiente | La prueba de código anterior confirmó que una corrección llega al planificador. Falta comprobar su aplicación por Groq en otra conversación con Dairovis, luego con memoria propia de Elianne y una clienta. La clienta todavía está fuera del acceso a la prueba. |
| Investigación | Superada para el caso de regresión | La sesión real de Dairovis consultó RLS con la v4 el 8 de diciembre. El filtro devolvió exclusivamente dos documentos oficiales de Supabase sobre seguridad de tokens y rendimiento de RLS. La fuente ajena observada en la prueba anterior ya no apareció. |
| Ejecución y recuperación | Pendiente desde WhatsEli | Las transacciones anteriores probaron reanudación, idempotencia, aprobación y reintento acotado. La revisión de la entrada de pruebas confirmó que solo propone planes y no llama al motor de tareas persistentes. |
| Adaptación mediante Groq | Fallida en la revisión de alcance | Existe adaptación determinista ante incidencias del monitor, pero la candidata aún no conecta el resultado de una etapa con Groq para revisar las siguientes. No hay recorrido de extremo a extremo que probar para este criterio. |
| Consultas y reparaciones | Validación parcial | En Supabase, el rol autenticado de Dairovis consultó el monitor y diagnósticos de Academia y notificaciones. Elianne consultó la agenda. Una clienta no pudo acceder a la agenda administrativa ni al diagnóstico de Academia. Falta comprobar consultas propias y reparaciones desde las sesiones correspondientes. |
| Regresión de V24 y restauración | Validación parcial | V24 sigue activa, el respaldo coincide archivo por archivo, las consultas programadas a Elianne están activas y Gift Card sigue deshabilitada. Los tres roles respondieron según lo esperado en Supabase. Falta la regresión desde las tres sesiones de WhatsEli. |
