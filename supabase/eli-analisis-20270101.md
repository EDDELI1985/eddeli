# WhatsEli · Análisis de reservas para la cuenta propietaria

1 de enero de 2027. Base de producción `598c15a9`, función `whatseli-chat` 37 con JWT. El código de diálogo y continuidad procede de `909bde03`. La interfaz y las tareas programadas se conservan.

## Cómo probarlo

Abre el chat privado y escribe «Mis herramientas de ELI».

| Consulta | Resultado esperado |
| --- | --- |
| Qué aprendiste de mis reservas | Distingue resultados medidos y desconocidos. Si hay al menos cinco observaciones y menos del 25 % de ocupación, propone cambiar de estrategia. |
| Retoma lo de las ofertas | Busca una conversación visible sobre promociones. Requiere un antecedente en los últimos 250 mensajes propios y hasta 90 días. |
| Pronóstico de reservas | Compara el último corte y las medias de tres y seis cortes con observaciones posteriores. Muestra el error histórico o indica que faltan datos. |
| Plan para conseguir 12 reservas en 7 días | Distribuye la meta, excluye el lunes, comprueba la suma y entrega un punto de revisión y un borrador en el chat. |

El análisis usa datos del monitor existente y se recalcula al consultar. No reentrena el modelo. El corte de las 20 h de Cuba mide reservas observadas. No mide la asistencia, la disponibilidad futura ni el efecto causal de un aviso. El error histórico se usa para elegir el método y puede ser optimista. El pronóstico exige nueve jornadas medidas, ocho en los últimos catorce días y alguna en los últimos tres.

La búsqueda por significado abarca promoción, agenda, fidelización, abastecimiento, rentabilidad y formación. Las coincidencias literales tienen prioridad. El selector recibe categorías acotadas y devuelve un identificador permitido. El cálculo y la lectura del historial son locales al servicio. La planificación cubre metas semanales de reservas, conserva el resultado como mensaje y no programa envíos ni cambios de agenda.

## Comprobaciones y reversión

- [Ensayo aislado con Groq](https://github.com/EDDELI1985/eddeli/actions/runs/53122468157) en `4e4d5ea4`. Pasaron 48 pruebas de Node, la recuperación con nueva sesión y otro proceso, el rechazo con HTTP 403 para otra cuenta y la prueba de navegador con cuatro decisiones de GPT-OSS 120B (770 tokens). Se usaron cuentas y datos de ensayo en una base desechable y se revocó la clave de prueba.
- Se cotejaron los diez archivos de la versión anterior con la rama principal. Se aplicó la función de lectura `eli_owner_outcomes` con comprobación del propietario y sin acceso anónimo. Se verificaron los trece archivos de la versión activa 38 con JWT contra el código de la prueba. El código público se conservó.
- En la cuenta propietaria se probaron las cuatro consultas y se verificó la persistencia tras recargar el chat. Los registros de la función entre 10:02:21 y 10:04:44 UTC contienen cuatro decisiones válidas de GPT-OSS 120B (771 tokens). Se contrastaron las cifras con una lectura agregada del monitor. Se omiten los datos privados. El ensayo no mide el acierto futuro de la estimación ni el resultado comercial de la propuesta.
- Para reproducir las comprobaciones locales con Node 24, ejecutar `node --test supabase/tests/eli-*.test.mjs`.
- Para revertir, desplegar `whatseli-chat` con los diez archivos originales de `598c15a9` y verificación JWT. Después se puede retirar únicamente la nueva función de lectura con `drop function public.eli_owner_outcomes(); notify pgrst,'reload schema';`. Los datos históricos y las conversaciones se conservan.
