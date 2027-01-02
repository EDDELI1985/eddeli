# WhatsEli · Conversación privada de administración

## Publicación del 2 de enero de 2027

Se partió de [8cd51ded](https://github.com/EDDELI1985/eddeli/commit/8cd51dedf1f1124dab43754df658c2f3feb34a4f). El cambio se limita al asistente del propietario verificado. La función `whatseli-chat` pasó de la revisión 41 a la 42 y conserva la validación JWT. Se cotejaron los 16 archivos activos con el código probado. No hubo migraciones ni cambios en el chat público, la agenda, el operador o el sistema de avisos.

## Diagnóstico y decisiones

- Un encargo para escribir un texto podía activar una lectura de la agenda por una palabra excluida. La redacción independiente se procesa antes de consultar el negocio. Se entrega al modelo el pedido depurado sin acceso a las herramientas operativas. Una revisión breve puede recuperar un borrador reciente y sus condiciones. Se comprueban las restricciones compatibles, entre ellas la longitud máxima, las exclusiones de vocabulario, los emojis y las llamadas a la venta. Se permite una sola reformulación. Si falla, se informa del problema sin reemplazar el borrador por un informe.
- Al pedir una explicación, el informe privado anterior se excluía del contexto del modelo. La aplicación interpreta ahora la pregunta breve en una secuencia válida, vuelve a consultar el día correspondiente con los permisos del propietario y explica las cantidades localmente. Los listados con nombre usan la vista de personas existente y mantienen la marca de privacidad. Las explicaciones posteriores solo necesitan cantidades.
- Al preguntar si el asistente puede contactar a personas con reserva faltaba una explicación práctica. El diálogo distingue la respuesta en un chat de cita, la intervención manual y los límites del contacto saliente desde el chat privado.

## Comprobaciones

[Revisión de prueba 0cf2f2ff](https://github.com/EDDELI1985/eddeli/commit/0cf2f2ffb86be0dabc57b6d61a5f8a4c29214a76) · [Ejecución con 92 pruebas superadas](https://github.com/EDDELI1985/eddeli/actions/runs/53295349817).

Al principio el detector de borradores también reconocía una meta semanal con anuncios. Se dio prioridad al planificador existente y se añadió una prueba. En Windows se verificaron 91 casos. La comprobación estadística mediante Python no pudo iniciarse en ese equipo. La ejecución en Linux completó los 92 casos sin omisiones. Los ensayos automáticos de conversación usan respuestas controladas del proveedor y del almacenamiento.

En producción se comprobaron siete turnos del propietario y sus registros de respuesta. Se probó una consulta de agenda seguida de su explicación, una consulta de capacidades, un borrador con exclusiones y una edición de ese borrador, un plan con dos textos y una meta superior a su capacidad. El modelo GPT-OSS 120B generó textos de 17 y 8 palabras para máximos de 25 y 14. La elaboración de los borradores no produjo ninguna lectura operativa de agenda. Los dos últimos turnos conservaron el máximo diario y mostraron el límite en vez de sobrepasarlo. Los planes son estimaciones, sin confirmación de plazas. No se enviaron mensajes a terceros. Los siete turnos permanecen en la cuenta privada.

## Alcance y reversión

Las pruebas cubren estas familias de peticiones en español. Las expresiones ambiguas y las exclusiones poco frecuentes pueden requerir aclaración. Las reglas de continuidad conservan la ventana de conversación de 30 minutos y la separación por usuario. El chat no adquiere permiso de envío. Para revertir, desplegar únicamente `whatseli-chat` desde la base indicada con su verificación de sesión y sus dependencias originales. No se requiere modificar historiales.
