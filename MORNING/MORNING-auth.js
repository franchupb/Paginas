/* MORNING · AUTENTICACIÓN CENTRALIZADA CON FIREBASE
   Las cuentas se administran en Firebase Authentication.
   El perfil se valida en Firestore: usuarios/{uid}.
   Este módulo usa exclusivamente el proyecto Firebase de MORNING.
*/
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore, initializeFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAa6VxfUQAFaCxUEh6dxGOvhUtN9gehjTA",
  authDomain: "morning-fc6c3.firebaseapp.com",
  projectId: "morning-fc6c3",
  storageBucket: "morning-fc6c3.firebasestorage.app",
  messagingSenderId: "914211231635",
  appId: "1:914211231635:web:e984080d5ba0a4e2f57a66",
  measurementId: "G-H4ZM5C4Y7J"
};

// Usar SIEMPRE la instancia nombrada de MORNING. No reutilizar otra app
// solo porque casualmente tenga el mismo projectId.
export const app = getApps().find(item => item.name === "morning-auth") || initializeApp(firebaseConfig, "morning-auth");
if (app.options?.projectId !== "morning-fc6c3") {
  throw new Error("Configuración Firebase incorrecta: MORNING debe conectarse exclusivamente al proyecto morning-fc6c3.");
}
export const auth = getAuth(app);
// MORNING: long polling mejora la conexión en navegadores/redes donde WebChannel
// queda bloqueado y Firestore informa falsamente que el cliente está offline.
let firestore;
try {
  firestore = initializeFirestore(app, { experimentalForceLongPolling: true }, "default");
} catch (error) {
  // Si otra página ya inicializó Firestore en esta misma app, reutilizamos esa instancia.
  firestore = getFirestore(app, "default");
}
export const db = firestore;

export function normalizarUsuarioMORNING(usuario) {
  return String(usuario || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
}

export function correoTecnicoMORNING(usuario) {
  const limpio = normalizarUsuarioMORNING(usuario);
  if (!limpio) throw new Error("Ingresá un nombre de usuario válido.");

  return limpio + "@morning-fc6c3.firebaseapp.com";
}

export async function obtenerPerfilMORNING(user) {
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

async function diagnosticarFirestoreRESTMORNING(user) {
  try {
    const token = await user.getIdToken();
    const endpoint = "https://firestore.googleapis.com/v1/projects/morning-fc6c3/databases/(default)/documents/usuarios/" + encodeURIComponent(user.uid);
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

export async function iniciarSesionMORNING(usuario, contrasena) {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch (error) {
    console.warn("MORNING: no se pudo fijar la persistencia local; se usará la persistencia disponible de Firebase.", error);
  }
  const credencial = await signInWithEmailAndPassword(auth, correoTecnicoMORNING(usuario), contrasena);
  let perfil;
  try {
    perfil = await obtenerPerfilMORNING(credencial.user);
  } catch (error) {
    console.error("MORNING: error real al consultar usuarios/{uid} en Firestore:", error);
    const pruebaREST = await diagnosticarFirestoreRESTMORNING(credencial.user);
    console.error("MORNING: diagnóstico alternativo de Firestore:", pruebaREST);
    await signOut(auth);
    const codigo = error?.code ? String(error.code) : "sin-codigo";
    const detalle = error?.message ? String(error.message) : "Sin detalle adicional.";
    const diagnostico = new Error("La cuenta inició sesión, pero falló la lectura del perfil. SDK: " + codigo + " · " + detalle + " · " + pruebaREST);
    diagnostico.code = codigo;
    throw diagnostico;
  }
  if (!perfil) {
    await signOut(auth);
    limpiarSesionMORNING();
    throw new Error("La cuenta todavía no tiene un perfil activo en MORNING. Contactá al administrador del club.");
  }
  guardarPerfilLocalMORNING(perfil, usuario);
  return { user: credencial.user, perfil };
}

export function guardarPerfilLocalMORNING(perfil, usuarioAlternativo = "") {
  const categorias = Array.isArray(perfil?.categorias)
    ? perfil.categorias
    : (perfil?.categoria ? [perfil.categoria] : []);
  const rol = String(perfil?.rol || perfil?.tipo || "").trim().toLowerCase();
  const usuario = String((rol === "jugadora" ? (perfil?.jugadora || perfil?.nombre) : perfil?.usuario) || usuarioAlternativo || perfil?.nombre || "").trim();
  try {
    localStorage.setItem("usuarioBANCO", usuario);
    localStorage.setItem("nombreBANCO", String(perfil?.nombre || usuario).trim());
    localStorage.setItem("rolBANCO", String(perfil?.rol || perfil?.tipo || "").trim().toLowerCase());
    localStorage.setItem("categoriasBANCO", JSON.stringify(categorias));
    localStorage.setItem("jugadoraBANCO", String(perfil?.jugadora || ""));
    localStorage.setItem("puedeEditarBANCO", String(perfil?.puedeEditar === true));
    localStorage.setItem("puedeEliminarBANCO", String(perfil?.puedeEliminar === true));
    localStorage.setItem("puedeGestionarUsuariosBANCO", String(perfil?.puedeGestionarUsuarios === true));
    if (Array.isArray(perfil?.paginasPermitidas)) localStorage.setItem("paginasPermitidasBANCO", JSON.stringify(perfil.paginasPermitidas));
    else localStorage.removeItem("paginasPermitidasBANCO");
  } catch (error) {
    console.warn("MORNING: no se pudo guardar el perfil de compatibilidad.", error);
  }
}

export function limpiarSesionMORNING() {
  try {
    ["usuarioBANCO","nombreBANCO","rolBANCO","categoriasBANCO","jugadoraBANCO","puedeEditarBANCO","puedeEliminarBANCO","puedeGestionarUsuariosBANCO","paginasPermitidasBANCO"].forEach(key => localStorage.removeItem(key));
  } catch (_) {}
}

export function observarSesionMORNING(callback) {
  // onAuthStateChanged espera la restauración inicial de persistencia antes
  // de emitir el primer usuario. No bloqueamos la página con authStateReady,
  // que en algunos navegadores puede quedar pendiente indefinidamente.
  return onAuthStateChanged(auth, callback);
}

export async function cerrarSesionMORNING() {
  await signOut(auth);
  limpiarSesionMORNING();
}


// Compatibilidad con el controlador de permisos existente del club.
export {
  normalizarUsuarioMORNING as normalizarUsuarioBANCO,
  correoTecnicoMORNING as correoTecnicoBANCO,
  obtenerPerfilMORNING as obtenerPerfilBANCO,
  iniciarSesionMORNING as iniciarSesionBANCO,
  guardarPerfilLocalMORNING as guardarPerfilLocalBANCO,
  limpiarSesionMORNING as limpiarSesionBANCO,
  observarSesionMORNING as observarSesionBANCO,
  cerrarSesionMORNING as cerrarSesionBANCO
};
