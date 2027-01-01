# ELI · Continuidad y decisiones empresariales

1 de enero de 2027 · Candidato aislado sobre `52ea0f25` en la rama `eli-dialogo-20270101-aislada`. El commit que contiene este documento registra la entrega. No se modificó la rama principal, el esquema de producción ni la clave habitual. La prueba emplea únicamente ejemplos ficticios.

## Cómo usarlo en un entorno de prueba

La opción `ELI_CONTINUITY_ENABLED` está apagada por defecto. El candidato se comprobó con esa opción, Brain y diálogo en `true` y con el propietario autenticado. La desactivación de la opción detiene las nuevas rutas. No borra recuerdos ni conversaciones. Una reversión completa puede restaurar los archivos de la base anterior.

| Mensaje | Uso |
| --- | --- |
| Retoma lo de promoción | Busca el último mensaje pertinente, indica la fecha cubana y vuelve a calcular si se trata de una comparación compatible. |
| Retoma lo de ayer | Recupera la última consulta apta del día anterior en Cuba. |
| Guarda experiencia de promoción: falló un sorteo | Guarda un resultado declarado por el propietario y comprueba su lectura. |
| Guarda experiencia de promoción: funcionó ofrecer dos horarios | Registra una experiencia positiva. |
| ¿Qué aprendimos en promoción? | Recupera hasta dos notas activas sobre el tema y omite resultados contradictorios más antiguos para el mismo texto. |
| Compara para promoción: A 10 ventas a 500 CUP, costo unitario 100, gastos fijos 1900; B 10 ventas a 300 CUP, costo unitario 100, gastos fijos 0 | Calcula la ganancia después de los costos indicados, el umbral para cubrir costos y un escenario de ventas 20 % menores. |
| ¿Y si vendo un 30% menos? | Recalcula la última comparación directa o retomada en los últimos 30 minutos. |

Se leen hasta 250 mensajes propios de hasta 90 días con el token de sesión, respetando la visibilidad de la cuenta. El historial sirve para recuperar datos y nunca autoriza una acción. Las notas guardadas se gestionan con los controles de memoria existentes. Un resultado informado por la persona no prueba causalidad ni entrena el modelo. Las cifras previas no se presentan como ventas actuales.

## Evidencia

- [Prueba de persistencia](https://github.com/EDDELI1985/eddeli/actions/runs/53062145640). Supabase local desechable con Auth, PostgREST y PostgreSQL. Dos procesos independientes, cierre de sesión y autenticación nueva. Se asignaron fechas de hace tres días a registros de prueba. Se verificaron la idempotencia, el rechazo a otra cuenta, la exclusión de un mensaje oculto y el archivo de una experiencia. No se esperaron tres días naturales.
- El ejemplo económico da 2 100 CUP para A y 2 000 CUP para B. Con ocho ventas por opción, los resultados son 1 300 CUP y 1 600 CUP. Con siete ventas, 900 y 1 400 CUP. Se mantiene el costo fijo y se redondean las unidades hacia abajo. No se incluyen impuestos, costos o restricciones de capacidad que el propietario no haya aportado. Las preguntas abiertas requieren juicio del modelo y pueden variar.

- [Continuación después de volver a iniciar sesión](https://github.com/EDDELI1985/eddeli/actions/runs/53062896952). Al recuperar la comparación anterior y pedir una reducción del 30 %, el chat cambió la recomendación a B. El ejercicio de anticipo máximo de 500 se resolvió mediante GPT-OSS 120B. El ejemplo se clasificó como problema de lógica. Se conservó esa ruta de cálculo y se añadió la instrucción empresarial después de seleccionar la ruta.
- [Error reproducido](https://github.com/EDDELI1985/eddeli/actions/runs/53063014654). Al comparar dos proveedores, la frase «cobra 8 por unidad» también activó la lectura de agenda. La consulta desplazó la respuesta de Groq. Se separaron las ofertas autocontenidas de proveedores con cifras y sin referencias a la operación real del salón. Una prueba de regresión verifica que la consulta sobre cobros del salón sigue utilizando la agenda.
- [Prueba del chat con Supabase y GPT-OSS 120B](https://github.com/EDDELI1985/eddeli/actions/runs/53063130973). Ambas preguntas pasaron por la instrucción empresarial. El proveedor B respetaba el anticipo máximo. Para un pedido diferente de 50 unidades, A costaba 440 y B costaba 500. Ahorro de 60 y empate en 20 unidades. Dos respuestas HTTP 200 y 1 330 tokens en esta ejecución.
- La revisión de la respuesta de anticipo detectó un símbolo de euro que no aparecía en la pregunta. Se añadió una comprobación final para no atribuir esa moneda al ejemplo sin unidad. Se volvió a procesar la respuesta capturada en la prueba anterior, sin otra inferencia. [Pasaron las 41 pruebas locales y de regresión](https://github.com/EDDELI1985/eddeli/actions/runs/53063714078), incluidas las 27 de la etapa anterior.

En los ensayos de esta etapa hubo cinco respuestas de Groq con 4 769 tokens en total. Las credenciales temporales creadas se revocaron en Groq. GitHub pidió reautenticación para retirar la copia invalidada de Actions. No se guardan credenciales en el código.

## Límites y siguiente validación

El comparador exacto requiere dos opciones, los datos completos en CUP y el formato de la tabla. El escenario alternativo supone la misma reducción porcentual de ventas para ambas opciones. El asesor conversacional no verifica automáticamente toda cifra generada. Antes de publicar, probar el vocabulario habitual del propietario y el acceso desde su dispositivo. La publicación requiere autorización.

Las pruebas se reproducen sin credenciales con Node 24 desde la raíz del proyecto.

```sh
node --test supabase/tests/eli-continuity.test.mjs supabase/tests/eli-dialogue.test.mjs
```
