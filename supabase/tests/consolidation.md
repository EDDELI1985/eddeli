# Aceptación aislada de ELI · 20 de diciembre de 2026

Base 78f32f15. Solo para un entorno desechable. El parche de recuperación se mantiene fuera de migraciones automáticas. Ningún comando de este ensayo instala cambios en Supabase ni utiliza una clave del proveedor.

## Reproducción desde la raíz

Node 24.24.0, Python 3, Chromium 131, bash. ELI_V27_BROWSER señala un ejecutable local. En esta validación se usó el binario de @sparticuz/chromium 131.0.1. El directorio temporal de dependencias contiene @electric-sql/pglite 0.3.15 y playwright-core 1.56.1.

```bash
export ELI_V27_TEST_DEPS="$(mktemp -d)"
npm install --prefix "$ELI_V27_TEST_DEPS" --ignore-scripts --no-audit --no-fund @electric-sql/pglite@0.3.15 playwright-core@1.56.1
export ELI_V27_BROWSER="$(command -v chromium)"
node --test supabase/tests/{eli-brain,eli-v27-tasks,v28-edge}.mjs
node supabase/tests/consolidation.mjs
# Opcional. Solo índice y documentación pública de Groq, sin API de inferencia.
ELI_QA_PUBLIC_DOCS=1 node supabase/tests/consolidation.mjs
```

## Resultado del ensayo

- 41 de 41 pruebas de regresión del motor, tareas y rutas V28. El test antiguo buscaba el encabezado V27. Se verifica ahora el recibo del mensaje, el ID de tarea, la propiedad y la presencia de evidencia.
- Ocho grupos de comprobaciones integradas satisfactorios. El formulario del Centro de Control registra una meta diaria sintética de cuatro reservas. V29 y V30 generan un plan en la misma base local. El botón de informe solicita una tarea única del ejecutor V27 con un plan de agenda fijo. La cadena exacta del objetivo se reconoce sin inferencia. Otros objetivos siguen su planificador normal.
- WhatsEli guarda una serie, se cierra el contexto de Chromium, se vence la concesión del trabajador y el monitor V28 reencola la tarea. Los ciclos del trabajador se invocan desde la prueba. Al reabrir, el chat muestra el mismo ID, una sola entrega y el plan consultado mediante la RPC privada. El comando de lectura es «Estado de mi plan V30».
- La petición combinada recupera la serie. Python local calcula la mediana y la comprobación independiente exige 41. El adaptador de prueba simula una caída de Browser Search. Se comprueba que la serie no se incluye en la búsqueda y que el lector de respaldo encuentra la documentación de Code Execution. La corrida con acceso público solicitó tres páginas del catálogo. La etiqueta de modelo emitida por el código identifica la ruta seleccionada, sin inferencia externa.
- Cliente y representante reciben denegación para memoria administrativa, panel, tarea y estado privado. Se verifican el rol de la aplicación y las funciones SQL. La autenticación y el transporte del SDK se simulan con usuarios ficticios. El reloj de negocio está fijado al 15 de diciembre a las 09:00 de Cuba. El Club es local. Los plazos de autorización se calculan con el reloj de la base aislada.
- La recuperación V25/37 conserva el monitor V28 y el informe diario. Cuatro autorizaciones inválidas bloqueadas y una válida con un solo reintento, comprobación posterior y aviso privado. Se usa una respuesta de selección simulada, la validación del intercambio ocurre en PostgreSQL. Se excluyen del selector las observaciones V28. La ruta permanece deshabilitada por defecto y depende de configuración separada, consentimiento registrado y credenciales autorizadas.
- La prueba no acredita Groq en vivo, Supabase Auth real, transporte remoto, entrega push al dispositivo, lectura o sonido. La regresión histórica de Groq en https://github.com/EDDELI1985/eddeli/actions/runs/50536232705 corresponde al código anterior. Este resultado no autoriza despliegue.
