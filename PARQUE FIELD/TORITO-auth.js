/* TORITO · AUTENTICACIÓN CENTRALIZADA CON FIREBASE
   Las cuentas se administran en Firebase Authentication.
   El perfil se valida en Firestore: usuarios/{uid}.
   Este módulo usa exclusivamente el proyecto Firebase de TORITO.
*/
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, initializeFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDq91GOSNziIwGhrzcz6tZ4urSzPRV8ENE",
  authDomain: "parque-field.firebaseapp.com",
  projectId: "parque-field",
  storageBucket: "parque-field.firebasestorage.app",
  messagingSenderId: "316109151813",
  appId: "1:316109151813:web:18843d34765f559e6bcd2c",
  measurementId: "G-CW7PV1HK3C"
};

const app = getApps().find(item => item.options?.projectId === firebaseConfig.projectId) || initializeApp(firebaseConfig, "torito-auth");
export const auth = getAuth(app);
if (app.options?.projectId !== "parque-field") {
  throw new Error("Configuración Firebase incorrecta: PARQUE FIELD debe conectarse exclusivamente al proyecto parque-field.");
}
export const auth = getAuth(app);
// Long polling como alternativa para redes donde WebChannel deja a Firestore
// en estado offline aunque Authentication haya iniciado sesión correctamente.
let firestore;
try {
  firestore = initializeFirestore(app, { experimentalForceLongPolling: true });
} catch (error) {
  firestore = getFirestore(app);
}
export const db = firestore;

export function normalizarUsuarioTORITO(usuario) {
  return String(usuario || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
}

export function correoTecnicoTORITO(usuario) {
  const limpio = normalizarUsuarioTORITO(usuario);
  if (!limpio) throw new Error("Ingresá un nombre de usuario válido.");
  return limpio + "@parque-field.firebaseapp.com";
}

export async function obtenerPerfilTORITO(user) {
  if (!user) return null;
  const snapshot = await getDoc(doc(db, "usuarios", user.uid));
  if (!snapshot.exists()) return null;
  const perfil = snapshot.data();
  return perfil?.activo === true ? perfil : null;
}

async function diagnosticarFirestoreRESTTORITO(user) {
  try {
    const token = await user.getIdToken();
    const endpoint = "https://firestore.googleapis.com/v1/projects/parque-field/databases/(default)/documents/usuarios/" + encodeURIComponent(user.uid);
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

export async function iniciarSesionTORITO(usuario, contrasena) {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch (error) {
    console.warn("TORITO: no se pudo fijar la persistencia local; se usará la persistencia disponible de Firebase.", error);
  }
  const credencial = await signInWithEmailAndPassword(auth, correoTecnicoTORITO(usuario), contrasena);
  let perfil;
  try {
    perfil = await obtenerPerfilTORITO(credencial.user);
  } catch (error) {
    console.error("PARQUE FIELD: error real al consultar usuarios/{uid} en Firestore:", error);
    const pruebaREST = await diagnosticarFirestoreRESTTORITO(credencial.user);
    console.error("PARQUE FIELD: diagnóstico alternativo de Firestore:", pruebaREST);
    await signOut(auth);
    const codigo = error?.code ? String(error.code) : "sin-codigo";
    const detalle = error?.message ? String(error.message) : "Sin detalle adicional.";
    const diagnostico = new Error("La cuenta inició sesión, pero falló la lectura del perfil. SDK: " + codigo + " · " + detalle + " · " + pruebaREST);
    diagnostico.code = codigo;
    throw diagnostico;
  }
  if (!perfil) {
    await signOut(auth);
    limpiarSesionTORITO();
    throw new Error("La cuenta todavía no tiene un perfil activo en TORITO. Contactá al administrador del club.");
  }
  guardarPerfilLocalTORITO(perfil, usuario);
  return { user: credencial.user, perfil };
}

export function guardarPerfilLocalTORITO(perfil, usuarioAlternativo = "") {
  const categorias = Array.isArray(perfil?.categorias)
    ? perfil.categorias
    : (perfil?.categoria ? [perfil.categoria] : []);
  const rol = String(perfil?.rol || perfil?.tipo || "").trim().toLowerCase();
  const usuario = String((rol === "jugadora" ? (perfil?.jugadora || perfil?.nombre) : perfil?.usuario) || usuarioAlternativo || perfil?.nombre || "").trim();
  try {
    localStorage.setItem("usuarioPARQUEFIELD", usuario);
    localStorage.setItem("nombrePARQUEFIELD", String(perfil?.nombre || usuario).trim());
    const rolCanonico = String(perfil?.rol || perfil?.tipo || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/[\s.-]+/g, "_");
    localStorage.setItem("rolPARQUEFIELD", rolCanonico);
    localStorage.setItem("categoriasPARQUEFIELD", JSON.stringify(categorias));
    localStorage.setItem("jugadoraPARQUEFIELD", String(perfil?.jugadora || ""));
    localStorage.setItem("puedeEditarPARQUEFIELD", String(perfil?.puedeEditar === true));
    localStorage.setItem("puedeEliminarPARQUEFIELD", String(perfil?.puedeEliminar === true));
    localStorage.setItem("puedeGestionarUsuariosPARQUEFIELD", String(perfil?.puedeGestionarUsuarios === true));
    if (Array.isArray(perfil?.paginasPermitidas)) localStorage.setItem("paginasPermitidasPARQUEFIELD", JSON.stringify(perfil.paginasPermitidas));
    else localStorage.removeItem("paginasPermitidasPARQUEFIELD");
  } catch (error) {
    console.warn("TORITO: no se pudo guardar el perfil de compatibilidad.", error);
  }
}

export function limpiarSesionTORITO() {
  try {
    ["usuarioPARQUEFIELD","nombrePARQUEFIELD","rolPARQUEFIELD","categoriasPARQUEFIELD","jugadoraPARQUEFIELD","puedeEditarPARQUEFIELD","puedeEliminarPARQUEFIELD","puedeGestionarUsuariosPARQUEFIELD","paginasPermitidasPARQUEFIELD","usuarioTORITO","nombreTORITO","rolTORITO","categoriasTORITO","jugadoraTORITO","puedeEditarTORITO","puedeEliminarTORITO","puedeGestionarUsuariosTORITO","paginasPermitidasTORITO"].forEach(key => localStorage.removeItem(key));
  } catch (_) {}
}

export async function observarSesionTORITO(callback) {
  if (typeof auth.authStateReady === "function") await auth.authStateReady();
  return onAuthStateChanged(auth, callback);
}

export async function cerrarSesionTORITO() {
  await signOut(auth);
  limpiarSesionTORITO();
}
