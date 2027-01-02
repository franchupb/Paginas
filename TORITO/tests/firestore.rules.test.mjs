import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds
} from "@firebase/rules-unit-testing";
import {
  collection, deleteDoc, doc, getDoc, getDocs, or, query, runTransaction, setDoc, updateDoc, where
} from "firebase/firestore";

const projectId = "torito-56078";
let env;

before(async () => {
  const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");
  env = await initializeTestEnvironment({ projectId, firestore: { rules } });
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, "usuarios", "admin-uid"), {
      activo: true, usuario: "fran", rol: "admin",
      categorias: ["Sub 10", "Sub 12", "Sub 14", "Sub 16", "Primera"],
      puedeEditar: true, puedeEliminar: true, puedeGestionarUsuarios: true
    });
    await setDoc(doc(db, "usuarios", "liana-uid"), {
      activo: true, usuario: "liana", rol: "coordinadora",
      categorias: ["Primera"], puedeEditar: true,
      puedeEliminar: true, puedeGestionarUsuarios: true
    });
    await setDoc(doc(db, "usuarios", "staff-primera-uid"), {
      activo: true, usuario: "staff-primera", rol: "cuerpo_tecnico",
      categorias: ["Primera"], puedeEditar: true, puedeEliminar: false
    });
    await setDoc(doc(db, "usuarios", "staff-sub14-uid"), {
      activo: true, usuario: "staff-sub14", rol: "cuerpo_tecnico",
      categorias: ["Sub 14"], puedeEditar: true
    });
    await setDoc(doc(db, "usuarios", "staff-delete-uid"), {
      activo: true, usuario: "staff-delete", rol: "cuerpo_tecnico",
      categorias: ["Primera"], puedeEditar: true, puedeEliminar: true
    });
    await setDoc(doc(db, "usuarios", "staff-coordinator-uid"), {
      activo: true, usuario: "staff-coordinator", rol: "cuerpo_tecnico",
      categorias: ["Primera"], puedeEditar: true
    });
    await setDoc(doc(db, "usuarios", "coordinator-default-uid"), {
      activo: true, usuario: "coordinador", rol: "coordinadora",
      categorias: ["Primera"], puedeEliminar: false
    });
    await setDoc(doc(db, "usuarios", "coordinator-multi-uid"), {
      activo: true, usuario: "coordinador-multi", rol: "coordinadora",
      categorias: ["Primera", "Sub 14"], puedeEditar: true, puedeEliminar: true
    });
    await setDoc(doc(db, "usuarios", "player-uid"), {
      activo: true, usuario: "jugadora", nombre: "Jugadora Primera", rol: "jugadora",
      jugadora: "Jugadora Primera", jugadoraId: "jugadora-primera",
      categorias: ["Primera"], puedeEditar: false, puedeEliminar: false
    });
    await setDoc(doc(db, "torito_tiempos_live", "live-session-1"), {
      categoria: "Primera", estado: "running", modoVista: "en_vivo", bloqueActual: 1, totalBloques: 3, _syncRevision: 1
    });
    await setDoc(doc(db, "torito_tiempos_live", "live-session-1", "jugadoras", "jugadora-primera"), {
      sessionId: "live-session-1", jugadoraId: "jugadora-primera", nombre: "Jugadora Primera", categoria: "Primera", tiemposPorBloque: [12.4], _syncRevision: 1
    });
    await setDoc(doc(db, "torito_tiempos_live", "live-session-1", "jugadoras", "jugadora-otra"), {
      sessionId: "live-session-1", jugadoraId: "jugadora-otra", nombre: "Otra Jugadora", categoria: "Primera", tiemposPorBloque: [13.2], _syncRevision: 1
    });
    await setDoc(doc(db, "torito_tiempos_live", "live-session-revision-test"), {
      categoria: "Primera", estado: "running", modoVista: "en_vivo", bloqueActual: 1, totalBloques: 2, _syncRevision: 1
    });
    await setDoc(doc(db, "usuarios", "inactivo-uid"), {
      activo: false, usuario: "inactivo", rol: "editor",
      categorias: ["Primera"], puedeEditar: true
    });
    await setDoc(doc(db, "torito_jugadoras", "jugadora-primera"), {
      nombre: "Primera", categoria: "Primera"
    });
    await setDoc(doc(db, "torito_jugadoras", "jugadora-delete-liana"), {
      nombre: "Borrado Liana", categoria: "Primera"
    });
    await setDoc(doc(db, "torito_jugadoras", "jugadora-delete-coach"), {
      nombre: "Borrado cuerpo técnico", categoria: "Primera"
    });
    await setDoc(doc(db, "torito_jugadoras", "jugadora-delete-coordinator-default"), {
      nombre: "Borrado coordinadora", categoria: "Primera"
    });
    await setDoc(doc(db, "torito_jugadoras", "jugadora-sub14"), {
      nombre: "Sub 14", categoria: "Sub 14", division: "Sub 14"
    });
    await setDoc(doc(db, "torito_jugadoras", "jugadora-legacy-division"), {
      nombre: "Legacy division only", division: "Primera"
    });
    await setDoc(doc(db, "torito_planificacion_categoriasTORITO", "primera"), {
      categoria: "Primera", datos: {}
    });
    await setDoc(doc(db, "torito_planificacion_categoriasTORITO", "sub14"), {
      categoria: "Sub 14", datos: {}
    });
    await setDoc(doc(db, "torito_planificacion_categoriasTORITO", "coordinator-primera"), {
      categoria: "Primera", datos: {}
    });
    await setDoc(doc(db, "torito_biblioteca_ejercicios", "ejercicio-primera"), {
      id: "ejercicio-primera", categoria: "Primera", nombre: "Ejercicio"
    });
    await setDoc(doc(db, "torito_biblioteca_ejercicios", "ejercicio-case-variant"), {
      id: "ejercicio-case-variant", categoria: "pRiMeRa", nombre: "Ejercicio normalizado"
    });
    const categoriaDocs = [
      ["torito_partidos", "partido-primera", { categoria: "Primera" }],
      ["torito_asistenciaTORITO", "asistencia-primera", { categoria: "Primera", jugadoraId: "jugadora-primera" }],
      ["torito_configuracionAsistenciaTORITO", "diasEntrenamientoSemanaTORITO_primera", { categoria: "Primera", dias: [] }],
      ["torito_testeos_torito", "Primera_2026-12", { categoria: "Primera", division: "Primera" }],
      ["torito_tiemposRendimiento", "tiempo-primera", { categoria: "Primera" }],
      ["torito_video_analisis", "video-primera", { categoria: "Primera" }],
      ["informes_partidos", "informe-primera", { categoria: "Primera", division: "Primera" }],
      ["torito_informes_partidos", "informe-legacy-primera", { categoria: "Primera" }],
      ["torito_gimnasio_categoriasTORITO", "primera", { categoria: "Primera", datos: {} }],
      ["torito_calculadora_categoriasTORITO", "primera", { categoria: "Primera", plan: {} }]
    ];
    for (const [collectionName, id, data] of categoriaDocs) {
      await setDoc(doc(db, collectionName, id), data);
    }
    await setDoc(doc(db, "torito_multimedia_archivos", "multimedia-primera"), {
      nombre: "Informe Primera.pdf", mimeType: "application/pdf", categoria: "Primera",
      destinos: ["cloud"], createdAt: "2026-12-27T12:00:00.000Z", estado: "guardado"
    });
    await setDoc(doc(db, "torito_multimedia_archivos", "multimedia-sub14"), {
      nombre: "Video Sub 14.mp4", mimeType: "video/mp4", categoria: "Sub 14",
      destinos: ["cloud"], createdAt: "2026-12-27T12:00:00.000Z", estado: "guardado"
    });
    await setDoc(doc(db, "torito_configuracion_temporadaTORITO", "principal"), { configuracionTemporada: {} });
    await setDoc(doc(db, "torito_encuestas", "survey-anon"), {
      titulo: "Encuesta anónima", categoria: "Primera", destinatarios: ["jugadora-primera"],
      modoDestinatarios: "division", fechaAsistencia: "", privacidad: "anonima",
      preguntas: [{ id: "q1", texto: "¿Cómo te sentiste?", tipo: "texto", obligatoria: true, opciones: [] }],
      estado: "publicada", creadaPor: "Fran", creadaEn: new Date(), actualizadoEn: new Date(),
      tieneRespuestas: false, _syncRevision: 1, version: 1
    });
    await setDoc(doc(db, "torito_encuestas", "survey-anon-identity"), {
      titulo: "Encuesta anónima de prueba", categoria: "Primera", destinatarios: ["jugadora-primera"],
      modoDestinatarios: "manual", fechaAsistencia: "", privacidad: "anonima",
      preguntas: [{ id: "q1", texto: "Pregunta anónima", tipo: "texto", obligatoria: true, opciones: [] }],
      estado: "publicada", creadaPor: "Fran", creadaEn: new Date(), actualizadoEn: new Date(),
      tieneRespuestas: false, _syncRevision: 1, version: 1
    });
    await setDoc(doc(db, "torito_encuestas", "survey-identified"), {
      titulo: "Encuesta identificada", categoria: "Primera", destinatarios: ["jugadora-primera"],
      modoDestinatarios: "manual", fechaAsistencia: "", privacidad: "identificada",
      preguntas: [{ id: "q1", texto: "¿Cómo te sentiste?", tipo: "texto", obligatoria: true, opciones: [] }],
      estado: "publicada", creadaPor: "Fran", creadaEn: new Date(), actualizadoEn: new Date(),
      tieneRespuestas: false, _syncRevision: 1, version: 1
    });
    await setDoc(doc(db, "torito_encuestas", "survey-sub14"), {
      titulo: "Encuesta Sub 14", categoria: "Sub 14", destinatarios: ["jugadora-sub14"],
      modoDestinatarios: "division", fechaAsistencia: "", privacidad: "anonima",
      preguntas: [{ id: "q1", texto: "Pregunta Sub 14", tipo: "texto", obligatoria: true, opciones: [] }],
      estado: "publicada", creadaPor: "Toto", creadaEn: new Date(), actualizadoEn: new Date(),
      tieneRespuestas: false, _syncRevision: 1, version: 1
    });
    // Fixture hostil: una encuesta de Sub 14 apunta por error a una jugadora de Primera.
    // La regla de lectura debe impedir que esa destinataria vea una categoría ajena.
    await setDoc(doc(db, "torito_encuestas", "survey-sub14-misdirected"), {
      titulo: "Encuesta Sub 14 mal asignada", categoria: "Sub 14", destinatarios: ["jugadora-primera"],
      modoDestinatarios: "manual", fechaAsistencia: "", privacidad: "anonima",
      preguntas: [{ id: "q1", texto: "Pregunta de control", tipo: "texto", obligatoria: true, opciones: [] }],
      estado: "publicada", creadaPor: "Toto", creadaEn: new Date(), actualizadoEn: new Date(),
      tieneRespuestas: false, _syncRevision: 1, version: 1
    });

    await setDoc(doc(db, "torito_plantel", "jugadoras"), { lista: [] });
    await setDoc(doc(db, "torito_planificacionTORITO", "principal"), { datos: {} });
    await setDoc(doc(db, "torito_gimnasioTORITO", "principal"), { datos: {} });
    await setDoc(doc(db, "torito_calculadoraTORITO", "principal"), { plans: {} });
  });
});

