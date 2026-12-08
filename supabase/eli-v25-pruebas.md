# Pruebas obligatorias para publicar ELI V25

La publicación requiere superar las diez pruebas. Revisión del 8 de diciembre de 2026.

| Prueba | Estado | Evidencia y criterio de aceptación |
| --- | --- | --- |
| Integridad de V24 | Superada | Supabase devuelve `whatseli-chat` v24 activa. Comparé el contenido exacto de `index.ts` y `admin-tools.ts` con `backup/whatseli-chat-v24-production-20261208`. Coinciden ambos archivos. |
| Acceso privado y presupuesto | Superada | la administradora usó su sesión existente. El 8 de diciembre se autorizaron dos consultas adicionales solo para su cuenta y con vencimiento automático. Tras ambas, Supabase confirmó que el límite original de tres estaba restablecido. |
| Groq y diagnóstico real | Superada | Groq eligió `diagnostico` en la sesión administrativa. El monitor y `eli_internal_diagnostics('access')` respondieron HTTP 200. La respuesta incluyó tres métricas de Supabase Auth y dejó la causa del fallo sin verificar. |
| Paridad del motor | Superada en el recorrido administrativo autenticado | El motor desplegado en la prueba coincide byte por byte con el módulo compartido que importa el chat candidato. La consulta en lenguaje natural seleccionó la herramienta permitida, verificó evidencia operativa y mantuvo la hipótesis separada. |
| Memoria aplicada | Superada | Groq aplicó la corrección guardada de la administradora en dos sesiones y las correcciones propias de representante y clienta en Supabase Auth local. Aislamiento y persistencia verificados. |
| Investigación | Superada para el caso de regresión | La sesión real de la administradora consultó RLS con la v4 el 8 de diciembre. El filtro devolvió exclusivamente dos documentos oficiales de Supabase sobre seguridad de tokens y rendimiento de RLS. La fuente ajena observada en la prueba anterior ya no apareció. |
| Ejecución y recuperación | Superada en el entorno privado para la administradora | El 8 de diciembre, la sesión autenticada ejecutó agenda y reanudó la misma tarea de prueba para consultar incidencias. Supabase confirmó dos evidencias persistentes en la tarea de prueba. La prueba SQL revertida confirmó aislamiento entre cuentas y rechazo de la repetición de una etapa completada. Falta regresión con las demás sesiones. |
| Adaptación mediante Groq | Superada en el entorno privado y en el ejecutor normal aislado | La función privada v5 puede evaluar la última evidencia, incorporar una sola herramienta autorizada y dejar constancia de la hipótesis. Una prueba SQL revertida insertó y ejecutó una etapa adicional, preservó la evidencia previa y rechazó repetirla. En la sesión real de la administradora se ejecutó el plan original sin registrar una propuesta nueva. La ruta candidata ya reutiliza el planificador privado al reanudar. Las comprobaciones locales con dependencias simuladas validaron el filtrado de la evidencia, la restricción por rol y el rechazo de una segunda adaptación. La migración pasó en PostgreSQL temporal de GitHub Actions con datos ficticios. Se comprobaron los permisos de ejecución, el aislamiento entre cuentas, la conservación de evidencia, el orden del plan y el rechazo de una segunda adaptación. La verificación autenticada posterior quedó registrada en la sección de adaptación con telemetría. |
| Consultas y reparaciones | Validación parcial | En Supabase, el rol autenticado de la administradora consultó el monitor y diagnósticos de Academia y notificaciones. la representante consultó la agenda. Una clienta no pudo acceder a la agenda administrativa ni al diagnóstico de Academia. Falta comprobar consultas propias y reparaciones desde las sesiones correspondientes. |
| Regresión de V24 y restauración | Validación parcial | V24 sigue activa, el respaldo coincide archivo por archivo, las consultas programadas a la representante están activas y Gift Card sigue deshabilitada. Los tres roles respondieron según lo esperado en Supabase. Falta la regresión desde las tres sesiones de WhatsEli. |

## Validación final

