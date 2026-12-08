/* AGUIRRE · AUTENTICACIÓN CENTRALIZADA CON FIREBASE
   Las cuentas se administran en Firebase Authentication.
   El perfil se valida en Firestore: usuarios/{uid}.
   Este módulo usa exclusivamente el proyecto Firebase de AGUIRRE.
*/
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore, initializeFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "CONFIGURAR_API_KEY_AGUIRRE",
  authDomain: "CONFIGURAR_AUTH_DOMAIN_AGUIRRE",
  projectId: "coronel-aguirre-pendiente",
  storageBucket: "CONFIGURAR_STORAGE_BUCKET_AGUIRRE",
  messagingSenderId: "CONFIGURAR_SENDER_ID_AGUIRRE",
  appId: "CONFIGURAR_APP_ID_AGUIRRE",
  measurementId: "CONFIGURAR_MEASUREMENT_ID_AGUIRRE"
};

// Usar SIEMPRE la instancia nombrada de AGUIRRE. No reutilizar otra app
// solo porque casualmente tenga el mismo projectId.
export const app = getApps().find(item => item.name === "coronel-aguirre-auth") || initializeApp(firebaseConfig, "coronel-aguirre-auth");
if (app.options?.projectId !== "coronel-aguirre-pendiente") {
  throw new Error("Configuración Firebase incorrecta: AGUIRRE debe conectarse exclusivamente al proyecto coronel-aguirre-pendiente.");
}
export const auth = getAuth(app);
// AGUIRRE: long polling mejora la conexión en navegadores/redes donde WebChannel
// queda bloqueado y Firestore informa falsamente que el cliente está offline.
let firestore;
try {
  firestore = initializeFirestore(app, { experimentalForceLongPolling: true }, "default");
} catch (error) {
  // Si otra página ya inicializó Firestore en esta misma app, reutilizamos esa instancia.
  firestore = getFirestore(app, "default");
}
export const db = firestore;