after(async () => {
  if (env) await env.cleanup();
});

test("Fran administrador puede consultar jugadoras de todas las categorías", async () => {
  const db = env.authenticatedContext("admin-uid").firestore();
  const snap = await assertSucceeds(getDocs(collection(db, "torito_jugadoras")));
  assert.equal(snap.size, 6);
});

test("las jugadoras no pueden consultar ni comprobar IDs ajenos o inexistentes del plantel", async () => {
  const player = env.authenticatedContext("player-uid").firestore();
  const staff = env.authenticatedContext("staff-primera-uid").firestore();
  await assertFails(getDoc(doc(player, "torito_jugadoras", "jugadora-sub14")));
  await assertFails(getDoc(doc(player, "torito_jugadoras", "id-que-no-existe")));
  await assertSucceeds(getDoc(doc(staff, "torito_jugadoras", "id-que-no-existe")));
});

test("Liana puede consultar Primera por el campo canónico categoria", async () => {
  const db = env.authenticatedContext("liana-uid").firestore();
  const q = query(
    collection(db, "torito_jugadoras"),
    where("categoria", "in", ["Primera"])
  );
  const snap = await assertSucceeds(getDocs(q));
  assert.equal(snap.size, 4);
  assert.ok(snap.docs.some(snapshot => snapshot.id === "jugadora-primera"));
});

