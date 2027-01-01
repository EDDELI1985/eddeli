# Identidad en las citas de WhatsEli · 1 de enero de 2027

Se conserva el piloto exclusivo de la cuenta propietaria de 0b2f8faf. Los formularios públicos, enlaces de WhatsApp, avisos y horarios se mantienen. El formulario del Club, el carnet y Estudio recortaban el nombre al primer término. Ahora el servidor conserva el nombre de la solicitud, hasta 160 caracteres, y ELI sigue saludando por el primero. El nombre lo facilita la persona que solicita la cita. La referencia abreviada ayuda a diferenciar nombres iguales. No constituye una verificación de identidad.

## Cómo comprobarlo

1. Abrir la [bandeja](https://eddeli1985.github.io/eddeli/whatseli/) con la cuenta propietaria. En Chats de citas, abrir uno de los dos historiales de prueba y comprobar los autores.
2. En la misma sesión, abrir la [prueba privada](https://eddeli1985.github.io/eddeli/citas-piloto.html) en otra pestaña. Elegir el ejemplo disponible y pulsar «Registrar y hablar con ELI». No cerrar la pestaña de invitada ni el chat durante la comprobación.
3. Elegir «Añadir foto» y una imagen de prueba. Ver la miniatura antes de pulsar «Guardar foto». Comprobarla en la bandeja y en los mensajes de la clienta. Pulsar «Quitar foto» y verificar que vuelven las iniciales. La actualización de la bandeja puede tardar unos 12 segundos.
4. Usar «Intervenir» en la bandeja y «Devolver a ELI» para alternar la atención. El asistente lleva la E dorada y el propietario figura como Dairovis · Salón.

## Alcance y datos

El navegador recorta una miniatura RGB de 64 × 64 sin enviar el archivo original ni sus metadatos. La guarda por chat con confirmación, sin URL pública. La bandeja descarga la miniatura al cambiar su versión. Las fotos no se envían a Groq. El cierre manual elimina la imagen y la caducidad impide consultarla. Los bytes de una foto caducada se purgan en la siguiente carga de foto. Antes de abrirlo al público, acordar conservación y borrado periódico. Cada conversación tiene un máximo de 20 guardados. Quitar la foto sigue siendo posible al alcanzar ese límite.

## Instalación y reversión

Aplicar eli_booking_identity.sql a WhatsEli y eli_booking_identity_club.sql al Club como migraciones atómicas tras los parches previos. Se mantienen los permisos revocados de las reservas reales y el límite de identificadores sintéticos. No mezclar la rama QA con main. Para revertir, restaurar los cuatro archivos de WhatsEli de 0b2f8faf y revocar la ejecución de las dos funciones de foto a los roles de aplicación. Los campos nuevos admiten el cliente anterior. Preservar el resto de conversaciones y reservas.

## Registro de pruebas

La [primera ejecución](https://github.com/EDDELI1985/eddeli/actions/runs/53148765123) comprobó dos conversaciones sin registro y detectó un error de alcance en los controles de la miniatura. Los manejadores se enlazaron dentro del editor y se añadió una comprobación explícita de que cancelar lo oculta. La [prueba de aceptación](https://github.com/EDDELI1985/eddeli/actions/runs/53149176023) usa el [candidato af890d9d](https://github.com/EDDELI1985/eddeli/commit/af890d9df241cea312f1f8196b35049c850330e1) en Chromium móvil con PostgreSQL, Auth y PostgREST aislados y datos sintéticos. Se ejercitan los componentes de la reserva y de la bandeja, la entrada privada, las fotos, la separación entre cuentas y el traspaso entre ELI y el salón. No se ocupan turnos ni se envían mensajes externos.
