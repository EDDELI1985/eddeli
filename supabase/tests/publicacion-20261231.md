# WhatsEli · Publicación del 31 de diciembre de 2026

El propietario autorizó publicar las mejoras verificadas sin contratar servicios. El alcance se limitó a WhatsEli y su plan privado. No se crearon metas, reservas, autorizaciones de reparación ni trabajos programados nuevos.

## Registro de cambios

- [V29 preservada](https://github.com/EDDELI1985/eddeli/tree/backup/whatseli-v29-antes-20261231) en 60ad1d68. Se comprobó el código de la función anterior y se ensayó la reversión de los dos procesos de base de datos en una transacción descartada.
- [Aceptación en aislamiento](https://github.com/EDDELI1985/eddeli/actions/runs/52958531592) con 12 de 12 pruebas aprobadas en 9fbc3e09.
- [Publicación del código verificado](https://github.com/EDDELI1985/eddeli/commit/c7da70fab4c5262047a180d63ee284ef595c130e) y [configuración específica de EDDELI](https://github.com/EDDELI1985/eddeli/commit/16310877abf2941f2b79deca6a6d690d8bcfeb2e). Los indicadores explícitos tienen prioridad. La verificación de sesión se mantuvo activa. Se comprobaron los diez archivos desplegados y la [publicación de la interfaz](https://github.com/EDDELI1985/eddeli/actions/runs/52960538921).
- Migración manual eli_verified_v30_board_and_authorized_recovery. Los ciclos de V30 y de diagnóstico usan los procesos previos y bloques de excepciones separados. El plan requiere acceso del propietario. La recuperación exige autorización específica y un precedente verificado. No se provocaron fallos en producción.
- La primera consulta real de lógica devolvió el resultado correcto. Dos pestañas enviaron la misma solicitud antes de que terminara la primera. Se guardó una respuesta, pero se consumieron dos inferencias.
- [Pruebas de concurrencia](https://github.com/EDDELI1985/eddeli/actions/runs/52961205344) en be0b4636. Las seis pruebas pasaron sin usar Groq. El cambio usa Web Locks en navegadores compatibles y mantiene el envío anterior en los demás. [Corrección publicada](https://github.com/EDDELI1985/eddeli/commit/598c15a9a81878b48af6e0a71f29622c8120bd57) y [despliegue de Pages](https://github.com/EDDELI1985/eddeli/actions/runs/52961807506).

## Verificación posterior

En producción se consultó el plan sin modificarlo. El segundo ejercicio con el chat y el panel abiertos produjo una petición HTTP 200, una ejecución completa de GPT-OSS 120B y una respuesta privada guardada. La respuesta se recuperó al recargar el panel. No se comprobó el sonido en un teléfono físico ni la coordinación en navegadores sin Web Locks.

## Reversión

Para revertir solo la coordinación de pestañas, restaurar la interfaz de 16310877. Para volver a V29, restaurar los archivos de 60ad1d68 y desplegar la función anterior conservando la verificación JWT. Desconectar únicamente las llamadas añadidas a los dos procesos de base de datos, tras cotejar la definición anterior. Conservar los datos de objetivos y decisiones. Bloquear la interfaz V30 si se retira la función. No repetir migraciones ya aplicadas.
