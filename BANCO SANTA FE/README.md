# Banco Santa Fe · Futsal

Plataforma independiente basada en la versión de HORIZONTE, adaptada al Club Banco Provincial de Santa Fe.

- Firebase: `banco-santa-fe-futsal`
- Hosting: https://banco-santa-fe-futsal.web.app/
- Categorías: Sub 10, Sub 12, Sub 14, Sub 16 y Primera.
- Perfil administrativo informado: Fran (UID `taGYLByYjaXGXZQlwAnin8VWISy1`), activo, rol Admin, con acceso a las cinco categorías.

## Publicación

Abrí una terminal dentro de esta carpeta y ejecutá `firebase login` si todavía no iniciaste sesión. Luego:

```bash
firebase deploy
```

El archivo `firebase.json` publica Hosting y las reglas de Firestore y Storage de este club. La copia en GitHub no publica automáticamente Firebase ni crea cuentas en Authentication.

## Perfil de Fran

El documento debe existir en Firestore en `usuarios/taGYLByYjaXGXZQlwAnin8VWISy1`, y la cuenta correspondiente debe existir en Firebase Authentication del proyecto indicado. El contenido esperado está en `PERFILES-FIREBASE.md`.

## Seguridad

Las reglas incluidas restringen el acceso a perfiles autenticados y activos. Se adaptaron a las colecciones y al almacenamiento de esta copia; no se copiaron reglas abiertas de lectura/escritura. Revisalas en Firebase Console antes de publicarlas en producción.