test("coordinadora queda limitada a Primera incluso si su perfil contiene otras categorías", async () => {
  const db = env.authenticatedContext("coordinator-multi-uid").firestore();
  await assertSucceeds(getDoc(doc(db, "torito_jugadoras", "jugadora-primera")));
  await assertFails(getDoc(doc(db, "torito_jugadoras", "jugadora-sub14")));
  await assertFails(getDoc(doc(db, "torito_planificacion_categoriasTORITO", "sub14")));
  await assertSucceeds(updateDoc(doc(db, "torito_planificacion_categoriasTORITO", "coordinator-primera"), {
    datos: { semanaCoordinadora: true }, _syncRevision: 1
  }));
});

test("coordinadora conserva borrado y gestión por rol aunque el perfil tenga un false heredado", async () => {
  const db = env.authenticatedContext("coordinator-default-uid").firestore();
  await assertSucceeds(deleteDoc(doc(db, "torito_jugadoras", "jugadora-delete-coordinator-default")));
  await assertSucceeds(getDoc(doc(db, "usuarios", "staff-coordinator-uid")));
});

test("Liana no puede consultar ni leer documentos de Sub 14", async () => {
  const db = env.authenticatedContext("liana-uid").firestore();
  const q = query(collection(db, "torito_jugadoras"), where("categoria", "in", ["Sub 14"]));
  await assertFails(getDocs(q));
  await assertFails(getDoc(doc(db, "torito_planificacion_categoriasTORITO", "sub14")));
});

test("Liana puede leer y actualizar la planificación de Primera", async () => {
  const db = env.authenticatedContext("liana-uid").firestore();
  const ref = doc(db, "torito_planificacion_categoriasTORITO", "primera");
  await assertSucceeds(getDoc(ref));
  await assertSucceeds(updateDoc(ref, { datos: { semana1: { sesiones: [] } }, _syncRevision: 1 }));
});

test("Liana no puede mover un documento de Primera a Sub 14", async () => {
  const db = env.authenticatedContext("liana-uid").firestore();
  const ref = doc(db, "torito_planificacion_categoriasTORITO", "primera");
  await assertFails(updateDoc(ref, { categoria: "Sub 14" }));
});

test("el historial de tiempos no permite borrado fisico aunque el usuario sea admin", async () => {
  const db = env.authenticatedContext("admin-uid").firestore();
  await assertFails(deleteDoc(doc(db, "torito_tiemposRendimiento", "tiempo-primera")));
});

test("Liana coordinadora puede borrar registros de Primera cuando tiene permiso explícito", async () => {
  const db = env.authenticatedContext("liana-uid").firestore();
  await assertSucceeds(deleteDoc(doc(db, "torito_jugadoras", "jugadora-delete-liana")));
  await assertFails(deleteDoc(doc(db, "torito_jugadoras", "jugadora-sub14")));
});

test("un usuario no puede elevar su propio perfil a administrador", async () => {
  const db = env.authenticatedContext("liana-uid").firestore();
  await assertFails(updateDoc(doc(db, "usuarios", "liana-uid"), {
    rol: "admin", puedeEliminar: true, puedeGestionarUsuarios: true
  }));
});

test("una cuenta inactiva y una sesión anónima no pueden leer datos", async () => {
  const inactiveDb = env.authenticatedContext("inactivo-uid").firestore();
  const anonymousDb = env.unauthenticatedContext().firestore();
  await assertFails(getDocs(collection(inactiveDb, "torito_jugadoras")));
  await assertFails(getDocs(collection(anonymousDb, "torito_jugadoras")));
});

test("Liana gestiona perfiles de Primera, pero no perfiles de otras categorías ni administradores", async () => {
  const db = env.authenticatedContext("liana-uid").firestore();
  await assertSucceeds(getDoc(doc(db, "usuarios", "staff-primera-uid")));
  await assertFails(getDoc(doc(db, "usuarios", "staff-sub14-uid")));
  await assertFails(getDoc(doc(db, "usuarios", "admin-uid")));
  await assertSucceeds(updateDoc(doc(db, "usuarios", "staff-primera-uid"), {
    nombre: "Personal Primera actualizado"
  }));
  await assertFails(updateDoc(doc(db, "usuarios", "staff-primera-uid"), {
    categorias: ["Primera", "Sub 14"]
  }));
  await assertFails(updateDoc(doc(db, "usuarios", "staff-primera-uid"), {
    rol: "admin"
  }));
  await assertSucceeds(deleteDoc(doc(db, "usuarios", "staff-primera-uid")));
});

test("los usuarios activos pueden leer y consultar la biblioteca de su categoría", async () => {
  const db = env.authenticatedContext("liana-uid").firestore();
  await assertSucceeds(getDoc(doc(db, "torito_biblioteca_ejercicios", "ejercicio-primera")));
  await assertSucceeds(getDocs(query(
    collection(db, "torito_biblioteca_ejercicios"), where("categoria", "in", ["Primera"])
  )));
});

