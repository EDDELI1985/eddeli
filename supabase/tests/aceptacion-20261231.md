# ELI · Pruebas de WhatsEli del 31 de diciembre de 2026

**Resultado** · Las 12 pruebas de integración pasaron en el entorno aislado. Producción continúa en V29. La publicación requiere autorización.

## Qué se corrigió

- En el intento [del 20 de diciembre](https://github.com/EDDELI1985/eddeli/actions/runs/50616577534), una tarea quedó en cola y bloqueó la prueba de razonamiento. Ahora el ejercicio de lógica se evalúa por separado. La consulta inequívoca del último commit de EDDELI usa la lectura directa de GitHub. La prueba espera los reintentos y contrasta el identificador con una segunda consulta autenticada de solo lectura.
- Un mensaje rechazado con HTTP 403 impedía enviar los siguientes mensajes del mismo chat. Se conserva el aviso para que el usuario pueda descartarlo o reintentarlo. Las nuevas consultas a ELI se pueden enviar sin conceder permisos adicionales.
- El envío de una recuperación autorizada y el informe diario compartían el mismo bloque de excepciones. El parche SQL separa ambas operaciones para evitar que un fallo del informe revierta el envío.

## Resultados reproducibles y límites

| Prueba | Evidencia |
| --- | --- |
| [Cambios 6f683a18](https://github.com/EDDELI1985/eddeli/commit/6f683a1818d180204abe0c5ea5736e7c23651182) y [ejecución 90e66b0f](https://github.com/EDDELI1985/eddeli/actions/runs/52957548430) | 5 de 5 en Chromium, sin acceso a Groq. |
| [Candidato 9fbc3e09](https://github.com/EDDELI1985/eddeli/commit/9fbc3e0996dbf8e574568d9bf70af291a805b20f) y [registro de la ejecución integrada](https://github.com/EDDELI1985/eddeli/actions/runs/52958531592) | 12 de 12, sin omisiones. Seis respuestas HTTP 200 completas de Groq, cuatro con GPT-OSS 120B y dos con 20B. El registro contabilizó 9.582 tokens del plan gratuito. Las cinco pruebas anteriores están incluidas en estas doce. |
| Elección de modelo y razonamiento | 120B devolvió ACDB como único orden válido y cero al añadir la condición final. Coincide con la prueba directa en Groq y con la enumeración de las 24 permutaciones. 20B respondió 56 a siete por ocho. |
| Plan y memoria | 120B distribuyó 47 líneas en 24 y 23. Se usó 24 como meta de ejemplo de V30 y se recuperó desde otra sesión. |
| Ejecución en segundo plano | Tras cerrar la sesión y dejar cero ventanas de chat, el programador recuperó la tarea en 63 segundos y produjo un solo informe privado. Se verificó el commit 60ad1d68 y se consultó su estado al volver a entrar. |
| Permisos | Las cuentas de representante y clienta no pudieron consultar los datos privados ni modificar el plan. Ambas siguieron recibiendo respuestas en el chat. |
| Recuperación autorizada | Se provocó un bloqueo controlado de PostgreSQL. Se etiquetó un diagnóstico anterior verificado como precedente. Funcionaron la denegación sin permiso, la selección con Groq, la comprobación de autorización, un solo reintento y el aviso privado. |
| Investigación y Python | Con los valores 26, 21 y 47 guardados, 120B utilizó Code Interpreter y obtuvo la mediana 26. Browser Search aportó un extracto contrastado con [la documentación de Groq](https://console.groq.com/docs/tool-use/built-in-tools/code-execution). |

Supabase Auth, PostgreSQL, el programador y Chromium se ejecutaron en un entorno desechable con cuentas de prueba. Se usaron los servicios reales de Groq y GitHub. El acceso de lectura de GitHub del entorno de pruebas no certifica las cuotas de producción. No se comprobó la recepción ni el sonido en un teléfono físico.

La clave temporal quedó revocada en Groq. El flujo de prueba está limitado a la revisión anterior y al primer intento. No se modificaron los accesos de producción. Al cierre se comprobaron main en 60ad1d68, la función activa de WhatsEli sin cambios y la ausencia de las funciones nuevas del plan y la recuperación en producción.

## Siguiente decisión

Conservar la revisión validada. Antes de activar funciones en producción, acordar el alcance con Dairovis, preparar una reversión y comprobar la configuración de cada servicio. La automatización de reparaciones debe conservar su autorización independiente.
