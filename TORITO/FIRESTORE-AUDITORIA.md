# Auditoría de Firestore — TORITO

Fecha de revisión: 26/12/2026  
Rama: `fix/torito-biblioteca-sync-safety`  
Proyecto: `torito-56078`

## Resultado

Se preparó un primer conjunto de reglas cerradas por defecto y pruebas automatizadas. No se desplegaron reglas ni se modificaron datos de producción.

## Inventario auditado en el código

| Colección | Campo de categoría / alcance | Operaciones observadas | Política preparada |
|---|---|---|---|
| `usuarios/{uid}` | UID como ID; perfil contiene `activo`, `rol`, `categorias` | lectura de perfil propio | lectura propia; listado y cambios solo admin; sin alta/baja desde cliente |
| `torito_jugadoras` | `categoria` o legado `division` | consulta, alta, edición, baja | por categoría |
| `torito_partidos` | `division` o `categoria` | consulta, transacción de alta/edición/baja | por categoría |
| `torito_asistenciaTORITO` | `categoria` o `division` | consulta, transacción y sincronización | por categoría |
| `torito_configuracionAsistenciaTORITO` | `categoria`; ID derivado de categoría | lectura/escritura de días | por categoría |
| `torito_lesiones` | `categoria` o `division` | consulta, transacción y baja | por categoría |
| `torito_testeos_torito` | `division` en planillas/biblioteca; algunos registros consultan `categoria` | consulta, transacción y batch | por categoría |
| `torito_tiemposRendimiento` | `categoria` o `division` | consulta y transacciones | por categoría |
| `torito_biblioteca_ejercicios` | `categoria` | consulta, transacción de alta/edición/baja | por categoría; `Todas` solo lectura compartida |
| `torito_video_analisis` | `categoria` o legado `division` | consultas, transacciones y borrado de relacionados | por categoría |
| `torito_psicologia` | `categoria`, `division` y aliases históricos en el cliente | consulta y transacciones | por categoría |
| `informes_partidos` | `division` o `categoria` | consulta, transacción y baja | por categoría |
| `torito_informes_partidos` | `division` o `categoria` | consulta histórica | lectura por categoría; escritura solo admin |
| `torito_planificacion_categoriasTORITO` | ID normalizado (`sub10`…`primera`) y campo `categoria` | lectura/escritura por documento y migración admin | por categoría |
| `torito_gimnasio_categoriasTORITO` | ID normalizado y campo `categoria` | lectura/escritura por documento y migración admin | por categoría |
| `torito_calculadora_categoriasTORITO` | ID normalizado y campo `categoria` | lectura/escritura por documento | por categoría |
| `torito_configuracion_temporadaTORITO` | documento global `principal` | lectura general y escritura de configuración | lectura para perfiles activos; escritura admin |
| `torito_plantel/jugadoras` | documento legado compartido con todas las categorías | lectura de compatibilidad | solo admin |
| `torito_planificacionTORITO/principal` | documento legado compartido | migración/compatibilidad | solo admin |
| `torito_gimnasioTORITO/principal` | documento legado compartido | migración/compatibilidad | solo admin |
| `torito_calculadoraTORITO/principal` | documento legado compartido | migración/compatibilidad | solo admin |

## Hallazgos que requieren atención

1. El permiso de interfaz no es seguridad. Las reglas ahora consultan el perfil activo de `usuarios/{uid}` y no aceptan que el usuario se modifique a sí mismo.
2. Los documentos históricos pueden usar `division`; las reglas contemplan `categoria` y `division`, sin autorizar categorías ajenas.
3. Los documentos compartidos históricos se reservan al administrador para no filtrar el conjunto de categorías.
4. Se detectó una consulta en Vídeo Análisis que busca registros relacionados únicamente por `videoId`. Con reglas por categoría, esa consulta no demuestra el alcance autorizado. Debe incorporar también el filtro de categoría antes de activar estas reglas.
5. La biblioteca de ejercicios consulta por `categoria`; los registros nuevos deben seguir incluyendo ese campo. Los registros antiguos sin categoría verificable quedarán denegados hasta que se clasifiquen manualmente.
6. Las reglas no hacen una migración automática ni borran documentos existentes. La migración de los documentos compartidos sigue siendo una acción administrativa explícita.


7. Se unificaron las consultas de perfiles no administradores para usar únicamente el campo canónico `categoria`. Las escrituras nuevas lo exigen y, si también incluyen `division`, validan que ambos campos representen la misma categoría. Los documentos históricos que solo tengan `division` deben pasar por la herramienta admin-only `TORITO-Migrar-Categorias.html`; esta agrega `categoria` sin borrar ni reemplazar `division`. Los registros con campos contradictorios quedan excluidos de la migración y requieren revisión manual. El administrador conserva acceso a todas las colecciones para poder ejecutar esta normalización incluso después de publicar las reglas.

## Verificación pendiente

- Ejecutar `TORITO-Migrar-Categorias.html` con la cuenta admin, revisar los conflictos y repetir el análisis hasta que no queden documentos históricos sin categoría verificable.
- Ejecutar `npm install` y `npm run test:rules` dentro de `TORITO`; el workflow de GitHub Actions también ejecuta estas pruebas.
- Revisar el resultado del emulador antes de desplegar reglas.
- Hacer una prueba de lectura/escritura controlada en producción y probar el hosting publicado.
- Confirmar que los perfiles existentes tengan los campos y categorías de `PERFILES-FIREBASE.md`.

**Importante:** hasta completar esas verificaciones, no desplegar `firestore.rules` en producción. El despliegue de Hosting por sí solo no publica las reglas.
