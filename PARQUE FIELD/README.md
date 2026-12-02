# PARQUE FIELD

Copia independiente de la plataforma deportiva basada en TORITO, adaptada a la identidad provisoria negra y verde.

- Firebase: `parque-field`
- Hosting esperado: `https://parque-field.web.app/`
- Categorías: Sub 10, Sub 12, Sub 14, Sub 16 y Primera.
- Perfil informado por el administrador del club: Lucas Ledesma, Cuerpo Técnico, activo, con acceso a las cinco categorías.

## Importante
La configuración web de Firebase se encuentra en los módulos de la aplicación. Las reglas Firestore abiertas (`allow read, write: if true`) no son seguras para producción. Antes de cargar información real, configurar reglas con autenticación y autorización por rol/categoría. No se copiaron reglas abiertas.

El escudo incluido es una identidad provisoria PF; reemplazarlo por el escudo oficial cuando esté disponible.

La copia de archivos en GitHub no publica automáticamente el sitio en Firebase Hosting ni crea cuentas en Firebase Authentication/Firestore.