test("Biblioteca normaliza variantes de mayúsculas y minúsculas al listar", async () => {
  const db = env.authenticatedContext("liana-uid").firestore();
  await assertSucceeds(getDoc(doc(db, "torito_biblioteca_ejercicios", "ejercicio-case-variant")));
  const snap = await assertSucceeds(getDocs(query(
    collection(db, "torito_biblioteca_ejercicios"), where("categoria", "==", "pRiMeRa")
  )));
  assert.equal(snap.size, 1);
});

test("Liana no puede crear una categoría autorizada bajo el ID de otra categoría", async () => {
  const db = env.authenticatedContext("liana-uid").firestore();
  await assertFails(setDoc(doc(db, "torito_planificacion_categoriasTORITO", "sub14"), {
    categoria: "Primera", datos: {}
  }));
});

test("coordinadora conserva el permiso de edición predeterminado del sistema", async () => {
  const db = env.authenticatedContext("coordinator-default-uid").firestore();
  await assertSucceeds(updateDoc(
    doc(db, "torito_planificacion_categoriasTORITO", "primera"),
    { datos: { semana2: { sesiones: [] } }, _syncRevision: 2 }
  ));
});

test("Liana puede consultar una planilla de testeos vacía solo de Primera", async () => {
  const db = env.authenticatedContext("liana-uid").firestore();
  const propia = await assertSucceeds(getDoc(doc(db, "torito_testeos_torito", "Primera_2027-01")));
  assert.equal(propia.exists(), false);
  const ajenaInexistente = await assertSucceeds(getDoc(doc(db, "torito_testeos_torito", "Sub_14_2027-01")));
  assert.equal(ajenaInexistente.exists(), false);
});

test("Liana accede a las colecciones de Primera y no a las colecciones de Sub 14", async () => {
  const db = env.authenticatedContext("liana-uid").firestore();
  const propias = [
    ["torito_partidos", "partido-primera"],
    ["torito_asistenciaTORITO", "asistencia-primera"],
    ["torito_configuracionAsistenciaTORITO", "diasEntrenamientoSemanaTORITO_primera"],
    ["torito_testeos_torito", "Primera_2026-12"],
    ["torito_tiemposRendimiento", "tiempo-primera"],
    ["informes_partidos", "informe-primera"],
    ["torito_informes_partidos", "informe-legacy-primera"],
    ["torito_gimnasio_categoriasTORITO", "primera"],
    ["torito_calculadora_categoriasTORITO", "primera"]
  ];
  for (const [collectionName, id] of propias) {
    await assertSucceeds(getDoc(doc(db, collectionName, id)));
  }
  await assertFails(getDoc(doc(db, "torito_video_analisis", "video-primera")));
  // Planificación consulta este documento: el personal activo puede leerlo, pero solo admin escribe.
  await assertSucceeds(getDoc(doc(db, "torito_configuracion_temporadaTORITO", "principal")));
  await assertFails(updateDoc(doc(db, "torito_configuracion_temporadaTORITO", "principal"), { configuracionTemporada: { temporada: 2027 } }));
  for (const [collectionName, id] of [
    ["torito_plantel", "jugadoras"],
    ["torito_planificacionTORITO", "principal"],
    ["torito_gimnasioTORITO", "principal"],
    ["torito_calculadoraTORITO", "principal"]
  ]) {
    await assertFails(getDoc(doc(db, collectionName, id)));
  }
});

test("los documentos globales históricos siguen disponibles para Fran", async () => {
  const db = env.authenticatedContext("admin-uid").firestore();
  for (const [collectionName, id] of [
    ["torito_plantel", "jugadoras"],
    ["torito_planificacionTORITO", "principal"],
    ["torito_gimnasioTORITO", "principal"],
    ["torito_calculadoraTORITO", "principal"]
  ]) {
    await assertSucceeds(getDoc(doc(db, collectionName, id)));
  }
});

test("Liana no puede crear registros con categoria y division contradictorias", async () => {
  const db = env.authenticatedContext("liana-uid").firestore();
  await assertFails(setDoc(doc(db, "torito_jugadoras", "categoria-inconsistente"), {
    nombre: "Registro inconsistente", categoria: "Primera", division: "Sub 14"
  }));
});

test("Liana consulta listas usando exclusivamente categoria canónica", async () => {
  const db = env.authenticatedContext("liana-uid").firestore();
  await assertSucceeds(getDoc(doc(db, "torito_jugadoras", "jugadora-primera")));
  await assertSucceeds(getDocs(query(
    collection(db, "torito_jugadoras"), where("categoria", "in", ["Primera"])
  )));
  await assertFails(getDoc(doc(db, "torito_jugadoras", "jugadora-legacy-division")));
});


test("Liana puede consultar, crear y eliminar metadatos multimedia de Primera", async () => {
  const db = env.authenticatedContext("liana-uid").firestore();
  const q = query(
    collection(db, "torito_multimedia_archivos"),
    where("categoria", "in", ["Primera"])
  );
  const snap = await assertSucceeds(getDocs(q));
  assert.equal(snap.size, 1);
  const nuevo = doc(db, "torito_multimedia_archivos", "nuevo-multimedia-primera");
  await assertSucceeds(setDoc(nuevo, {
    nombre: "Nuevo informe.pdf", mimeType: "application/pdf", categoria: "Primera",
    destinos: ["cloud"], createdAt: "2026-12-27T13:00:00.000Z", estado: "guardado"
  }));
  await assertSucceeds(deleteDoc(nuevo));
});

