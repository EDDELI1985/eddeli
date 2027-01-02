# WhatsEli · Comprensión, coordinación y comprobación de respuestas

**2 de enero de 2027 · Publicación y comprobación**  
Base [ccba84dd](https://github.com/EDDELI1985/eddeli/commit/ccba84dd823919879c07c8e90b13c975b3dbaf8c). Se trasladaron los cambios comprobados a las funciones de WhatsEli y de orientación de citas. Los flujos de ensayo con credencial temporal y las cuentas ficticias se mantuvieron fuera de producción.

## Qué se corrigió

1. El chat privado conserva días excluidos, límite diario, cantidad de textos y canal al programar una meta de siete días. Si la petición es ambigua, pide un dato concreto. Un cambio numérico inmediato usa el plan anterior, solo con un intercambio reciente válido. Los borradores se preparan en el chat y no se envían.
2. El planificador y el balance comparten una sola lectura. Se comprueban las fechas, el número de días admitidos, la suma, la capacidad declarada y los borradores distintos. Los cálculos sencillos en lenguaje natural se pueden resolver localmente. Una petición explícita de Python sigue exigiendo evidencia del intérprete. La búsqueda reconoce otras formulaciones de actualidad y conserva los filtros de datos privados.
3. La recuperación de un tema puede incorporar correcciones breves y consecutivas del mismo usuario, incluso sin repetir el nombre del proyecto. Se restringe a expresiones reconocidas y se excluyen mensajes sensibles o antiguos. Sin evidencia suficiente, debe aclarar la duda. En el diálogo general se comprueban cantidades de elementos de una lista y una preferencia de color solicitada explícitamente. Solo se permite un intento de reformulación.
4. El chat de citas consulta el catálogo existente para los servicios identificados, separa precio y duración y conserva el contexto inmediato de una consulta de esmalte sin brillo. La selección de temas distingue «unas pestañas» de «uñas» y reconoce exclusiones. Se conservan el filtro de identidad, el traspaso al operador y el vocabulario cerrado que sale al proveedor.

## Registro de cambios y evidencia

| Revisión | Resultado |
|---|---|
| 11a4e10d y 03a88cf9 | [Planificador y preparación del entorno](https://github.com/EDDELI1985/eddeli/actions/runs/53285589141). Pasaron 29 pruebas relacionadas y arrancó Supabase desechable. |
| 11ca7440 | [Primera prueba de conversación](https://github.com/EDDELI1985/eddeli/actions/runs/53286254012). Cinco turnos en Chrome con inicio de sesión, función en Deno, PostgreSQL, Auth y PostgREST aislados. Verificación tras recargar y rechazo de lectura de otra cuenta. Las pruebas de orientación de citas se hicieron directamente en PostgreSQL. |
| 8737903f | [Pruebas ampliadas](https://github.com/EDDELI1985/eddeli/actions/runs/53286505655). Pasaron 81 de 82. «No quiero 12 citas en 7 días» se interpretó como meta. El patrón de negación aceptaba una sola cifra antes del límite de palabra. |
| 649b7f36 | [Revisión corregida](https://github.com/EDDELI1985/eddeli/actions/runs/53286619306). Pasaron 83 pruebas de Node, ninguna omitida, y la conversación de cinco turnos en Chrome. Pasaron los controles en PostgreSQL. Se cotejaron los 15 archivos modificados con el código preparado. |

### Resultados previos a la comprobación con el modelo real

- Con la petición de 12 citas en 7 días sin trabajar los domingos y tres anuncios para Instagram, el reparto de martes a sábado fue 3, 3, 2, 2 y 2. La comprobación de la respuesta exigió tres textos distintos.
- Con «¿Y si fueran 18?» el reparto pasó a 4, 4, 4, 3 y 3. Mantuvo las exclusiones y la cantidad de textos. El plan de 18 seguía visible al recargar.
- Tras dos antecedentes ficticios de Brisa separados por tres minutos, recuperó el cambio a sábado sin que la rectificación repitiera el nombre. Se consultó el tema dos horas después según las marcas de tiempo de ensayo.
- Con cuatro días disponibles y un máximo de dos citas al día mostró el límite de ocho y pidió elegir entre ampliar el plazo o la capacidad.
- En el chat, «¿Cuánto da en promedio 10, 20, 30, 40 y 50?» devolvió 30. Se contrastaron ocho estadísticas con Python 3 independiente. Se comprobaron 2 688 combinaciones de fechas, días excluidos y metas, además del rechazo de fechas y totales alterados.
- En PostgreSQL, preguntar por lifting y pedicura en ambos órdenes devolvió 2 800 CUP y 800 CUP, respectivamente. La consulta de precio y duración del lifting mantuvo el precio y solicitó confirmar la duración. Se verificaron también el seguimiento de precio, el acabado mate con un vestido azul marino, el nombre de la propia sala y la protección de otras clientas.
- La segunda cuenta recibió HTTP 403 al consultar el balance administrativo y no pudo leer el historial del propietario.

## Límites y decisión de publicación

- Las combinaciones de calendario son comprobaciones automáticas con fechas y objetivos ficticios. El plan estima un reparto. No comprueba disponibilidad real, reserva citas ni mide el resultado comercial de un anuncio. Las cinco opciones de borrador del plan son textos predefinidos y se admite de uno a cinco, o ninguno si se pide.
- La recuperación temática conserva los límites previos de 250 mensajes y 90 días. La vinculación automática de rectificaciones se limita a mensajes consecutivos en una ventana de 30 minutos, con una lista restringida de días, cantidades y colores. Aún pueden quedar expresiones no reconocidas. La validación de listas comprueba cantidad, numeración y duplicados textuales en formatos compatibles. No comprueba universalmente el sentido de cada frase.
- Para citas se verificaron las funciones SQL de orientación y los selectores de temas. La prueba no incluye conversaciones reales de clientas. Los dos precios se tomaron del catálogo de prueba del repositorio. La disponibilidad y las duraciones pendientes se remiten al salón.

## Comprobación con Groq

| Revisión y ensayo | Resultado observado |
|---|---|
| [4bbcf2d9 · primera conversación](https://github.com/EDDELI1985/eddeli/actions/runs/53289925619) | Hubo respuestas HTTP 429 durante la prueba. Se mantuvo el reparto, la corrección se recuperó del historial y el chat avisó que no podía confirmar el cálculo. La prueba falló al exigir evidencia de Python. Se separó la ejecución de la búsqueda. |
| [95499638 · conversación y comparación](https://github.com/EDDELI1985/eddeli/actions/runs/53290262906) | Pasaron los cinco turnos en Chrome con cinco respuestas HTTP 200 de Groq, más una consulta directa con HTTP 200. Se confirmó la persistencia tras recargar y el rechazo de la segunda cuenta. |
| [dc11486a · primer ensayo de citas y búsqueda](https://github.com/EDDELI1985/eddeli/actions/runs/53290055863) | Se rechazó el primer consejo de manicura. No se pudo validar la búsqueda sobre auroras. |
| [7b443781 · herramientas y contenido](https://github.com/EDDELI1985/eddeli/actions/runs/53290169420) | Browser Search devolvió trazas de búsqueda y apertura de páginas con GPT-OSS 120B. El 20B sintetizó información sobre un eclipse solar con enlaces de la NASA y de la Universidad de Barcelona. También se detectó una pregunta final sobre brillo pese a haberse pedido mate. |
| [eda7664b · acabado corregido](https://github.com/EDDELI1985/eddeli/actions/runs/53290364254) | Se reforzaron las instrucciones y el control local de color y acabado. Pasaron los casos de exclusión. Groq 20B respondió con rojo intenso mate y rojo cereza mate sin proponer brillo. Se usaron exclusivamente temas predefinidos. |

La prueba del chat usó cuentas ficticias, autenticación, Deno y PostgreSQL aislados. El 120B eligió la estrategia de los dos planes y recuperó el cambio a sábado. Code Interpreter ejecutó el cálculo de cinco valores y el verificador confirmó una media de 30. El 20B produjo tres ideas de fotografía. No se abrieron fichas ni se hicieron reservas.

En una consulta directa con la misma petición de usuario y un contexto simplificado, el 120B mostró cinco días de tres citas, declaró doce y sugirió una promoción sin autorización comercial. En WhatsEli, el motor de planificación comprobó los repartos de doce y dieciocho con tres borradores cada uno, sin prometer descuentos. Esta comparación corresponde a un ejemplo y a dos contextos distintos. La disponibilidad de búsqueda y cálculo externo sigue sujeta al límite gratuito. La credencial de pruebas se revocó en origen al terminar.

## Activación y reversión

Se verificó la base antes de publicar y se cotejaron los 16 archivos de `whatseli-chat` (40 → 41) y el archivo de `eli-citas-dialogo` (2 → 3) con la revisión ensayada. Se mantuvieron los controles de sesión de ambos canales. La migración `eli_citas_coordinacion_20270102` incluyó comprobaciones sobre una fila ficticia en memoria. En la base activa se confirmaron lifting a 2 800 CUP, pedicura con Gelish a 800 CUP, la continuación sobre esmalte mate, el rechazo de preguntas sobre otras clientas y la restricción de acceso directo a la función privada.

[bec8b107 · comprobación de los dos servicios activos](https://github.com/EDDELI1985/eddeli/actions/runs/53290786759). Respondieron las dos peticiones OPTIONS. Sin sesión, el chat privado devolvió 401 y la vía de citas indicó respuesta local al recibir un cuerpo vacío. No se usó una cuenta personal para la conversación de cinco turnos.

Para revertir, restaurar las dos funciones desde la base indicada conservando sus opciones de autenticación. En PostgreSQL restaurar únicamente la definición anterior de `private.eli_cita_orienta` del parche de conservación de chats, y después retirar `private.eli_cita_consulta` si no tiene otras dependencias. No repetir el cambio de nombre del original ni alterar historiales.
