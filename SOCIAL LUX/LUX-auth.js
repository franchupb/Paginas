/* LUX · AUTENTICACIÓN CENTRALIZADA CON FIREBASE
   Las cuentas se administran en Firebase Authentication.
   El perfil se valida en Firestore: usuarios/{uid}.
   Este módulo usa exclusivamente el proyecto Firebase de LUX.
*/
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore, initializeFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "CONFIGURAR_API_KEY_LUX",
  authDomain: "CONFIGURAR_AUTH_DOMAIN_LUX",
  projectId: "social-lux-pendiente",
  storageBucket: "CONFIGURAR_STORAGE_BUCKET_LUX",
  messagingSenderId: "CONFIGURAR_SENDER_ID_LUX",
  appId: "CONFIGURAR_APP_ID_LUX",
  measurementId: "CONFIGURAR_MEASUREMENT_ID_LUX"
};

// Usar SIEMPRE la instancia nombrada de LUX. No reutilizar otra app
// solo porque casualmente tenga el mismo projectId.
export const app = getApps().find(item => item.name === "social-lux-auth") || initializeApp(firebaseConfig, "social-lux-auth");
if (app.options?.projectId !== "social-lux-pendiente") {
  throw new Error("Configuración Firebase incorrecta: LUX debe conectarse exclusivamente al proyecto social-lux-pendiente.");
}
export const auth = getAuth(app);
// LUX: long polling mejora la conexión en navegadores/redes donde WebChannel
// queda bloqueado y Firestore informa falsamente que el cliente está offline.
let firestore;
try {
  firestore = initializeFirestore(app, { experimentalForceLongPolling: true }, "default");
} catch (error) {
  // Si otra página ya inicializó Firestore en esta misma app, reutilizamos esa instancia.
  firestore = getFirestore(app, "default");
}
export const db = firestore;

export function normalizarUsuarioLUX(usuario) {
  return String(usuario || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
}

export function correoTecnicoLUX(usuario) {
  const limpio = normalizarUsuarioLUX(usuario);
  if (!limpio) throw new Error("Ingresá un nombre de usuario válido.");

  // Alias diferenciados para las dos cuentas cuyo nombre visible es Kevin.
  // Los correos se escriben completos porque el dominio indicado en Firebase
  // Authentication para estas cuentas no lleva el guion de "social-lux".
  const correosEspeciales = {};

  return correosEspeciales[limpio] || (limpio + "@social-lux-pendiente.firebaseapp.com");
}

export async function obtenerPerfilLUX(user) {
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

async function diagnosticarFirestoreRESTLUX(user) {
  try {
    const token = await user.getIdToken();
    const endpoint = "https://firestore.googleapis.com/v1/projects/social-lux-pendiente/databases/(default)/documents/usuarios/" + encodeURIComponent(user.uid);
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

export async function iniciarSesionLUX(usuario, contrasena) {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch (error) {
    console.warn("LUX: no se pudo fijar la persistencia local; se usará la persistencia disponible de Firebase.", error);
  }
  const credencial = await signInWithEmailAndPassword(auth, correoTecnicoLUX(usuario), contrasena);
  let perfil;
  try {
    perfil = await obtenerPerfilLUX(credencial.user);
  } catch (error) {
    console.error("LUX: error real al consultar usuarios/{uid} en Firestore:", error);
    const pruebaREST = await diagnosticarFirestoreRESTLUX(credencial.user);
    console.error("LUX: diagnóstico alternativo de Firestore:", pruebaREST);
    await signOut(auth);
    const codigo = error?.code ? String(error.code) : "sin-codigo";
    const detalle = error?.message ? String(error.message) : "Sin detalle adicional.";
    const diagnostico = new Error("La cuenta inició sesión, pero falló la lectura del perfil. SDK: " + codigo + " · " + detalle + " · " + pruebaREST);
    diagnostico.code = codigo;
    throw diagnostico;
  }
  if (!perfil) {
    await signOut(auth);
    limpiarSesionLUX();
    throw new Error("La cuenta todavía no tiene un perfil activo en LUX. Contactá al administrador del club.");
  }
  guardarPerfilLocalLUX(perfil, usuario);
  return { user: credencial.user, perfil };
}

export function guardarPerfilLocalLUX(perfil, usuarioAlternativo = "") {
  const categorias = Array.isArray(perfil?.categorias)
    ? perfil.categorias
    : (perfil?.categoria ? [perfil.categoria] : []);
  const rol = String(perfil?.rol || perfil?.tipo || "").trim().toLowerCase();
  const usuario = String((rol === "jugadora" ? (perfil?.jugadora || perfil?.nombre) : perfil?.usuario) || usuarioAlternativo || perfil?.nombre || "").trim();
  try {
    localStorage.setItem("usuarioLUX", usuario);
    localStorage.setItem("nombreLUX", String(perfil?.nombre || usuario).trim());
    localStorage.setItem("rolLUX", String(perfil?.rol || perfil?.tipo || "").trim().toLowerCase());
    localStorage.setItem("categoriasLUX", JSON.stringify(categorias));
    localStorage.setItem("jugadoraLUX", String(perfil?.jugadora || ""));
    localStorage.setItem("puedeEditarLUX", String(perfil?.puedeEditar === true));
    localStorage.setItem("puedeEliminarLUX", String(perfil?.puedeEliminar === true));
    localStorage.setItem("puedeGestionarUsuariosLUX", String(perfil?.puedeGestionarUsuarios === true));
    if (Array.isArray(perfil?.paginasPermitidas)) localStorage.setItem("paginasPermitidasLUX", JSON.stringify(perfil.paginasPermitidas));
    else localStorage.removeItem("paginasPermitidasLUX");
  } catch (error) {
    console.warn("LUX: no se pudo guardar el perfil de compatibilidad.", error);
  }
}

export function limpiarSesionLUX() {
  try {
    ["usuarioLUX","nombreLUX","rolLUX","categoriasLUX","jugadoraLUX","puedeEditarLUX","puedeEliminarLUX","puedeGestionarUsuariosLUX","paginasPermitidasLUX"].forEach(key => localStorage.removeItem(key));
  } catch (_) {}
}

export function observarSesionLUX(callback) {
  // onAuthStateChanged espera la restauración inicial de persistencia antes
  // de emitir el primer usuario. No bloqueamos la página con authStateReady,
  // que en algunos navegadores puede quedar pendiente indefinidamente.
  return onAuthStateChanged(auth, callback);
}

export async function cerrarSesionLUX() {
  await signOut(auth);
  limpiarSesionLUX();
}
