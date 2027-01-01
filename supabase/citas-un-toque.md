# WhatsELI · Guardar mi chat en este navegador

## Uso

Desde el chat abierto al reservar, pulsa «Guardar mi chat» una vez y espera el aviso «Chat guardado». Si el teléfono es compartido, evita guardar el acceso. Al volver por WhatsELI en EDDELI o abrir la dirección de WhatsELI en el mismo navegador se abre la conversación guardada. Dentro de Opciones puedes cambiar de cita, vincularla a una cuenta, instalar EDDELI, usar otro dispositivo u olvidar el acceso local. El botón Volver permite salir a WhatsELI sin borrar la cita.

La clienta necesita internet para consultar su conversación. No se guarda una copia de los mensajes, el nombre o la foto en el navegador para este acceso. Borrar los datos del sitio, usar una pestaña privada, cambiar de navegador o abrir la web en una aplicación con almacenamiento separado puede impedir el regreso. Para llevarse la conversación a otro dispositivo conviene asociarla a una cuenta confirmada antes de perder el acceso. La reserva es independiente de la conservación del chat.

## Decisiones y límites

- Punto de partida [b4696344](https://github.com/EDDELI1985/eddeli/commit/b46963442847619df6e674154b4abc5c385e76e6). La ventana sin guardar sigue siendo de 24 horas. La conservación local se activa por elección explícita durante 180 días y se renueva al volver si ha pasado más de un día desde la última renovación. No hay cuentas anónimas de Auth ni correos en esta vía.
- Cada chat del Club utiliza su propia llave aleatoria de 256 bits. Al guardar se sustituye la llave temporal bajo bloqueo de la fila y se retira cualquier pase de traslado anterior. El servidor conserva la huella y mantiene la misma sala, mensajes, identidad, foto y operador. No identifica ni agrupa a personas por teléfono o nombre. La respuesta a «¿Cómo me llamo?» usa el nombre de la propia sala, sin enviárselo al modelo.
- La llave local se guarda en IndexedDB mediante AES-GCM con clave no exportable. El sitio autorizado y la persona que controla el navegador tienen acceso. Esto no sustituye al bloqueo del teléfono. No se incluye la llave de acceso en un enlace. Una marca local permite el regreso desde la portada y respeta enlaces de cuenta, invitaciones y vistas integradas. Una cuenta activa diferente no dispara el regreso automático. La función «Olvidar en este dispositivo» quita el acceso local y cierra las vistas compatibles del mismo origen. Con conexión también rota la llave en el servidor. Un dispositivo desconectado no garantiza revocación remota inmediata.
- Se comprueba la escritura y la lectura local antes de sustituir la llave temporal. El intento pendiente se conserva cifrado para reintentarlo si falla la red o se pierde la respuesta. Únicamente se muestra el éxito tras la confirmación. Si el almacenamiento está bloqueado, sigue disponible el chat temporal.
- La autorización se comprueba en el servidor. El acceso personal por cuenta sigue siendo independiente y requiere confirmación. No hay cambios en el catálogo, WhatsApp Business, el registro de citas ni los mensajes a terceros. Esta función no activa notificaciones.

## Control de publicación

Aplicar una sola vez el cambio SQL de `supabase/patches/eli_cita_dispositivo.sql` en EDDELI después de la versión con cuentas. Comprobar la respuesta negativa sin credenciales y los permisos antes de publicar la interfaz. No se requieren cambios en el proyecto Club ELI.

El primer ensayo mostró que la limpieza de una vista sin acceso podía quitar la llave que acababa de recibir la pestaña para una cita nueva. Ahora solo se retira la llave exacta de la conversación que termina. Se incluyó la entrada desde EDDELI con `?v=9` y la comprobación tras reiniciar el navegador con un perfil persistente.

Para una reversión, conservar las llaves de las citas guardadas. Si hay que suspender altas nuevas, ocultar solo el botón de guardado y mantener abierta la lectura de las salas y la vinculación a cuentas. No restaurar llaves anteriores, no acortar las fechas de los chats activos ni eliminar sus historiales.

## Evidencia

[Pruebas de esta revisión](https://github.com/EDDELI1985/eddeli/actions/runs/53199662465) · [Código y pruebas aisladas](https://github.com/EDDELI1985/eddeli/tree/7dcdc20d5f4da7b0cac5f079927f3173e72a95bd). Se utilizó Chrome con vistas móviles y un perfil persistente, Supabase Auth, PostgreSQL y PostgREST aislados. No se usaron citas de clientas ni correos reales. La comprobación no incluye teléfonos físicos ni la red de Cuba.

## Invitación de ELI dentro de la cita

Tras guardar el chat en este navegador, ELI ofrece «Descargar EDDELI» y «Ahora no» en la conversación. La invitación se dibuja en el dispositivo y no crea mensajes en la base de datos. Se oculta al descartarla o al usar la vista instalada. Opciones mantiene la instalación a petición. Cuando el navegador no ofrece el diálogo de instalación, se muestran los pasos manuales. Esto no solicita permiso de notificaciones.

[Pruebas de interfaz y acceso a citas](https://github.com/EDDELI1985/eddeli/actions/runs/53202333761) · [Código de las pruebas](https://github.com/EDDELI1985/eddeli/tree/4d6eba04a13f189344f20094d33752094636d1db). Chrome con tamaños móviles, conversación de prueba, simulación de la opción de instalación y de la vista instalada. No se instaló nada en teléfonos físicos.