- El inventario del despliegue confirma V24 activa y la función privada de prueba disponible. La candidata queda sin publicar.
- Se confirmó la existencia de las dos cuentas autorizadas, con correo confirmado, y la vinculación de la representante con la agenda. Falta configurar las variables de identidad en un entorno aislado y comprobar las sesiones autenticadas.
- [Ejecución exitosa de la migración aislada](https://github.com/EDDELI1985/eddeli/actions/runs/48061390599). El PostgreSQL del ejecutor se inició con datos ficticios, sin conexión a la base operativa.
- Se confirmó el inicio reciente de la administradora y el perfil activo en WhatsEli. El panel de Groq muestra actividad agregada con retraso. El registro disponible de cuota restante es histórico. No se hicieron llamadas al modelo ni se ampliaron límites en esta validación.

## Diagnóstico autenticado de Groq

- La interfaz temporal reutilizó la sesión existente de WhatsEli y el servidor confirmó el acceso administrativo antes de la llamada.
- Una única solicitud al modelo configurado devolvió HTTP 200 y las cabeceras oficiales de solicitudes diarias, tokens por minuto y sus tiempos de renovación. La prueba de adaptación y la confirmación del presupuesto diario de tokens quedan pendientes.
- Se restauró la función privada. Se comprobó igualdad byte por byte de sus tres archivos y se conservó la configuración de autenticación. El límite interno ordinario seguía aplicado y el contador ya lo superaba.

## Prueba de adaptación con evidencia operativa

- El gráfico diario de Groq mostraba 17.817 tokens en UTC, con retraso declarado de hasta 15 minutos. Se reservó una sola consulta de adaptación con salida limitada y sin reintentos, dentro del techo adicional de 20.000 tokens.
- La sesión autorizada preparó una etapa de agenda de solo lectura y conservó su evidencia en la base de pruebas. La solicitud de adaptación devolvió `proposed: false`. La base confirmó una sola etapa, una evidencia y ninguna revisión aplicada. La ruta existente agrupa falta de propuesta y errores del proveedor, por lo que la causa no pudo determinarse con ese resultado. La prueba sigue parcial.
- Se utilizaron dos accesos temporales exclusivos de la administradora y se restauró la definición original de admisión con el tope de tres. La interfaz se conserva mientras dure la validación.

## Adaptación autenticada con telemetría

- La revisión 9 reanudó la tarea existente sin volver a ejecutar la agenda. Groq devolvió HTTP 200 y terminó con `stop` en 370 ms. Usó 235 tokens de entrada y 111 de salida, desglosados en 82 de razonamiento y 29 restantes. Propuso la herramienta permitida de incidencias, que se ejecutó y dejó intacta la evidencia de agenda. La consulta de verificación encontró dos etapas y tres entradas de evidencia, incluida la hipótesis.
- La revisión 10 evaluó la tarea ya resuelta frente a una herramienta de Academia disponible. Groq devolvió `no_followup` con HTTP 200 y `stop` en 487 ms, 349 tokens totales y 46 de razonamiento incluidos en la salida. El plan siguió con dos etapas. La misma sesión recibió un resultado del diagnóstico de acceso de Supabase mediante la RPC autorizada.
- Se usaron 695 tokens en ambas llamadas. Se mantuvieron el máximo de salida de 260 tokens y el tiempo de espera de 4,8 segundos. Se comprobó que la definición original del límite de tres accesos quedó restaurada y que V24 seguía activa.
- El resultado anterior sin telemetría no permite atribuir su causa a un límite. La prueba privada valida el seguimiento real, pero no sustituye la regresión del ejecutor candidato a producción ni las pruebas pendientes de memoria, roles y restauración.

## Recorrido del ejecutor normal aislado

- La interfaz temporal existente inició una tarea con `operationTaskReply`. El objetivo se tradujo en un plan de agenda, `advanceOperationBatch` ejecutó la etapa y PostgreSQL guardó el resultado verificado.
- La misma tarea se reanudó mediante `operationTaskReply` y `adaptOperationTask`. Groq propuso incidencias con HTTP 200 y fin `stop`, en 493 ms. Usó 339 tokens de entrada y 207 de salida, de los que 159 fueron de razonamiento.
- Los equivalentes aislados de `eli_operation_task` y `eli_v25_adapt_operation_task` conservaron la lógica de estado, recibos y adaptación. PostgreSQL confirmó el estado final `complete`, dos etapas verificadas, dos recibos de ejecución y tres entradas de evidencia. La primera evidencia coincidía exactamente antes y después de la adaptación.
- El entorno de prueba reprodujo lecturas con datos ficticios en `eli_v25_test`. Las escrituras se limitaron a ese esquema y la ruta bloqueó reparaciones. El chequeo previo mostró 18.835 tokens registrados para el día UTC, con el posible retraso del panel. Se restauró el límite original de admisión de tres.

## Seguimiento de la publicación y memoria aislada

- Supabase confirmó `whatseli-chat` v24 activa y `whatseli-chat-v25-test` v12 activa. En el proyecto operativo existe `eli_operation_task`. Para la adaptación, el inventario solo encontró `eli_v25_iso_v25_adapt_operation_task`, el equivalente aislado. La prueba previa con ese equivalente conserva su estado aprobado. La comprobación con `eli_v25_adapt_operation_task` y el catálogo operativo sigue pendiente.
- En la rama candidata, `operationTaskReply` ya pasa su observador a `adaptOperationTask` y a `proposeEvidenceFollowup`. La entrada normal usa el observador predeterminado que registra `v25_operation_adaptation` con resultado, HTTP, latencia y tokens. Se verificó esta conexión en código. Falta observar el evento en el recorrido con la RPC final. Los límites de respuesta del proveedor se conservaron.
- Con las RPC aisladas, una transacción revertida comprobó el guardado, la edición, la recuperación y el rechazo de lectura de memoria administrativa bajo el rol de la representante. En una segunda prueba se guardó la corrección del escenario ficticio Luminaria. Otra conexión SQL recuperó solamente la corrección, ámbar. Se comprobó a nivel de base de datos que un perfil de representante aislado puede guardar y recuperar su propia nota y que una segunda identidad de prueba recibe `insufficient_privilege`. Esa comprobación de la representante se revirtió.
- A las 13:34 UTC, la admisión temporal de la administradora registraba 15 de 15 accesos usados. Se restauró la definición ordinaria con tope de tres por día y se verificó su valor. No se ampliaron accesos ni se hicieron nuevas llamadas a Groq. El presupuesto restante del proveedor quedó sin confirmar.
- Siguen pendientes la aplicación de la corrección por Groq en otra conversación, el cierre y reapertura de sesión, la paridad autenticada, la memoria y las consultas propias en sesiones de Elianne y de una clienta, las reparaciones aprobadas con verificación posterior y la regresión final. La persistencia SQL y las comprobaciones de permisos anteriores cubren solo parte de esos criterios. La interfaz temporal sigue instalada con el límite original para la validación pendiente. V25 sigue sin publicar y V24 sigue activa.

## Prueba de memoria con respuesta atribuible al modelo

- En la revisión privada 12, la prueba llamaba a `ownerReasoning`, pero la ruta con memoria y sin herramientas podía devolver el resumen local de evidencia aunque Groq no hubiera aplicado la corrección. La validación no podía atribuir el resultado al modelo.
- La revisión 13 de `whatseli-chat-v25-test` conecta el modo aislado de `ownerReasoning` con el texto devuelto por Groq y el consumo de esa misma respuesta. La validación compara ese texto con el escenario Luminaria. La pregunta usa historial vacío y la corrección entra mediante `reasoningMemory` y la RPC aislada donde está guardada. El modo privado admite una sola solicitud, sin herramientas ni reintentos, con un máximo de 160 tokens de salida. Se verificó byte por byte que los tres archivos desplegados coinciden con la revisión preparada. El cambio está limitado al despliegue privado.
- La consola de Groq mostró para `openai/gpt-oss-20b` los límites de 1.000 solicitudes y 200.000 tokens diarios y 8.000 tokens por minuto. No se verificó un saldo exacto ni se hizo una llamada de inferencia en esta ejecución. Consumo adicional de Groq: 0 tokens. Accesos adicionales concedidos: 0. Se conservó el límite ordinario de tres.
- La persistencia SQL de la corrección cuenta con la evidencia de la sesión anterior. Quedan por ejecutar una conversación autenticada y una nueva sesión, y por comprobar recuperación, aplicación y aislamiento efectivo de administradora, representante y clienta. El despliegue privado no valida por sí solo esos criterios.

## Aplicación autenticada de la corrección Luminaria

- Los tres archivos de la revisión privada 13 coinciden byte por byte con los archivos de `eli-v25-candidata`. Se reutilizó `whatseli/pruebas-v25.html` para exponer el botón de memoria que llama a la función privada existente.
- El gráfico de actividad mostraba aproximadamente 19.000 tokens para el día UTC, con retraso de hasta 15 minutos, frente al límite de 200.000 tokens diarios del plan. Una única solicitud autenticada de la administradora obtuvo HTTP 200 y consumió 927 tokens. El servidor informó `applied: true`, `currentMemory: corregida`, `loadedBeforeReasoning: 1`, `conversationHistory: 0` y `usedObsoleteColor: false`. La pregunta no contenía el color. El modelo aplicó la corrección recuperada de Supabase en una conversación sin historial inmediato.
- La ampliación temporal de 12 accesos tuvo vencimiento de 20 minutos y se aplicó exclusivamente a la administradora, única identidad aceptada por esta acción. Se usó un acceso, al subir el contador de 15 a 16. Se restauró y verificó el límite ordinario de tres.
- Queda pendiente repetir el caso en una nueva sesión autenticada. La acción de memoria de la revisión 13 exige rol de administradora. Esa acción no valida la memoria individual de la representante o de la clienta. V25 sigue sin publicar y V24 sigue activa.

## Persistencia y aplicación después de volver a iniciar sesión

- Supabase confirmó un inicio de sesión nuevo de la administradora y una nueva sesión de autenticación a las 13:51:33 UTC. Desde esa sesión, la prueba privada de Luminaria volvió a obtener HTTP 200, `applied: true`, `currentMemory: corregida`, `loadedBeforeReasoning: 1`, `conversationHistory: 0` y `usedObsoleteColor: false`. La solicitud usó 932 tokens.
- Las dos solicitudes autenticadas de Luminaria suman 1.859 tokens y dos de los doce accesos autorizados. Se restauró y verificó nuevamente el límite ordinario de tres. La persistencia entre sesiones queda superada para la administradora. Siguen pendientes la memoria individual y el aislamiento autenticado de representante y clienta. V24 sigue activa y V25 continúa sin publicar.

## Cuentas autenticadas de representante y clienta de prueba

- Las identidades aisladas de las pruebas SQL todavía no tienen cuentas de Supabase Auth. Se verificó que el registro en el proyecto operativo dispara `eddeli_auth_user_profile` y crea automáticamente un perfil de estudiante en `public.profiles`. El alta ordinaria en EDDELI no garantiza acceso exclusivo al entorno privado. No se creó ninguna cuenta ni se modificó el disparador.
- La organización está en el plan gratuito y los dos proyectos gestionados, EDDELI y Club ELI, están activos. No se aprovisionó otro proyecto ni se cambió la disponibilidad de los existentes. El entorno de ejecución actual tampoco tiene instalados Docker ni la CLI de Supabase para levantar un entorno local.
- Siguen pendientes las sesiones, la aplicación de correcciones por Groq y el aislamiento autenticado de ambos roles. La prueba administrativa no se repitió. No se ampliaron límites, no se consumieron tokens de Groq y no se generaron datos que limpiar. La validación administrativa anterior permanece superada.

## Autenticación de representante y clienta en Supabase local

- El trabajo `memory-auth` de la [ejecución 48078919464](https://github.com/EDDELI1985/eddeli/actions/runs/48078919464/job/147521303333) terminó correctamente en `ubuntu-latest`. Docker, Supabase CLI y `supabase init` / `supabase start` levantaron el entorno temporal. Las dos cuentas ficticias se crearon mediante Supabase Auth local. No hubo conexión a un proyecto operativo.
- La representante y la clienta guardaron y corrigieron su propio recuerdo. Cada perfil abrió una segunda sesión con un identificador de sesión diferente y recuperó solo el valor corregido mediante `reasoningMemory`. Pasaron las comprobaciones de rechazo de lectura y modificación cruzada, del acceso de clienta a la RPC de representante y del acceso anónimo a la memoria de clienta. El trabajo eliminó el entorno y sus datos con `supabase stop --no-backup`.
- El primer intento detectó una exportación ausente. Se corrigió en `c146fdeb8dddaaa5e4c8551389579319cd2ccc51` y la ejecución enlazada verificó la corrección. La memoria de administradora conserva su resultado anterior.
- La acción registró que falta el secreto `GROQ_V25_TEST_API_KEY`. Consumo de Groq en esta ejecución: 0 tokens. El requisito pendiente para cerrar la etapa es ejecutar las dos comprobaciones de inferencia real con una clave de pruebas autorizada en ese secreto. La candidata permanece sin publicar.

## Cierre de la validación de memoria V25

- La [segunda ejecución de memory-auth](https://github.com/EDDELI1985/eddeli/actions/runs/48078919464/job/147557596419) pasó en Supabase local. Groq aplicó la corrección de la representante (HTTP 200, 180 tokens) y la de la clienta (HTTP 200, 191 tokens). Las preguntas omitían los valores esperados. El trabajo eliminó el entorno local y sus datos al terminar.
- Consumo adicional: 371 tokens dentro del plan gratuito. La validación administrativa anterior permanece superada. El criterio de memoria queda cerrado para los tres perfiles. V25 continúa sin publicar.
- Se inició la retirada de `ELI-V25-TEST` y `GROQ_V25_TEST_API_KEY`. La conexión con el navegador se interrumpió antes de poder verificar el resultado de las dos acciones. La clave temporal se creó con vencimiento el 15 de diciembre de 2026.

## Diagnóstico operativo y paridad autenticada

- Se confirmó en Groq que `ELI-V25-TEST` dejó de aparecer y que la clave operativa de WhatsEli sigue registrada. GitHub confirmó la retirada de `GROQ_V25_TEST_API_KEY` de los secretos del repositorio.
- Con la evidencia previa del runner aislado, se comprobó la definición definitiva de `eli_v25_adapt_operation_task` con las dependencias y el catálogo operativo en una transacción reversible. `eli_operation_task` ejecutó `monitor`, la RPC definitiva añadió `access` y la ejecución avanzó a `complete` con ambas etapas verificadas. La evidencia inicial conservó exactamente su contenido y `anon` no pudo ejecutar la RPC. Se verificó después del rollback que no quedó la tarea de prueba ni la RPC instalada.
- El reemplazo inicial de la función privada existente fue rechazado por la revisión automática debido a `verify_jwt:false`. Se desplegó una función privada de diagnóstico distinta con JWT obligatorio, admisión administrativa y una lista de RPC de solo lectura. La corrección del motor quedó en `2e83cc1bd0613553cbf609b76f84f2fa01834408`. Se comparó el módulo desplegado byte por byte con la candidata. El punto de entrada normal importa el mismo `ownerReasoning`.
- El primer intento autenticado obtuvo HTTP 200 de Groq y eligió `diagnostico`. La respuesta del monitor era insuficiente para el diagnóstico de acceso de Supabase. Se conectó la RPC autorizada `eli_internal_diagnostics('access')` y se repitió solo la prueba afectada. El resultado fue HTTP 200 de Groq, HTTP 200 del monitor y HTTP 200 del diagnóstico de acceso, con tres métricas válidas a las 15:46:53 UTC. La comprobación de la respuesta confirmó evidencia verificable y mantuvo sin confirmar la hipótesis sobre el fallo individual. Se usaron dos accesos temporales de la administradora y se restauró el límite ordinario de tres.
- Quedan ocho de diez criterios superados. Continúan pendientes las reparaciones autorizadas y la regresión final de publicación. `whatseli-chat` v24 figura activa y V25 continúa sin publicar.
