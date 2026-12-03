# Banco Santa Fe · Futsal

Copia independiente de la plataforma de HORIZONTE, adaptada al Club Banco Provincial de Santa Fe y a sus cinco categorías.

- Firebase project: `banco-santa-fe-futsal`
- Hosting: https://banco-santa-fe-futsal.web.app/
- Categorías: Sub 10, Sub 12, Sub 14, Sub 16 y Primera.
- Perfil administrativo: Fran, activo, rol Admin, UID `taGYLByYjaXGXZQlwAnin8VWISy1`.

## Publicación

Desde esta carpeta, con Firebase CLI instalada y sesión iniciada:

```bash
firebase deploy
```

Esto publica Hosting, Firestore Rules y Storage Rules del proyecto configurado en `.firebaserc`. Confirmá que Firebase CLI esté apuntando a `banco-santa-fe-futsal` antes de ejecutar el deploy.

## Firebase

La cuenta de Fran debe existir en Firebase Authentication. El perfil de Firestore debe estar en `usuarios/taGYLByYjaXGXZQlwAnin8VWISy1`; el contenido está documentado en `PERFILES-FIREBASE.md`.

Las reglas limitan el acceso a usuarios autenticados con perfil activo y a colecciones prefijadas de este club. Revisalas en Firebase Console antes de publicarlas en producción.