export function normalizarUsuarioAGUIRRE(usuario) {
  return String(usuario || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
}

export function correoTecnicoAGUIRRE(usuario) {
  const limpio = normalizarUsuarioAGUIRRE(usuario);
  if (!limpio) throw new Error("Ingresá un nombre de usuario válido.");

  // Alias diferenciados para las dos cuentas cuyo nombre visible es Kevin.
  // Los correos se escriben completos porque el dominio indicado en Firebase
  // Authentication para estas cuentas no lleva el guion de "coronel-aguirre".
  const correosEspeciales = {};

  return correosEspeciales[limpio] || (limpio + "@coronel-aguirre-pendiente.firebaseapp.com");
}

export async function obtenerPerfilAGUIRRE(user) {
  if (!user) return null;
  const snapshot = await getDoc(doc(db, "usuarios", user.uid));
  if (!snapshot.exists()) return null;
  const perfil = snapshot.data();
  if (perfil?.activo !== true) return null;

  // Firestore utiliza exclusivamente el campo "categorias".
  const categorias = Array.isArray(perfil.categorias)
    ? perfil.categorias
    : (perfil.categoria ? [perfil.categoria] : []);

  return { ...perfil, categorias };
}

async function diagnosticarFirestoreRESTAGUIRRE(user) {
  try {
    const token = await user.getIdToken();
    const endpoint = "https://firestore.googleapis.com/v1/projects/coronel-aguirre-pendiente/databases/(default)/documents/usuarios/" + encodeURIComponent(user.uid);
    const respuesta = await fetch(endpoint, {
      method: "GET",
      headers: { Authorization: "Bearer " + token },
      cache: "no-store"
    });
    const cuerpo = await respuesta.text();
    return "Prueba REST Firestore: HTTP " + respuesta.status + " " + respuesta.statusText +
      (cuerpo ? " · " + cuerpo.slice(0, 450) : "");
  } catch (error) {
    return "Prueba REST Firestore: también falla la conexión del navegador (" +
      String(error?.message || error) + "). navigator.onLine=" + String(navigator.onLine);
  }
}

export async function iniciarSesionAGUIRRE(usuario, contrasena) {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch (error) {
    console.warn("AGUIRRE: no se pudo fijar la persistencia local; se usará la persistencia disponible de Firebase.", error);
  }
  const credencial = await signInWithEmailAndPassword(auth, correoTecnicoAGUIRRE(usuario), contrasena);
  let perfil;
  try {
    perfil = await obtenerPerfilAGUIRRE(credencial.user);
  } catch (error) {
    console.error("AGUIRRE: error real al consultar usuarios/{uid} en Firestore:", error);
    const pruebaREST = await diagnosticarFirestoreRESTAGUIRRE(credencial.user);
    console.error("AGUIRRE: diagnóstico alternativo de Firestore:", pruebaREST);
    await signOut(auth);
    const codigo = error?.code ? String(error.code) : "sin-codigo";
    const detalle = error?.message ? String(error.message) : "Sin detalle adicional.";
    const diagnostico = new Error("La cuenta inició sesión, pero falló la lectura del perfil. SDK: " + codigo + " · " + detalle + " · " + pruebaREST);
    diagnostico.code = codigo;
    throw diagnostico;
  }
  if (!perfil) {
    await signOut(auth);
    limpiarSesionAGUIRRE();
    throw new Error("La cuenta todavía no tiene un perfil activo en AGUIRRE. Contactá al administrador del club.");
  }
  guardarPerfilLocalAGUIRRE(perfil, usuario);
  return { user: credencial.user, perfil };
}

export function guardarPerfilLocalAGUIRRE(perfil, usuarioAlternativo = "") {
  const categorias = Array.isArray(perfil?.categorias)
    ? perfil.categorias
    : (perfil?.categoria ? [perfil.categoria] : []);
  const rol = String(perfil?.rol || perfil?.tipo || "").trim().toLowerCase();
  const usuario = String((rol === "jugadora" ? (perfil?.jugadora || perfil?.nombre) : perfil?.usuario) || usuarioAlternativo || perfil?.nombre || "").trim();
  try {
    localStorage.setItem("usuarioAGUIRRE", usuario);
    localStorage.setItem("nombreAGUIRRE", String(perfil?.nombre || usuario).trim());
    localStorage.setItem("rolAGUIRRE", String(perfil?.rol || perfil?.tipo || "").trim().toLowerCase());
    localStorage.setItem("categoriasAGUIRRE", JSON.stringify(categorias));
    localStorage.setItem("jugadoraAGUIRRE", String(perfil?.jugadora || ""));
    localStorage.setItem("puedeEditarAGUIRRE", String(perfil?.puedeEditar === true));
    localStorage.setItem("puedeEliminarAGUIRRE", String(perfil?.puedeEliminar === true));
    localStorage.setItem("puedeGestionarUsuariosAGUIRRE", String(perfil?.puedeGestionarUsuarios === true));
    if (Array.isArray(perfil?.paginasPermitidas)) localStorage.setItem("paginasPermitidasAGUIRRE", JSON.stringify(perfil.paginasPermitidas));
    else localStorage.removeItem("paginasPermitidasAGUIRRE");
  } catch (error) {
    console.warn("AGUIRRE: no se pudo guardar el perfil de compatibilidad.", error);
  }
}

export function limpiarSesionAGUIRRE() {
  try {
    ["usuarioAGUIRRE","nombreAGUIRRE","rolAGUIRRE","categoriasAGUIRRE","jugadoraAGUIRRE","puedeEditarAGUIRRE","puedeEliminarAGUIRRE","puedeGestionarUsuariosAGUIRRE","paginasPermitidasAGUIRRE"].forEach(key => localStorage.removeItem(key));
  } catch (_) {}
}

export function observarSesionAGUIRRE(callback) {
  // onAuthStateChanged espera la restauración inicial de persistencia antes
  // de emitir el primer usuario. No bloqueamos la página con authStateReady,
  // que en algunos navegadores puede quedar pendiente indefinidamente.
  return onAuthStateChanged(auth, callback);
}

export async function cerrarSesionAGUIRRE() {
  await signOut(auth);
  limpiarSesionAGUIRRE();
}
