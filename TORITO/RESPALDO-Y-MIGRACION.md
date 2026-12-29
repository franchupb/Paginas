# Respaldo integral y migración de categorías — TORITO

## Qué respalda

`scripts/torito_backup_restore.py` crea una copia local de:
- Todos los documentos de la base Firestore `(default)`, recorriendo colecciones raíz y subcolecciones recursivamente, incluidos los casos donde quedó una subcolección bajo un documento padre eliminado.
- Todos los objetos del bucket predeterminado de Firebase Storage, incluyendo rutas y archivos multimedia.

El respaldo fija un `readTime` de Firestore para recorrer una misma instantánea lógica y guarda un manifiesto con SHA-256 del volcado y del inventario Storage. Compara nombres, generaciones, tamaños y checksums MD5/CRC32C de cada objeto remoto con la copia local. También conserva metadatos habituales de los objetos (tipo de contenido, caché, disposición, codificación, idioma, metadatos personalizados y retenciones). Si Firestore supera la ventana de lectura consistente o Storage cambia durante la copia, el proceso aborta sin certificar el respaldo.

No utiliza `gcloud firestore export`; no requiere activar billing ni configurar un bucket de exportación. Sí requiere Google Cloud CLI, permisos IAM adecuados y las operaciones normales de lectura/descarga pueden tener cargos según el volumen y el plan del proyecto. No incluye usuarios de Firebase Authentication, Hosting ni configuración de otros servicios. Tampoco replica ACL de objeto, IAM del bucket, clase de almacenamiento ni claves KMS; el acceso de TORITO a Storage sigue dependiendo de las reglas del bucket versionadas en Git.

## Requisitos

1. Instalar Google Cloud CLI con el componente `gcloud storage`.
2. Iniciar sesión con la cuenta que administra el proyecto y tiene permisos para leer Firestore y listar/descargar Storage:
   `gcloud auth login`
3. Seleccionar el proyecto:
   `gcloud config set project torito-56078`
4. Confirmar que esa cuenta tiene acceso a la base `(default)` y al bucket de Storage.

Si la API de Firebase no puede resolver el bucket predeterminado, identificá el nombre real en Firebase Console → Storage y pasalo mediante `--bucket`. No adivines el nombre.

## Crear el respaldo antes de migrar

Desde PowerShell, dentro de `TORITO`:

```powershell
python .\scripts\torito_backup_restore.py backup --output "$HOME\Documents\TORITO-Backups"
```

Si hace falta especificar el bucket real:

```powershell
python .\scripts\torito_backup_restore.py backup --output "$HOME\Documents\TORITO-Backups" --bucket "NOMBRE-REAL-DEL-BUCKET"
```

El proceso debe terminar con `RESPALDO VERIFICADO`. Conservá la carpeta completa `TORITO-backup-*` en dos ubicaciones físicas distintas (por ejemplo, disco de la PC y un disco externo). No alcanza con guardar solo `backup-verification.json`.

Verificar otra vez la copia local:

```powershell
python .\scripts\torito_backup_restore.py verify --backup "$HOME\Documents\TORITO-Backups\TORITO-backup-FECHA"
```

Reemplazá `TORITO-backup-FECHA` por el nombre exacto que creó el proceso.

## Validar restauración sin modificar producción

La simulación verifica hashes, inventario y estructura, pero no escribe nada:

```powershell
python .\scripts\torito_backup_restore.py restore --backup "$HOME\Documents\TORITO-Backups\TORITO-backup-FECHA"
```

La restauración real requiere `--confirm-restore` y una confirmación escrita. Restaura/reescribe los documentos respaldados y copia los objetos y metadatos indicados; no elimina documentos ni objetos creados después del respaldo. Es una restauración aditiva, no una limpieza destructiva del proyecto. No uses la restauración real como prueba sobre producción.

## Ejecutar y validar la migración

1. Crear y verificar el respaldo integral.
2. Mantener TORITO sin escrituras/cargas mientras se toma la copia.
3. Publicar una vista previa de Hosting, no producción.
4. Iniciar sesión como Fran en `TORITO-Migrar-Categorias.html`.
5. Analizar las colecciones y resolver todos los conflictos.
6. Cargar el archivo `backup-verification.json` de un respaldo de menos de una hora. La herramienta rechaza el JSON parcial antiguo.
7. Aplicar la migración. Cada documento se vuelve a leer dentro de una transacción; si cambió desde el análisis, la migración se detiene.
8. Volver a analizar. El resultado esperado es cero cambios candidatos y cero conflictos.
9. Guardar el informe final junto con la carpeta del respaldo.

## Límites de esta validación

- La copia local verifica que todos los documentos visibles a la cuenta IAM fueron recorridos en el mismo `readTime`, y que los objetos del bucket coinciden por nombre, generación, tamaño y checksum.
- El script incluye una restauración Firestore de prueba contra Emulator en CI. No se ha ejecutado una restauración real del respaldo de producción ni una restauración de Storage a un bucket de ensayo.
- El script no migra datos por sí mismo; la migración de categorías sigue siendo una acción explícita en la herramienta web.
- No desplegar reglas nuevas hasta completar el respaldo real, la migración, el análisis final y las pruebas de acceso con Fran y Liana.
