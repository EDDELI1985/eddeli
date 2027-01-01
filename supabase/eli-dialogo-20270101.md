# ELI · Conversación privada · 1 de enero de 2027

Base de la rama aislada `eli-dialogo-20270101-aislada` en `598c15a9`. Sin publicación, migraciones, claves nuevas ni cargos. El registro del cambio es el commit que contiene este documento.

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

Pasaron 22 de 22 pruebas. Se ejecutaron los módulos y el controlador reales de chat con respuestas HTTP simuladas para autenticación, memoria, agenda, proveedores y diagnóstico. Las pruebas incluyen límites de acceso, fallos, fechas de Cuba, fuentes incompletas, seguimiento, cambios de preferencia y la ruta anterior con la opción apagada.

Durante las pruebas se corrigieron una expectativa sensible a mayúsculas, una muestra incompleta de diagnóstico y el estado compartido de las preferencias de prueba. Se verificó que una consulta con cobertura parcial no queda registrada como verificación completa.

## Pendiente antes de publicar

Probar en un entorno independiente con sesiones reales y cuota gratuita confirmada. Comparar respuestas a las mismas preguntas con la opción apagada y encendida, comprobar la memoria después de iniciar sesión otra vez, validar el consumo y revisar los resultados con Dairovis. No hay evidencia nueva de Groq, Supabase real o del teléfono. La publicación requiere autorización.

Para desactivar la mejora, retirar la opción o establecerla en `false`. Para revertir el código, revertir el commit aislado sin borrar la memoria del propietario.
