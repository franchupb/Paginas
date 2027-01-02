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

## Prueba local sin producción

Para revisar la rama antes de desplegar, ejecutá el Hosting Emulator local (no requiere facturación ni despliegue):

```powershell
Set-Location "$HOME\Documents\Paginas-TORITO-QA\TORITO"
firebase.cmd emulators:start --only hosting --project torito-56078
```

Abrí la URL local informada por Firebase Hosting Emulator. En **Biblioteca de ejercicios → Ejercicios guardados**, conectá la raíz del USB y usá el panel **Catálogo maestro del USB/SSD**. No hace falta abrir la consola del navegador ni recorrer manualmente los MP4.

## Referencias desde una ficha existente

1. Abrí una ficha ya existente de la Biblioteca.
2. En **Referencia al catálogo maestro USB**, buscá el ejercicio del catálogo.
3. Elegí **Vincular**. Se guarda únicamente el campo `catalogReference` dentro del registro existente, usando el guardado habitual de Biblioteca, permisos por categoría y control de revisión de Firestore.
4. Recargá y volvé a abrir esa ficha para verificar la referencia.
5. **Quitar referencia** elimina solo ese campo; no elimina la ficha ni el ejercicio de Biblioteca.

No se importan los 993 ejercicios como registros nuevos. La escritura de la referencia reutiliza la ruta de guardado existente; la prueba específica de persistencia entre recarga/dispositivos debe completarse en el emulador o entorno de prueba antes de producción.

## Limitaciones conocidas
- La File System Access API está disponible en navegadores de escritorio compatibles y contextos seguros; Safari/iPhone no permite seleccionar una carpeta raíz completa de esta manera. En iPhone se mantienen las funciones de Firebase y la selección manual de archivos soportada por el navegador.
- La búsqueda/indexación inicial lee metadatos y el JSON maestro; no calcula hashes nuevos ni reescribe índices.
- La interfaz de Biblioteca guarda y quita `catalogReference` mediante el guardado normal del registro existente; no crea una ficha duplicada. Verificá persistencia tras recarga y concurrencia en el entorno de prueba antes de producción.
- No se deben fusionar alias compartidos automáticamente.
