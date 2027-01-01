# TORITO · Integración de catálogo USB (lectura no destructiva)

## Garantías
- La conexión del USB se realiza en modo **lectura** por defecto.
- Conectar/leer/indexar no crea carpetas, no crea ni reescribe `TORITO_USB_INDEX.json`, no mueve ni borra archivos.
- No modifica `CATALOGO-MAESTRO-TORITO.json`, las 993 fichas ni los 143 videos.
- No importa los 993 ejercicios a Firestore.
- Las carpetas heredadas `01_EJERCICIOS`–`12_RECURSOS` y `TORITO_USB_INDEX.json` siguen siendo compatibles.
- La Biblioteca y Firestore siguen siendo el sistema de sincronización entre dispositivos. El USB es una fuente local complementaria.
- La preparación automática de carpetas desde el gestor multimedia quedó deshabilitada.

## Estructura reconocida
- `EJERCICIOS/BASE-DATOS/CATALOGO-MAESTRO-TORITO.json`
- `EJERCICIOS/EJERCICIOS-INDIVIDUALES/MOVEKIT/<slug>/ficha.json`
- `EJERCICIOS/EJERCICIOS-INDIVIDUALES/WORKOUT-FREE/<slug>/ficha.json`
- `EJERCICIOS/EJERCICIOS-INDIVIDUALES/WORKOUT-FREE/<slug>/video.mp4`
- `VIDEOS`, `IMAGENES`, `RESPALDOS`, `MANIFIESTAS`
- Estructura numérica histórica e índice anterior.

## Pruebas automáticas
Desde la carpeta `TORITO`:

```powershell
npm.cmd run test:usb-catalog
node --check .\torito-usb-global.js
node --check .\torito-usb-media.js
node --check .\torito-usb-catalog.js
node --check .\TORITO-layout.js
```

## Uso desde la interfaz de Biblioteca

El selector **USB / Adjuntos → Seleccionar adjuntos** sirve para copiar archivos elegidos al USB; no es el explorador del catálogo y no debe usarse para recorrer los 993 ejercicios.

Para revisar las fichas originales:

1. Abrí **Biblioteca de ejercicios** y entrá en la pestaña **Ejercicios guardados**.
2. Abrí **USB / Adjuntos → Conectar USB/SSD** y elegí la raíz `D:\\TORITO-USB` en modo lectura.
3. En **Catálogo maestro del USB/SSD**, pulsá **Leer catálogo USB/SSD**.
4. Usá el buscador por nombre, alias, músculo, patrón de movimiento o equipamiento.
5. En cada resultado, **Ver ficha JSON** muestra el contenido de `ficha.json`; **Ver video MP4** reproduce el video local cuando el ejercicio tiene uno.
6. El panel informa cantidad de ejercicios, archivos indexados y rutas esperadas faltantes.

Esta exploración no importa ejercicios, no crea carpetas, no copia ni modifica archivos y no cambia Firestore. La referencia a un ejercicio de la Biblioteca existente se realiza desde la ficha guardada y conserva el control de permisos y revisión de concurrencia.

## Lectura local de los 993 registros
1. Ejecutá el Hosting Emulator local (no requiere facturación ni despliegue):

```powershell
Set-Location "$HOME\Documents\Paginas-TORITO-QA\TORITO"
firebase.cmd emulators:start --only hosting --project torito-56078
```

2. Abrí la URL local que informa Firebase Hosting Emulator (habitualmente `http://127.0.0.1:5000`).
3. Abrí el módulo Multimedia y pulsá **Conectar USB/SSD**. Seleccioná la raíz `D:\TORITO-USB`. La conexión debe solicitar solo lectura.
4. En la consola del navegador ejecutá:

```javascript
const scan = await window.TORITO_USB_CATALOG.scan();
console.table(scan);
if (scan.count !== 993) throw new Error("Se esperaban 993 ejercicios; encontrados: " + scan.count);
if (scan.missing.length) console.warn("Archivos faltantes:", scan.missing);
else console.info("Catálogo, fichas y videos esperados verificados.");
```

7. Probá búsquedas por nombre, alias, músculo, patrón y equipamiento:

```javascript
for (const term of ["sentadilla", "press militar", "quadriceps", "Plyometric", "dumbbell"]) {
  console.log(term, window.TORITO_USB_CATALOG.search(term).length);
}
```

8. Abrí una ficha y leé un video local sin copiarlo:

```javascript
const catalog = window.TORITO_USB_CATALOG;
const record = catalog.search("sentadilla", { limit: 1 })[0];
const ficha = await catalog.getFicha(record.RecordID);
console.log("Ficha:", ficha);
const video = await catalog.getVideo(record.RecordID);
console.log("Video:", video.name, video.size, video.type);
```

## Limitaciones conocidas
- La File System Access API está disponible en navegadores de escritorio compatibles y contextos seguros; Safari/iPhone no permite seleccionar una carpeta raíz completa de esta manera. En iPhone se mantienen las funciones de Firebase y la selección manual de archivos soportada por el navegador.
- La búsqueda/indexación inicial lee metadatos y el JSON maestro; no calcula hashes nuevos ni reescribe índices.
- Las referencias al catálogo se preparan como `catalogReference` en memoria. No se persisten automáticamente en Firestore: la integración de interfaz y guardado debe probarse contra el esquema real de Biblioteca antes de habilitar escritura.
- No se deben fusionar alias compartidos automáticamente.
