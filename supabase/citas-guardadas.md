# EDDELI · Guardar un chat de cita en WhatsELI

## Uso

Desde el chat abierto con una solicitud pública del Club, la clienta elige «Descargar EDDELI y guardar mi chat» o «Ya tengo EDDELI». Puede seguir conversando sin guardar. El botón «Guardar chat» vuelve a mostrar el código. Hay una opción de instalación nativa cuando el navegador la ofrece y una guía manual para Android o iOS. Instalar la aplicación por sí solo no transfiere el acceso.

La clienta copia el código privado y abre WhatsELI desde EDDELI. Si tiene sesión abierta, revisa su cuenta y pega el código en «Mis chats del salón». Desde la pantalla de acceso puede pulsar «Tengo un código de cita» y entrar o crear una cuenta con correo y contraseña. El correo debe estar confirmado. Según la configuración de Auth, puede requerir abrir el mensaje de confirmación y entrar otra vez. El perfil de contactos (incluido el teléfono) es opcional para utilizar las citas. Una cuenta puede guardar varias conversaciones independientes. No se agrupan reservas por nombre o teléfono.

## Permisos

- El código es una credencial de un solo uso. Quien tenga el código y una cuenta confirmada puede ser la primera persona en guardarlo. No debe enviarse al operador. El servidor guarda su huella. La aplicación no lo incluye en enlaces ni lo escribe en el almacenamiento web. Copiarlo lo deja en el portapapeles del dispositivo.
- El código vence en 30 minutos o cuando vence el acceso de invitada, lo que suceda antes. Generar otro reemplaza al anterior. «Cerrar chat» cancela el acceso temporal. Se limitan los intentos a seis por cuenta en cinco minutos y se bloquea la sala al vincularla.
- La vinculación sustituye la clave de invitada y mantiene la misma conversación, foto, reserva, historial y estado del operador. El chat guardado deja de caducar a las 24 horas. Al eliminar la cuenta expira el acceso y se retira la foto. El historial del salón permanece sujeto al tratamiento existente.
- El acceso se comprueba mediante la identidad y la sesión activas de Supabase Auth. Cada apertura usa una credencial temporal en memoria válida hasta 15 minutos, renovada al utilizar el chat. No se aceptan nombres, teléfonos ni rutas como prueba de titularidad.
- Continúan vigentes el catálogo, la atención manual y el envío restringido de temas de belleza. Se conservan las funciones y permisos del Club, el servidor de diálogos y los proveedores de acceso existentes. No se requieren SMS, servicios de pago ni una aplicación nueva.

## Control de cambios

Base de publicación 7e3f9bbd1084bdaf4716da6bef295700e408cdbd. El parche eli_citas_guardadas.sql se aplica una sola vez en WhatsELI sobre eli_citas_automaticas.sql. Solo se habilita la interfaz tras verificar la migración.

Para detener nuevas vinculaciones se puede retirar el permiso de ejecución de eli_cita_pase a anon y restaurar el acceso anterior de invitadas. Conservar el acceso de lectura de los chats ya vinculados y las tablas privadas. Si todavía no hay vinculaciones se puede restaurar la interfaz de la base y las definiciones anteriores de eli_cita_enviar, eli_cita_dialogo y eli_cita_foto. No eliminar datos ni reactivar credenciales de invitadas.

## Evidencias

[Pruebas sobre la revisión 6e8cd3fa](https://github.com/EDDELI1985/eddeli/actions/runs/53162784663). Los cinco grupos de navegación móvil y los quince grupos del chat y sus permisos pasaron. Chromium utilizó una instancia temporal de PostgreSQL, PostgREST y Supabase Auth con cuentas de prueba. Se registró una cuenta, se recuperaron mensajes desde otro contexto, se comprobó el control del operador, se cerró sesión y se inició una nueva con el mismo historial. Se verificaron los códigos caducados y reutilizados, dos cuentas con un mismo código, el límite de intentos y la revocación del acceso temporal. No se creó ninguna reserva pública. El banco de pruebas simula el catálogo mínimo del Club y no ofrece las funciones ajenas al chat, como tarjetas regalo y administración general.

No se probó la instalación física en iOS o Android ni la entrega de un correo al teléfono de una clienta. El navegador y el proveedor de correo condicionan esos dos pasos.

En la base activa de WhatsELI se probó la emisión y limitación del código, la denegación del canje sin cuenta, los precios, la derivación y el retorno a ELI y el cierre. La prueba se revirtió en la misma transacción y se verificaron los permisos y las cuatro tablas privadas. No se modificaron las tablas del Club.
