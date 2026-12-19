# ELI V29 · Candidata aislada para EDDELI

Referencia de producción V28.1 `a3b71a96`. La propuesta está en `patches/eli_v29_anticipation.sql`. No forma parte de las migraciones automáticas. Requiere autorización antes de instalarse, una transacción y el monitor de diagnóstico existente. La función invocadora utiliza los permisos del monitor. Las tablas privadas tienen RLS sin políticas para la aplicación. Ningún ayudante se expone como RPC de cliente.

## Criterios de decisión

- V29 consume la misma captura diaria de V28.1 en hora de La Habana. Los lunes se omiten. Solo genera recomendaciones por el canal privado de la propietaria validada en el servidor. Un fallo del análisis revierte sus cambios y devuelve el control a V28.1.
- Entre las 08 y las 20 h agrupa solicitudes sin confirmar de los próximos 90 minutos. Deduplica por día y hora del turno. Entre las 09 y las 17 h revisa oportunidades sin conflictos. Presenta hasta tres turnos libres con al menos una hora de margen. No bloquea horarios. Las recomendaciones llevan la hora de consulta.
- Revisa como máximo una vez al día los últimos 180 días de reservas locales. Incluye citas importadas con comprobante fechado. Requiere nombre y teléfono cubano normalizados, mismo servicio de mantenimiento y cuatro fechas distintas con intervalos de 10 a 56 días y dispersión máxima de siete días. Descarta coincidencias ambiguas, citas posteriores y solicitudes futuras locales del Club. La cobertura de reservas futuras remotas es parcial. Presenta hasta tres referencias con fecha estimada entre hoy y los tres días siguientes. No repite una misma referencia en 14 días. La revisión de una persona sigue siendo necesaria. No se envían mensajes a clientas.
- La primera medición completa sin conflictos entre las 20 y las 21 h guarda el número de reservas confirmadas o realizadas. Un día ausente nunca se sustituye por cero. Se conservan 120 días de referencia y 180 de decisiones, con limpieza en el siguiente corte válido. No se reconstruye el pasado.
- Cada domingo compara seis semanas completas de martes a domingo. La referencia exige una media de cinco o más reservas semanales y cuatro semanas con actividad entre las cinco anteriores. Destaca diferencias de al menos dos reservas y un 20 % redondeado. Proyecta solo si al menos cuatro de cinco cambios semanales coinciden con la dirección de la diferencia. Suma a la última semana la mitad del cambio medio semanal, redondea y limita el resultado a un mínimo de cero.
- La semana siguiente compara el error absoluto con el de repetir la última semana conocida. Si dos de hasta tres evaluaciones en ocho semanas no mejoran esa referencia, pausa la proyección. La comparación de hechos sigue disponible. El primer horario sugerido se contrasta con su ocupación a la hora del corte. Tras tres observaciones sin ocupación en dos semanas cambia el consejo comercial. No se infiere que una recomendación haya causado una reserva.
- Son umbrales iniciales de operación, sin calibración con datos reales. El monitor solo recibe detalle de hasta 40 citas. Un listado truncado se descarta para evitar sugerencias y proyecciones dudosas. La fecha de la cita y una referencia abreviada permiten revisar la hipótesis sin copiar teléfonos ni nombres a los mensajes.

## Ensayo reproducible

[Ensayo aislado con la versión candidata](https://github.com/EDDELI1985/eddeli/actions/runs/50416833932).

En PostgreSQL desechable y vacío con pgcrypto, sin acceso a red ni a datos reales, desde la raíz del repositorio:

```sh
set -o pipefail
python3 supabase/tests/v29-fixture.py | psql -X -v ON_ERROR_STOP=1 -d v29_empty
```

El ensayo reutiliza el entorno V28, con contactos ficticios, Club local y una transacción que termina en ROLLBACK. Solo para las definiciones simuladas de V28.1 se sustituyen dos comprobaciones de huella, pues el puente HTTP y las identidades difieren. El parche V29 se carga íntegro. La advertencia final P0001 se provoca expresamente para comprobar que el monitor sobrevive. El ensayo no mide entrega push, exactitud futura ni conectividad externa.
