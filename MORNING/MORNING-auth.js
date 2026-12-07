/* BANCO · AUTENTICACIÓN CENTRALIZADA CON FIREBASE
   Las cuentas se administran en Firebase Authentication.
   El perfil se valida en Firestore: usuarios/{uid}.
   Este módulo usa exclusivamente el proyecto Firebase de BANCO.
*/
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore, initializeFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "PENDIENTE_CONFIGURAR_API_KEY",
  authDomain: "morning-pendiente-firebase.firebaseapp.com",
  projectId: "morning-pendiente-firebase",
  storageBucket: "morning-pendiente-firebase.firebasestorage.app",
  messagingSenderId: "PENDIENTE_CONFIGURAR_SENDER_ID",
  appId: "PENDIENTE_CONFIGURAR_APP_ID",
  measurementId: "PENDIENTE_CONFIGURAR_MEASUREMENT_ID"
};

// Usar SIEMPRE la instancia nombrada de BANCO. No reutilizar otra app
// solo porque casualmente tenga el mismo projectId.
export const app = getApps().find(item => item.name === "banco-auth") || initializeApp(firebaseConfig, "banco-auth");
if (app.options?.projectId !== "morning-pendiente-firebase") {
  throw new Error("Configuración Firebase incorrecta: BANCO debe conectarse exclusivamente al proyecto morning-pendiente-firebase.");
}
export const auth = getAuth(app);
// BANCO: long polling mejora la conexión en navegadores/redes donde WebChannel
// queda bloqueado y Firestore informa falsamente que el cliente está offline.
let firestore;
try {
  firestore = initializeFirestore(app, { experimentalForceLongPolling: true }, "default");
} catch (error) {
  // Si otra página ya inicializó Firestore en esta misma app, reutilizamos esa instancia.
  firestore = getFirestore(app, "default");
}
export const db = firestore;

export function normalizarUsuarioBANCO(usuario) {
  return String(usuario || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
}

export function correoTecnicoBANCO(usuario) {
  const limpio = normalizarUsuarioBANCO(usuario);
  if (!limpio) throw new Error("Ingresá un nombre de usuario válido.");

  // Alias diferenciados para las dos cuentas cuyo nombre visible es Kevin.
  // Los correos se escriben completos porque el dominio indicado en Firebase
  // Authentication para estas cuentas no lleva el guion de "banco".
  const correosEspeciales = {
    "kevin": "kevin@morning-pendiente-firebase.firebaseapp.com",
    "kevin_": "kevin_@morning-pendiente-firebase.firebaseapp.com"
  };

  return correosEspeciales[limpio] || (limpio + "@morning-pendiente-firebase.firebaseapp.com");
}

export async function obtenerPerfilBANCO(user) {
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

async function diagnosticarFirestoreRESTBANCO(user) {
  try {
    const token = await user.getIdToken();
    const endpoint = "https://firestore.googleapis.com/v1/projects/morning-pendiente-firebase/databases/(default)/documents/usuarios/" + encodeURIComponent(user.uid);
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

export async function iniciarSesionBANCO(usuario, contrasena) {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch (error) {
    console.warn("BANCO: no se pudo fijar la persistencia local; se usará la persistencia disponible de Firebase.", error);
  }
  const credencial = await signInWithEmailAndPassword(auth, correoTecnicoBANCO(usuario), contrasena);
  let perfil;
  try {
    perfil = await obtenerPerfilBANCO(credencial.user);
  } catch (error) {
    console.error("BANCO: error real al consultar usuarios/{uid} en Firestore:", error);
    const pruebaREST = await diagnosticarFirestoreRESTBANCO(credencial.user);
    console.error("BANCO: diagnóstico alternativo de Firestore:", pruebaREST);
    await signOut(auth);
    const codigo = error?.code ? String(error.code) : "sin-codigo";
    const detalle = error?.message ? String(error.message) : "Sin detalle adicional.";
    const diagnostico = new Error("La cuenta inició sesión, pero falló la lectura del perfil. SDK: " + codigo + " · " + detalle + " · " + pruebaREST);
    diagnostico.code = codigo;
    throw diagnostico;
  }
  if (!perfil) {
    await signOut(auth);
    limpiarSesionBANCO();
    throw new Error("La cuenta todavía no tiene un perfil activo en BANCO. Contactá al administrador del club.");
  }
  guardarPerfilLocalBANCO(perfil, usuario);
  return { user: credencial.user, perfil };
}

export function guardarPerfilLocalBANCO(perfil, usuarioAlternativo = "") {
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
    console.warn("BANCO: no se pudo guardar el perfil de compatibilidad.", error);
  }
}

export function limpiarSesionBANCO() {
  try {
    ["usuarioBANCO","nombreBANCO","rolBANCO","categoriasBANCO","jugadoraBANCO","puedeEditarBANCO","puedeEliminarBANCO","puedeGestionarUsuariosBANCO","paginasPermitidasBANCO"].forEach(key => localStorage.removeItem(key));
  } catch (_) {}
}

export function observarSesionBANCO(callback) {
  // onAuthStateChanged espera la restauración inicial de persistencia antes
  // de emitir el primer usuario. No bloqueamos la página con authStateReady,
  // que en algunos navegadores puede quedar pendiente indefinidamente.
  return onAuthStateChanged(auth, callback);
}

export async function cerrarSesionBANCO() {
  await signOut(auth);
  limpiarSesionBANCO();
}


// Alias público esperado por la pantalla de acceso de MORNING.
export { iniciarSesionBANCO as iniciarSesionMORNING };