test("Liana no puede leer, listar ni crear metadatos multimedia de Sub 14", async () => {
  const db = env.authenticatedContext("liana-uid").firestore();
  await assertFails(getDoc(doc(db, "torito_multimedia_archivos", "multimedia-sub14")));
  await assertFails(getDocs(query(
    collection(db, "torito_multimedia_archivos"),
    where("categoria", "in", ["Sub 14"])
  )));
  await assertFails(setDoc(doc(db, "torito_multimedia_archivos", "nuevo-multimedia-sub14"), {
    nombre: "Archivo ajeno.mp4", mimeType: "video/mp4", categoria: "Sub 14",
    destinos: ["cloud"], createdAt: "2026-12-27T13:00:00.000Z", estado: "guardado"
  }));
});

test("una jugadora no puede leer ni escribir metadatos multimedia", async () => {
  const db = env.authenticatedContext("player-uid").firestore();
  await assertFails(getDoc(doc(db, "torito_multimedia_archivos", "multimedia-primera")));
  await assertFails(getDocs(collection(db, "torito_multimedia_archivos")));
  await assertFails(setDoc(doc(db, "torito_multimedia_archivos", "player-file"), {
    nombre: "No autorizado.pdf", categoria: "Primera"
  }));
});

test("Fran administrador puede consultar todas las divisiones del índice multimedia", async () => {
  const db = env.authenticatedContext("admin-uid").firestore();
  const snap = await assertSucceeds(getDocs(collection(db, "torito_multimedia_archivos")));
  assert.equal(snap.size, 2);
});


test("el cuerpo técnico solo puede borrar si tiene permiso explícito y dentro de su categoría", async () => {
  const sinPermiso = env.authenticatedContext("staff-primera-uid").firestore();
  const conPermiso = env.authenticatedContext("staff-delete-uid").firestore();
  await assertFails(deleteDoc(doc(sinPermiso, "torito_jugadoras", "jugadora-delete-coach")));
  await assertSucceeds(deleteDoc(doc(conPermiso, "torito_jugadoras", "jugadora-delete-coach")));
  await assertFails(deleteDoc(doc(conPermiso, "torito_jugadoras", "jugadora-sub14")));
});

test("solo administradores pueden consultar o modificar Vídeo Análisis", async () => {
  const admin = env.authenticatedContext("admin-uid").firestore();
  const staff = env.authenticatedContext("liana-uid").firestore();
  const player = env.authenticatedContext("player-uid").firestore();
  await assertSucceeds(getDoc(doc(admin, "torito_video_analisis", "video-primera")));
  await assertSucceeds(getDocs(collection(admin, "torito_video_analisis")));
  await assertFails(getDoc(doc(staff, "torito_video_analisis", "video-primera")));
  await assertFails(getDocs(collection(staff, "torito_video_analisis")));
  await assertFails(setDoc(doc(staff, "torito_video_analisis", "staff-video"), { categoria: "Primera" }));
  await assertFails(deleteDoc(doc(staff, "torito_video_analisis", "video-primera")));
  await assertFails(getDoc(doc(player, "torito_video_analisis", "video-primera")));
});


test("las jugadoras pueden leer solo su documento individual de asistencia", async () => {
  const player = env.authenticatedContext("player-uid").firestore();
  const own = doc(player, "torito_asistenciaTORITO", "asistencia-primera");
  await assertSucceeds(getDoc(own));
  const ownQuery = query(
    collection(player, "torito_asistenciaTORITO"),
    where("jugadoraId", "==", "jugadora-primera"),
    where("categoria", "==", "Primera")
  );
  const snap = await assertSucceeds(getDocs(ownQuery));
  assert.equal(snap.size, 1);
  await assertFails(updateDoc(own, { estado: "ausente" }));
  await assertFails(deleteDoc(own));
  await assertFails(setDoc(doc(player, "torito_asistenciaTORITO", "new-attendance"), {
    categoria: "Primera", jugadoraId: "jugadora-primera"
  }));
});

test("el cuerpo técnico puede recuperar sesiones y jugadoras de su categoría", async () => {
  const db = env.authenticatedContext("liana-uid").firestore();
  const sessions = await assertSucceeds(getDocs(query(collection(db, "torito_tiempos_live"), where("categoria", "==", "Primera"))));
  assert.equal(sessions.size, 2);
  const players = await assertSucceeds(getDocs(collection(db, "torito_tiempos_live", "live-session-1", "jugadoras")));
  assert.equal(players.size, 2);
});

test("una revisión obsoleta no puede sobrescribir una sesión desde otro dispositivo", async () => {
  const db = env.authenticatedContext("liana-uid").firestore();
  const ref = doc(db, "torito_tiempos_live", "live-session-revision-test");
  await assertSucceeds(updateDoc(ref, { estado: "paused", _syncRevision: 2 }));
  await assertFails(updateDoc(ref, { estado: "running", _syncRevision: 2 }));
});

test("la jugadora solo puede leer su propio documento de tiempos en vivo", async () => {
  const db = env.authenticatedContext("player-uid").firestore();
  await assertSucceeds(getDoc(doc(db, "torito_tiempos_live", "live-session-1")));
  const own = await assertSucceeds(getDoc(doc(db, "torito_tiempos_live", "live-session-1", "jugadoras", "jugadora-primera")));
  assert.equal(own.data().nombre, "Jugadora Primera");
  await assertFails(getDoc(doc(db, "torito_tiempos_live", "live-session-1", "jugadoras", "jugadora-otra")));
  await assertFails(getDocs(collection(db, "torito_tiempos_live", "live-session-1", "jugadoras")));
});

test("la jugadora no puede escribir su estado ni el de otra jugadora", async () => {
  const db = env.authenticatedContext("player-uid").firestore();
  await assertFails(setDoc(doc(db, "torito_tiempos_live", "live-session-1", "jugadoras", "jugadora-primera"), {
    tiemposPorBloque: [1]
  }, { merge: true }));
});

test("el documento padre en vivo rechaza listas o datos de otras jugadoras", async () => {
  const db = env.authenticatedContext("liana-uid").firestore();
  await assertFails(setDoc(doc(db, "torito_tiempos_live", "unsafe-session"), {
    categoria: "Primera", estado: "running", jugadoras: ["jugadora-primera", "jugadora-otra"]
  }));
});

