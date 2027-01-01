# Acceso móvil a las citas de WhatsEli · 1 de enero de 2027

En 5eaa693a el acceso de Inicio a Reservar cita abría el formulario de Estudio, mientras el botón de WhatsEli estaba en la galería del Club. La aplicación instalada también podía mostrar una portada anterior al superar 120 ms de espera de red.

Se añadió el acceso antes de iniciar sesión en Reservar cita. Abre el formulario público de citas del Club sin enviar el del Estudio. Se conserva la reserva con cuenta y la opción de WhatsApp. El acceso se oculta durante el registro de Estudio y después de guardarlo para prevenir dobles solicitudes. La vista de respaldo, si falla la carga del módulo de Club, usa el mismo comprobante de invitada. No cambia la base de datos ni los permisos.

[Enlace directo al formulario](https://eddeli1985.github.io/eddeli/?reserva=whatseli#citas-club-eli). La aplicación actualiza la portada y los archivos de reservas al instalar el nuevo trabajador de servicio. Se reutiliza la caché para conservar las lecciones descargadas. Puede ser necesario cerrar y abrir de nuevo una aplicación en uso. No se fuerza la recarga de formularios abiertos.

[Pruebas de 20cf31e6](https://github.com/EDDELI1985/eddeli/actions/runs/53155448372). Chromium con ventanas de 360, 375 y 390 píxeles, servidor local y conexiones externas bloqueadas. Se verificaron ambas rutas, el enlace directo, la navegación con red lenta, el reemplazo de una portada antigua, la conservación de contenido descargado y la vista de respaldo. Ninguna solicitud real de cita. No equivale a una prueba física del dispositivo.

Para revertir la corrección, recuperar index.html, reservas-estudio.js y sw.js de 5eaa693a y volver a publicar. No eliminar datos ni registros de citas.
