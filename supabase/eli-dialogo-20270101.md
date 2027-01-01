# ELI · Conversación privada · 1 de enero de 2027

Base de la rama aislada `eli-dialogo-20270101-aislada` en `598c15a9`. Sin publicación, migraciones, claves nuevas ni cargos. Primera etapa en `88b8d0bb`. El commit que contiene este documento registra la segunda etapa.

## Alcance

- La mejora requiere el propietario autenticado, Brain activo y `ELI_DIALOGUE_ENABLED=true`. La opción está desactivada por defecto. Los permisos, los diagnósticos explícitos, las tareas y la recuperación conservan sus rutas.
- Las preguntas habituales de estado y agenda reutilizan las consultas autorizadas de WhatsEli. Se distingue una comprobación de acceso de una función interna, se priorizan fallos sobre límites de consultas y se avisa cuando falta información. El detalle original sigue disponible con «diagnóstico integral».
- Los seguimientos de agenda y estado reconocidos usan hasta cuatro intercambios recientes del propietario dentro de 30 minutos y del mismo día de Cuba. Se recupera el tema y el filtro, se vuelven a consultar los datos y nunca se ejecuta una acción a partir del historial. Las solicitudes ajenas a ese alcance siguen el recorrido anterior.
- La memoria existente permite «Recuerda que prefiero respuestas breves», «Recuerda que prefiero respuestas detalladas» y «Recuerda que prefiero respuestas naturales». La última preferencia reconocida entre las dos notas activas que devuelve la búsqueda de «respuestas» define el formato. Una petición puntual de detalle tiene prioridad. La mejora no entrena el modelo ni aprende de resultados por sí sola.
- En preguntas generales se adapta la instrucción del modelo. Los informes locales se excluyen del historial enviado al modelo. En diagnósticos seleccionados por el modelo se conserva el informe técnico cuando se pide expresamente o cuando se combinan varias fuentes.

## Verificación local

Node 24.24.0, desde la raíz del proyecto.

```sh
node --test --test-reporter=spec supabase/tests/eli-dialogue.test.mjs
```

Pasaron 22 de 22 pruebas en la primera etapa y 27 de 27 después de las correcciones. Se ejecutaron los módulos y el controlador reales de chat con respuestas HTTP simuladas para autenticación, memoria, agenda, proveedores y diagnóstico. Las pruebas incluyen límites de acceso, fallos, fechas de Cuba, fuentes incompletas, seguimiento, cambios de preferencia y la ruta anterior con la opción apagada.

Durante las pruebas se corrigieron una expectativa sensible a mayúsculas, una muestra incompleta de diagnóstico y el estado compartido de las preferencias de prueba. Se verificó que una consulta con cobertura parcial no queda registrada como verificación completa.

## Comparación con Groq del 1 de enero

El código del chat se ejecutó en Node 24, con autenticación, agenda, historial y memoria de prueba en el proceso. Las consultas de inferencia se hicieron a la API de Groq con el plan gratuito y preguntas ficticias. Ninguna consulta usó el entorno de producción. Los registros de QA están en una rama separada. No se integra el flujo de pruebas en el código candidato.

- [Primera ejecución](https://github.com/EDDELI1985/eddeli/actions/runs/53060238789) · 5 solicitudes a Groq, 6 144 tokens. GPT-OSS 20B directo y la versión de referencia acertaron el total inicial. La candidata dio una respuesta ambigua y tras corregir 32 a 37 unidades con capacidad de 6 afirmó que bastaban 6 viajes. El resultado correcto es 7. El ejercicio de optimización sí alcanzó el máximo de 144 puntos en 80 minutos con 120B.
- [Segunda ejecución](https://github.com/EDDELI1985/eddeli/actions/runs/53060590095) · 5 solicitudes, 8 939 tokens. El modelo 120B corrigió los viajes a 7 y el último a 1 caja. En otro ejercicio pasó de 6 a 4 cuadernos por grupo al corregir 8 grupos a 12 con 48 cuadernos. La prueba de redacción devolvió el texto solicitado sin saludo personal. La revisión manual detectó que el control inicial aceptaba la capacidad por viaje como si fuera el total, por lo que se reforzó la comprobación de unidades.

Las rectificaciones numéricas se procesan con 120B, conservando las condiciones dadas por el usuario y retirando la respuesta anterior del modelo para reducir su influencia. La conversación implícita queda acotada a los últimos ocho mensajes de los últimos treinta minutos. Los mandatos de memoria y los controles administrativos mantienen su recorrido anterior. Las respuestas ordinarias de razonamiento ya no añaden al pie notas privadas completas. Las solicitudes explícitas de texto para copiar omiten el saludo cuando se genera una respuesta general.

### Última comprobación

[Prueba final de cantidades y unidades](https://github.com/EDDELI1985/eddeli/actions/runs/53060758473) · 3 solicitudes reales a GPT-OSS 120B, 5 709 tokens, más una comprobación local de memoria. Se exigieron cifras ligadas a sus unidades. Se revisó además el significado de las tres respuestas.

| Caso | Resultado |
| --- | --- |
| 32 cajas con capacidad de 6 por viaje | 6 viajes, 2 cajas en el último |
| Rectificación a 37 cajas, misma capacidad | 7 viajes, 1 caja en el último |
| 45 libros con capacidad de 9 por caja | 5 cajas, 9 libros en la última |

El código fuente de esta etapa y sus pruebas locales se toman de los mismos objetos de Git verificados en la rama de QA, sin copiar el flujo de Actions ni el ejecutor de consultas. Las respuestas proceden del modelo y pueden variar. Los cálculos de estos ejercicios se verificaron durante la evaluación. La comprobación aritmética no constituye una garantía general en cada conversación.

Total observado en los registros de las tres ejecuciones, 13 respuestas HTTP 200 y 20 792 tokens. La clave temporal se revocó en Groq. GitHub exigió reautenticación para retirar la copia invalidada de Actions. No se modificó la clave de producción.

## Pendiente antes de publicar

Comprobar el candidato en un entorno independiente con autenticación y almacenamiento persistente reales. La adquisición de preferencias se probó con memoria de prueba. Esto no demuestra aprendizaje autónomo. Revisar la naturalidad con Dairovis y solicitar su autorización antes de publicar.

Para desactivar la mejora, retirar la opción o establecerla en `false`. Para revertir todo el cambio, restaurar los archivos de la base `598c15a9` sin borrar la memoria del propietario.