test("el cuerpo técnico puede actualizar documentos individuales de su categoría", async () => {
  const db = env.authenticatedContext("liana-uid").firestore();
  await assertSucceeds(setDoc(doc(db, "torito_tiempos_live", "live-session-1", "jugadoras", "jugadora-primera"), {
    estado: "paused", tiemposPorBloque: [12.4, 12.8], _syncRevision: 2
  }, { merge: true }));
  await assertFails(setDoc(doc(db, "torito_tiempos_live", "live-session-1", "jugadoras", "jugadora-primera"), {
    jugadoraId: "jugadora-otra", categoria: "Primera", nombre: "Otra"
  }, { merge: true }));
});


test("flujo en vivo play, pausa, bloque y cierre entrega solo el resumen propio", async () => {
  const coach = env.authenticatedContext("liana-uid").firestore();
  const player = env.authenticatedContext("player-uid").firestore();
  const parent = doc(coach, "torito_tiempos_live", "live-session-1");
  const ownCoach = doc(coach, "torito_tiempos_live", "live-session-1", "jugadoras", "jugadora-primera");
  const ownPlayer = doc(player, "torito_tiempos_live", "live-session-1", "jugadoras", "jugadora-primera");

  await assertSucceeds(updateDoc(parent, { estado: "running", bloqueActual: 1, blockStartedAt: "2026-12-27T12:00:00.000Z", _syncRevision: 2 }));
  await assertSucceeds(setDoc(ownCoach, { estado: "running", bloqueActual: 1, elapsedMs: 0, blockStartedAt: "2026-12-27T12:00:00.000Z", _syncRevision: 3 }, { merge: true }));
  assert.equal((await assertSucceeds(getDoc(ownPlayer))).data().estado, "running");

  await assertSucceeds(updateDoc(parent, { estado: "paused", blockStartedAt: null, elapsedMs: 4500, _syncRevision: 3 }));
  await assertSucceeds(setDoc(ownCoach, { estado: "paused", blockStartedAt: null, elapsedMs: 4500, _syncRevision: 4 }, { merge: true }));
  assert.equal((await assertSucceeds(getDoc(ownPlayer))).data().elapsedMs, 4500);

  await assertSucceeds(updateDoc(parent, { estado: "rest", bloqueActual: 2, blockStartedAt: null, _syncRevision: 4 }));
  await assertSucceeds(setDoc(ownCoach, {
    estado: "rest", bloqueActual: 2, elapsedMs: 0, bloqueFinalizado: false,
    bloques: [{ numero: 1, tiempoSegundos: 4.5, inicio: "2026-12-27T12:00:00.000Z", fin: "2026-12-27T12:00:04.500Z" }],
    tiemposPorBloque: [4.5], _syncRevision: 5
  }, { merge: true }));
  const afterBlock = (await assertSucceeds(getDoc(ownPlayer))).data();
  assert.equal(afterBlock.tiemposPorBloque[0], 4.5);

  await assertSucceeds(updateDoc(parent, { estado: "closed", finSesion: "2026-12-27T12:01:00.000Z", _syncRevision: 5 }));
  await assertSucceeds(setDoc(ownCoach, { estado: "closed", finSesion: "2026-12-27T12:01:00.000Z", _syncRevision: 6 }, { merge: true }));
  const summary = (await assertSucceeds(getDoc(ownPlayer))).data();
  assert.equal(summary.estado, "closed");
  assert.equal(summary.nombre, "Jugadora Primera");
  await assertFails(getDoc(doc(player, "torito_tiempos_live", "live-session-1", "jugadoras", "jugadora-otra")));
});

test("las jugadoras no pueden leer datos privados de otras jugadoras ni listados de la categoría", async () => {
  const db = env.authenticatedContext("player-uid").firestore();
  await assertSucceeds(getDoc(doc(db, "torito_jugadoras", "jugadora-primera")));
  await assertFails(getDoc(doc(db, "torito_jugadoras", "jugadora-sub14")));
  await assertFails(getDocs(collection(db, "torito_jugadoras")));
  await assertSucceeds(getDoc(doc(db, "torito_asistenciaTORITO", "asistencia-primera")));
  await assertFails(getDocs(collection(db, "torito_asistenciaTORITO")));
  await assertFails(getDoc(doc(db, "torito_asistenciaTORITO", "asistencia-otra")));
  await assertFails(getDoc(doc(db, "torito_gimnasio_categoriasTORITO", "primera")));
  await assertFails(getDoc(doc(db, "torito_testeos_torito", "Primera_2026-12")));
  await assertFails(getDocs(collection(db, "torito_testeos_torito")));
});


test("planificación exige revisión global incremental en el servidor", async () => {
  const admin = env.authenticatedContext("admin-uid").firestore();
  const ref = doc(admin, "torito_planificacion_categoriasTORITO", "primera");
  await assertFails(updateDoc(ref, { datos: { semanaNueva: {} } }));
  await assertFails(updateDoc(ref, { datos: { semanaNueva: {} }, _syncRevision: 2 }));
  await assertFails(updateDoc(ref, { datos: { semanaNueva: { valor: 2 } }, _syncRevision: 4 }));
  await assertSucceeds(updateDoc(ref, { datos: { semanaNueva: { valor: 3 } }, _syncRevision: 3 }));
});


