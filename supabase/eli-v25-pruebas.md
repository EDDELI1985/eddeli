# Pruebas obligatorias para publicar ELI V25

La publicación requiere superar todas las filas. Las pruebas parciales y las respuestas controladas se registran como evidencia de desarrollo.

| Prueba | Estado | Evidencia y criterio de aceptación |
| --- | --- | --- |
| Integridad de V24 | Superada antes de esta candidata | Respaldo exacto en `backup/whatseli-chat-v24-production-20261208`. Comprobar la versión activa tras cada despliegue de pruebas. |
| Acceso privado y presupuesto | Superada en Supabase y en navegador para Dairovis | El panel abrió con la sesión existente. La prueba transaccional rechazó una cuenta ajena y el cuarto intento diario. |
| Groq y diagnóstico real | Superada en la versión anterior del entorno privado | La sesión de Dairovis recibió HTTP 200 de Groq y datos del monitor desde Supabase. Repetir tras unificar el motor. |
| Paridad del motor | Pendiente de prueba autenticada | Ambas entradas deben importar el mismo módulo. Comparar un caso de razonamiento y uno de planificación conservando las diferencias de permisos. |
| Memoria aplicada | Pendiente de prueba autenticada | Guardar una corrección autorizada, abrir otra conversación y comprobar que el resultado incorpora la corrección. Repetir con memoria propia de Elianne y verificar aislamiento frente a una clienta. |
| Investigación | Pendiente de repetir con el filtro actualizado | La prueba real anterior devolvió documentación oficial y una fuente fuera de tema. Verificar pertinencia, contraste y enlaces. |
| Ejecución y recuperación | Superada en SQL; pendiente desde WhatsEli | Las transacciones probaron reanudación, idempotencia, aprobación y reintento acotado. Comprobar un recorrido autenticado completo. |
| Adaptación mediante Groq | Pendiente | Una evidencia nueva debe cambiar solo las etapas pendientes autorizadas. Verificar historial, límites y exclusión de acciones completadas. |
| Consultas y reparaciones | Pendiente | Validar agenda, reservas, Club, Academia, WhatsEli y notificaciones con los datos propios que correspondan a cada identidad. Comprobar aprobación y verificación posterior de las reparaciones autorizadas. |
| Regresión de V24 y restauración | Pendiente antes de publicar | Validar Dairovis, Elianne y clienta, comprobar que Gift Card sigue en pausa y conservar los archivos exactos de V24 para restauración. |
