# WhatsELI · Guardar la cita con el correo y la contraseña

Desde «Guardar chat», «Ya tengo EDDELI» y «Descargar EDDELI y guardar mi chat», se abre la pantalla de guardado de WhatsELI en la misma pestaña. La clienta escribe su correo y contraseña. Elige «Crear cuenta y guardar» o «Ya tengo cuenta · Entrar». No se exige completar un perfil social ni teclear el código de traslado.

Si ya hay una sesión, se indica el correo y se pide una acción expresa antes de asociar el chat. «Usar otra cuenta» permite cambiarla. Si el servicio de acceso exige verificar el correo, hay que abrir el enlace recibido y volver a la pestaña original. Si el navegador no comparte la sesión confirmada se puede volver a entrar en esa pestaña con las credenciales de la cuenta verificada.

## Acceso y límites

- La pestaña de la solicitud conserva el acceso de invitada ya existente. Abrir la dirección de guardado por sí sola no concede acceso. Los chats caducados y los cerrados no se pueden vincular.
- Se consulta la identidad de la sesión en el servidor antes de emitir el pase. Se concede el acceso mediante la sesión comprobada para la cuenta seleccionada. El pase se utiliza solo en memoria, fuera de la URL y del portapapeles. La aplicación no almacena la contraseña.
- Al completarse la operación se elimina la credencial de invitada en esa pestaña y se abre la misma sala, con el mismo historial y estado del operador. Si una interrupción de red impide ver el resultado, comprobar primero «Mis chats del salón».
- La instalación sigue disponible. Para trasladar el acceso antes de entrar en una cuenta desde otro navegador se conserva la alternativa «Usar otro dispositivo». El código de ese recorrido es privado y de un solo uso. Conviene guardar desde la pestaña original antes de cambiar de aplicación.
- Se reutilizan las funciones de pases y sesiones de la revisión 59456e39efc9d41895dfb09ac861c9e16e0b83c2. Sin cambios en la base de datos, ajustes de Auth, proveedores, reservas o formulario público. Siguen vigentes los límites de registro y de envío de correos de la cuenta actual.

## Verificación y reversión

La primera prueba comparaba el mensaje con toda la burbuja, incluida la identidad y la hora. Se corrigió para comparar por separado el contenido original exacto y el nombre de la clienta.

La segunda ejecución validó el alta, el acceso, la cuenta alternativa y el rechazo de una identidad pendiente. El navegador de prueba de una sola página no admitía abrir una segunda pestaña para simular el regreso del correo. Se cambió a un contexto de Chromium compartido entre ambas pestañas de prueba. Estas correcciones se limitaron a los ensayos. El código de la interfaz sigue siendo el de c91c6c22d2b51d303853b8f677fbe8838ed2e943.

[Pruebas de la revisión 9e03cef1](https://github.com/EDDELI1985/eddeli/actions/runs/53191313744). Se utilizaron Chromium y una instancia aislada de Supabase Auth y PostgreSQL. Se probaron alta, acceso existente, cambio de cuenta, reapertura del mismo chat y bloqueo de sesiones sin acceso. La confirmación del correo se hizo en el servicio de prueba. No se envió un correo real a clientas.

Para revertir la interfaz, restaurar los archivos de WhatsELI de la revisión base con una nueva versión de sus recursos web. No modificar las vinculaciones ya existentes ni las funciones de base de datos.