test("la configuración de días de Sub 14 admite el ID real y exige revisión incremental", async () => {
  const db = env.authenticatedContext("staff-sub14-uid").firestore();
  const ref = doc(db, "torito_configuracionAsistenciaTORITO", "diasEntrenamientoSemanaTORITO_sub%2014");
  await assertSucceeds(getDoc(ref));
  await assertFails(getDoc(doc(db, "torito_configuracionAsistenciaTORITO", "diasEntrenamientoSemanaTORITO_primera")));
  await assertSucceeds(setDoc(ref, {
    categoria: "Sub 14", dias: [1, 3, 5], _syncRevision: 1,
    actualizadoEn: "2027-01-02T12:00:00.000Z"
  }));
  await assertSucceeds(updateDoc(ref, { dias: [1, 4], _syncRevision: 2 }));
  await assertFails(updateDoc(ref, { dias: [2, 4], _syncRevision: 2 }));
  const coordinator = env.authenticatedContext("liana-uid").firestore();
  await assertFails(getDoc(doc(coordinator, "torito_configuracionAsistenciaTORITO", "diasEntrenamientoSemanaTORITO_sub%2014")));
});

test("las jugadoras solo consultan encuestas asignadas y no pueden listar respuestas", async () => {
  const player = env.authenticatedContext("player-uid").firestore();
  await assertSucceeds(getDoc(doc(player, "torito_encuestas", "survey-anon")));
  await assertFails(getDoc(doc(player, "torito_encuestas", "survey-sub14")));
  await assertFails(getDoc(doc(player, "torito_encuestas", "survey-sub14-misdirected")));
  const assigned = await assertSucceeds(getDocs(query(
    collection(player, "torito_encuestas"),
    where("categoria", "==", "Primera"),
    where("destinatarios", "array-contains", "jugadora-primera")
  )));
  assert.equal(assigned.size, 3);
  await assertFails(getDocs(query(
    collection(player, "torito_encuestas"),
    where("categoria", "==", "Sub 14"),
    where("destinatarios", "array-contains", "jugadora-primera")
  )));
  await assertFails(getDocs(collection(player, "torito_encuestas")));
  await assertFails(getDocs(collection(player, "torito_encuestas", "survey-anon", "respuestas")));
});

test("una encuesta anónima acepta una sola respuesta por jugadora sin guardar identidad", async () => {
  const player = env.authenticatedContext("player-uid").firestore();
  const survey = doc(player, "torito_encuestas", "survey-anon");
  const marker = doc(player, "torito_encuestas", "survey-anon", "participacion", "jugadora-primera");
  const response = doc(collection(player, "torito_encuestas", "survey-anon", "respuestas"));
  await assertFails(updateDoc(survey, { tieneRespuestas: true }));
  // Un marcador sin una respuesta real tampoco puede bloquear la encuesta.
  await assertFails(runTransaction(player, async tx => {
    tx.update(survey, { tieneRespuestas: true });
    tx.set(marker, {
      encuestaId: "survey-anon", responseId: "respuesta-inexistente", creadaEn: new Date()
    });
  }));
  await assertFails(setDoc(response, {
    encuestaId: "survey-anon", privacidad: "anonima",
    respuestas: { q1: "Bien" }, creadaEn: new Date()
  }));
  await assertSucceeds(runTransaction(player, async tx => {
    const surveySnap = await tx.get(survey);
    const markerSnap = await tx.get(marker);
    assert.equal(surveySnap.exists(), true);
    assert.equal(markerSnap.exists(), false);
    tx.update(survey, { tieneRespuestas: true });
    tx.set(response, {
      encuestaId: "survey-anon", privacidad: "anonima",
      respuestas: { q1: "Bien" }, creadaEn: new Date()
    });
    tx.set(marker, {
      encuestaId: "survey-anon", responseId: response.id, creadaEn: new Date()
    });
  }));
  await assertSucceeds(getDoc(marker));
  await assertFails(getDoc(doc(env.authenticatedContext("staff-primera-uid").firestore(),
    "torito_encuestas", "survey-anon", "participacion", "jugadora-primera")));
  await assertFails(setDoc(marker, {
    encuestaId: "survey-anon", responseId: "otra-respuesta", creadaEn: new Date()
  }));
  const staff = env.authenticatedContext("staff-primera-uid").firestore();
  const responses = await assertSucceeds(getDocs(collection(staff, "torito_encuestas", "survey-anon", "respuestas")));
  assert.equal(responses.size, 1);
  await assertFails(updateDoc(doc(staff, "torito_encuestas", "survey-anon"), {
    titulo: "No se puede editar después de responder", _syncRevision: 2
  }));
  await env.withSecurityRulesDisabled(async context => {
    const stored = await getDoc(doc(context.firestore(), "torito_encuestas", "survey-anon", "respuestas", response.id));
    assert.equal(stored.data().jugadoraId, undefined);
    assert.equal(stored.data().jugadoraNombre, undefined);
  });
});

test("una respuesta identificada debe corresponder al ID de jugadora autenticado", async () => {
  const player = env.authenticatedContext("player-uid").firestore();
  const survey = doc(player, "torito_encuestas", "survey-identified");
  const marker = doc(player, "torito_encuestas", "survey-identified", "participacion", "jugadora-primera");
  const response = doc(collection(player, "torito_encuestas", "survey-identified", "respuestas"));
  await assertSucceeds(runTransaction(player, async tx => {
    const surveySnap = await tx.get(survey);
    const markerSnap = await tx.get(marker);
    assert.equal(surveySnap.exists(), true);
    assert.equal(markerSnap.exists(), false);
    tx.update(survey, { tieneRespuestas: true });
    tx.set(response, {
      encuestaId: "survey-identified", privacidad: "identificada",
      respuestas: { q1: "Bien" }, jugadoraId: "jugadora-primera",
      jugadoraNombre: "Jugadora Primera", creadaEn: new Date()
    });
    tx.set(marker, {
      encuestaId: "survey-identified", responseId: response.id, creadaEn: new Date()
    });
  }));
  await assertFails(getDoc(doc(player, "torito_encuestas", "survey-identified", "respuestas", response.id)));
});

