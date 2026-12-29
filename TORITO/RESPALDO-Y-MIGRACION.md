# Respaldo local y migración de categorías — TORITO

## Sin Google Cloud CLI ni facturación de Google Cloud

El respaldo se ejecuta desde el navegador, con la sesión autenticada de Fran, usando el SDK web que ya utiliza TORITO. No requiere `gcloud`, Google Cloud CLI, exportación administrada, activar Billing ni asociar una tarjeta.

Abrir `TORITO-Respaldo-Local.html` desde el Hosting de vista previa. Elegir una carpeta nueva en la PC o en un USB/SSD. El navegador guarda:
- Archivos JSON de las colecciones de Firestore enumeradas por el exportador.
- Subcolecciones `jugadoras` de cada sesión de `torito_tiempos_live`.
- Documentos históricos de planificación, gimnasio, calculadora y plantel incluidos explícitamente.
- Archivos multimedia que el usuario administrador pueda listar y descargar bajo `torito-videos`.
- `backup-verification.json`, con conteos, inventario y hashes SHA-256 de los archivos exportados.

## Condiciones importantes

1. Usar Chrome o Edge actualizado en una computadora; el exportador necesita la API de selección de carpetas.
2. Iniciar sesión como Fran administrador.
3. Antes de iniciar, pausar las escrituras y cargas en TORITO y mantenerlas pausadas hasta que termine. El SDK web no ofrece una lectura transaccional de todas las colecciones a un mismo instante; el proceso registra explícitamente que la copia se hizo con escrituras pausadas.
4. No cerrar la pestaña. Si alguna colección o carpeta Storage no puede leerse, el proceso se interrumpe y no certifica el respaldo.
5. Copiar la carpeta completa a una segunda ubicación física y comprobar que estén todos los archivos. No alcanza con guardar solo el manifiesto.

## Alcance y límites

Este es un respaldo de datos de Firestore y Storage, no una clonación completa del proyecto Firebase. No incluye Firebase Authentication (cuentas/contraseñas), Hosting, reglas, índices ni configuración de otros servicios. La lista de colecciones y subcolecciones es explícita porque el SDK web no puede descubrir todas las colecciones de Firestore automáticamente. No se debe afirmar que cubre datos fuera de esa lista.

El exportador intenta listar los archivos de Storage por categoría. Si las reglas actuales impiden listar una ruta, el proceso falla de forma visible: no habilita la migración. No se cambian `storage.rules`, `firebase.json` ni la configuración del proyecto para sortear permisos.

## Migración

1. Completar el respaldo local y mantener TORITO sin escrituras.
2. Copiar la carpeta completa a dos ubicaciones físicas.
3. Abrir `TORITO-Migrar-Categorias.html` en la vista previa.
4. Analizar las colecciones y resolver todos los conflictos.
5. Cargar el `backup-verification.json` recién generado (máximo una hora de antigüedad).
6. Aplicar solo cuando el manifiesto sea aceptado y no queden conflictos.
7. Volver a analizar; el resultado esperado es cero cambios candidatos y cero conflictos.
8. Guardar el informe junto a ambas copias.

La migración vuelve a leer cada documento en una transacción y se detiene si cambió desde el análisis. No borra documentos.

## Restauración

Todavía no hay un restaurador web integral validado para este formato. No importes manualmente los JSON ni uses una restauración improvisada sobre producción. La copia sirve como respaldo verificable y como base para implementar/probar la restauración controlada antes de cualquier migración de producción.
