# ELI Brain · Conversación general en WhatsEli

1 de enero de 2027. Cambio limitado al propietario autenticado. Base de reversión `0410e692`, función `whatseli-chat` 38 con JWT. No cambia la interfaz, el esquema de datos, la programación ni los permisos.

## Objetivo y alcance

- Para preguntas educativas, creativas o de razonamiento, ELI puede responder directamente sin añadir herramientas de operación por una palabra ambigua. El historial reciente conserva el contexto de una edición. En los cambios de tema reconocidos omite el intercambio anterior. Las preferencias de formato se transmiten de forma acotada.
- Las consultas de datos de EDDELI conservan las rutas autenticadas. La selección de la conversación general solo puede retirar herramientas de una solicitud. No concede permisos ni ejecuta órdenes del modelo.
- Las metas semanales reconocidas usan el planificador previo. «¿Y si fueran 18?» necesita un plan inmediatamente anterior dentro de la conversación activa. Un número suelto no autoriza cambios de agenda.
- Ante una consulta compatible sobre baja afluencia se reutiliza el balance de horarios y se propone una prueba sin gasto. Los resultados observados no demuestran por qué disminuyeron las visitas. La recomendación usa texto estructurado y la selección acotada de Groq.
- La clasificación conserva reglas locales y un contexto limitado. No cubre todas las paráfrasis, ni verifica automáticamente cada afirmación del modelo. Las pruebas no demuestran equivalencia con ChatGPT.

## Registro de cambios y pruebas

[Primera comparación en navegador](https://github.com/EDDELI1985/eddeli/actions/runs/53125017704) sobre `e7239694` con la fuente anterior fijada en `0410e692`. A la pregunta sobre los beneficios de aprender italiano para viajar, la versión anterior intentó consultar el Club. La candidata respondió con ejemplos de viaje y logró abreviar la respuesta en el siguiente turno. Falló al interpretar la palabra «problema» en un ejercicio sobre 37 libros. El filtro de cantidades activó una consulta técnica. Se corrigió la distinción entre cantidades de un ejercicio y datos del salón. También se corrigieron frases abiertas sobre cursos y ahorro de energía y se mantuvo el catálogo disponible en consultas de precio.

[Segunda ronda](https://github.com/EDDELI1985/eddeli/actions/runs/53125423482) en `60816739`. El resumen excedió el límite de 25 palabras por una. Ahora el servidor cuenta las palabras separadas por espacios en solicitudes generales de máximo explícito. Si la primera salida rebasa el límite admite una sola reformulación dentro del mismo plazo y sin herramientas. Si no verifica el resultado, informa del problema. No garantiza una longitud exacta, un mínimo o todos los formatos.

Para reproducir las comprobaciones sin conexión se usa Node 24 desde la raíz del proyecto con `node --test supabase/tests/eli-*.test.mjs`. Las pruebas locales incluyen respuestas simuladas. El ensayo remoto ejecuta en Chromium el chat del repositorio y la función en Deno con datos ficticios en Supabase desechable y solicitudes reales a Groq. El transporte de ensayo limita proveedores y llamadas. Los archivos de QA no se incorporan a la versión publicada.

[Validación final](https://github.com/EDDELI1985/eddeli/actions/runs/53125819649) de `c49122be`. Pasaron 59 pruebas en Node y los controles de sesión, persistencia y acceso denegado de una segunda cuenta. Las nueve consultas de la ronda final obtuvieron HTTP 200 con GPT-OSS 20B y 120B. Hubo seis respuestas de diálogo y tres selecciones de estrategia combinadas con cálculos privados. Las tres rondas sumaron 16 respuestas de Groq y 14 330 tokens, incluidos los ensayos fallidos. Se utilizó el plan gratuito y se revocó la clave temporal. GitHub pidió reautenticación para retirar la copia invalidada.

| Pregunta o seguimiento | Observación en el navegador de pruebas |
| --- | --- |
| Beneficios de aprender italiano para viajar | Dio ejemplos de viaje y después un resumen de 20 palabras sin saludo. |
| Plan de fotografía con el móvil | Cambió de tema y organizó tres días de estudio. |
| 37 libros y 6 por caja | Calculó siete cajas y explicó por qué seis eran insuficientes. |
| Beneficios de ahorrar energía y curso rápido de ventas | Respondió sobre ahorro y diseñó ejercicios comerciales. |
| Pocas clientas y presupuesto cero | Distinguió horarios medidos de causas desconocidas y propuso una prueba. |
| Meta semanal de 12 citas y «¿Y si fueran 18?» | Recalculó seis cuotas de tres. El plan siguió visible tras recargar. |

## Activación y reversión

El 1 de enero de 2027 se activó la versión 39 con verificación JWT. Se cotejaron los 14 archivos de producción con el código probado. La [comprobación de conexión](https://github.com/EDDELI1985/eddeli/actions/runs/53126581131) recibió HTTP 200 para OPTIONS y confirmó el origen y encabezados de WhatsEli. Al restablecerse la conexión del navegador, se completó la validación en la sesión privada del propietario sobre el código publicado en `8bad958e`. Las cuatro preguntas y sus respuestas permanecieron en el historial una sola vez tras recargar. Entre las 10:38 y las 10:39 UTC del 1 de enero de 2027, los registros de producción mostraron dos respuestas completas de GPT-OSS 20B y dos de GPT-OSS 120B, con 3 193 tokens en total.

- La pregunta sobre los beneficios del italiano recibió ejemplos de viaje. El seguimiento con máximo de 25 palabras entregó una frase de 18 palabras sin saludo.
- En un nuevo ejercicio con 43 libros y capacidad de seis, ELI justificó ocho cajas porque siete solo admiten 42. Al corregir a 36 libros sin repetir la capacidad, conservó el contexto y comprobó el resultado de seis cajas.

Estas comprobaciones cubren una muestra de diálogo natural. Las formulaciones no probadas pueden seguir activando una herramienta equivocada.

Para desactivar la ruta nueva se puede establecer `ELI_GENERAL_ENABLED=false`. Para revertir todo el cambio, volver a desplegar los 13 archivos de `whatseli-chat` de la base `0410e692` con JWT. No hace falta modificar datos.