test("el cuerpo técnico gestiona encuestas solo dentro de sus categorías", async () => {
  const coach = env.authenticatedContext("staff-primera-uid").firestore();
  await assertSucceeds(setDoc(doc(coach, "torito_encuestas", "survey-new-primera"), {
    titulo: "Nueva encuesta Primera", categoria: "Primera", destinatarios: ["jugadora-primera"],
    modoDestinatarios: "manual", fechaAsistencia: "", privacidad: "identificada",
    preguntas: [{ id: "q1", texto: "Pregunta válida", tipo: "texto", obligatoria: true, opciones: [] }],
    estado: "publicada", creadaPor: "staff", creadaEn: new Date(), actualizadoEn: new Date(),
    tieneRespuestas: false, _syncRevision: 1, version: 1
  }));
  const ownSurveys = await assertSucceeds(getDocs(query(
    collection(coach, "torito_encuestas"), where("categoria", "==", "Primera")
  )));
  assert.ok(ownSurveys.size >= 1);
  await assertFails(getDocs(query(
    collection(coach, "torito_encuestas"), where("categoria", "==", "Sub 14")
  )));
  await assertFails(setDoc(doc(coach, "torito_encuestas", "survey-new-sub14"), {
    titulo: "Encuesta ajena", categoria: "Sub 14", destinatarios: ["jugadora-sub14"],
    modoDestinatarios: "manual", fechaAsistencia: "", privacidad: "anonima",
    preguntas: [{ id: "q1", texto: "Pregunta válida", tipo: "texto", obligatoria: true, opciones: [] }],
    estado: "publicada", creadaPor: "staff", creadaEn: new Date(), actualizadoEn: new Date(),
    tieneRespuestas: false, _syncRevision: 1, version: 1
  }));
  const coordinator = env.authenticatedContext("liana-uid").firestore();
  await assertSucceeds(getDoc(doc(coordinator, "torito_encuestas", "survey-anon")));
  await assertFails(getDoc(doc(coordinator, "torito_encuestas", "survey-sub14")));
  const coordinatorList = await assertSucceeds(getDocs(query(
    collection(coordinator, "torito_encuestas"), where("categoria", "==", "Primera")
  )));
  assert.ok(coordinatorList.size >= 1);
  await assertFails(getDocs(query(
    collection(coordinator, "torito_encuestas"), where("categoria", "==", "Sub 14")
  )));
});


test("admin, coordinadora y cuerpo técnico pueden crear sesiones grupales con subdocumentos en una transacción", async () => {
  async function crear(uid, categoria, jugadoraId, sessionId) {
    const db = env.authenticatedContext(uid).firestore();
    const parent = doc(db, "torito_tiempos_live", sessionId);
    const child = doc(db, "torito_tiempos_live", sessionId, "jugadoras", jugadoraId);
    await assertSucceeds(runTransaction(db, async tx => {
      const parentSnap = await tx.get(parent);
      const childSnap = await tx.get(child);
      assert.equal(parentSnap.exists(), false);
      assert.equal(childSnap.exists(), false);
      tx.set(parent, {
        sessionId, categoria, estado: "running", modo: "grupal", modoVista: "en_vivo",
        bloqueActual: 1, totalBloques: 2, distanciaMetros: 100, metrosPorPasada: 100,
        areaFuncional: "VELOCIDAD", descansoSegundos: 60, seriesTotal: 2,
        inicioSesion: "2027-01-02T12:00:00.000Z", actualizadoEn: "2027-01-02T12:00:00.000Z",
        version: 2, _syncRevision: 1
      });
      tx.set(child, {
        sessionId, jugadoraId, nombre: "Jugadora de prueba", posicion: "",
        categoria, estado: "running", estadoIndividual: "running",
        bloqueActual: 1, serieActual: 0, totalBloques: 2, totalSeries: 2,
        bloques: [], series: [], tiemposPorBloque: [], elapsedMs: 0,
        blockStartedAt: null, startedAt: null, finishedAt: null, restUntil: null,
        bloqueFinalizado: false, gpsRelativo: [], areaFuncional: "VELOCIDAD",
        metrosPorPasada: 100, inicioSesion: "2027-01-02T12:00:00.000Z",
        actualizadoEn: "2027-01-02T12:00:00.000Z", _syncRevision: 1
      });
    }));
  }
  await crear("admin-uid", "Sub 14", "jugadora-sub14", "grp-admin-1");
  await crear("liana-uid", "Primera", "jugadora-primera", "grp-coord-1");
  await crear("staff-sub14-uid", "Sub 14", "jugadora-sub14", "grp-coach-1");
  const coordinator = env.authenticatedContext("liana-uid").firestore();
  await assertFails(getDoc(doc(coordinator, "torito_tiempos_live", "grp-admin-1")));
  const coach = env.authenticatedContext("staff-sub14-uid").firestore();
  await assertFails(getDoc(doc(coach, "torito_tiempos_live", "grp-coord-1")));
});


test("las encuestas anónimas rechazan identidad en la respuesta", async () => {
  const player = env.authenticatedContext("player-uid").firestore();
  const survey = doc(player, "torito_encuestas", "survey-anon-identity");
  const marker = doc(player, "torito_encuestas", "survey-anon-identity", "participacion", "jugadora-primera");
  const response = doc(collection(player, "torito_encuestas", "survey-anon-identity", "respuestas"));
  await assertFails(runTransaction(player, async tx => {
    const surveySnap = await tx.get(survey);
    const markerSnap = await tx.get(marker);
    assert.equal(surveySnap.exists(), true);
    assert.equal(markerSnap.exists(), false);
    tx.update(survey, { tieneRespuestas: true });
    tx.set(response, {
      encuestaId: "survey-anon-identity", privacidad: "anonima",
      respuestas: { q1: "Respuesta" }, jugadoraId: "jugadora-primera",
      jugadoraNombre: "Jugadora Primera", creadaEn: new Date()
    });
    tx.set(marker, {
      encuestaId: "survey-anon-identity", responseId: response.id, creadaEn: new Date()
    });
  }));
});
