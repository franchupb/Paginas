/* AZUL · AUTENTICACIÓN CENTRALIZADA CON FIREBASE
   Las cuentas se administran en Firebase Authentication.
   El perfil se valida en Firestore: usuarios/{uid}.
   Este módulo usa exclusivamente el proyecto Firebase de AZUL.
*/
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore, initializeFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyD8aFJ5ZjorL_1b3pASI6gZe75pfAyfRLk",
  authDomain: "estrella-4c51a.firebaseapp.com",
  projectId: "estrella-4c51a",
  storageBucket: "estrella-4c51a.firebasestorage.app",
  messagingSenderId: "310030454804",
  appId: "1:310030454804:web:7fda3e136143889cf3d701",
  measurementId: "G-CSK2ZXHJV9"
};

// Usar SIEMPRE la instancia nombrada de AZUL. No reutilizar otra app
// solo porque casualmente tenga el mismo projectId.
export const app = getApps().find(item => item.name === "azul-auth") || initializeApp(firebaseConfig, "azul-auth");
if (app.options?.projectId !== "estrella-4c51a") {
  throw new Error("Configuración Firebase incorrecta: AZUL debe conectarse exclusivamente al proyecto estrella-4c51a.");
}
export const auth = getAuth(app);
// AZUL: long polling mejora la conexión en navegadores/redes donde WebChannel
// queda bloqueado y Firestore informa falsamente que el cliente está offline.
let firestore;
try {
  firestore = initializeFirestore(app, { experimentalForceLongPolling: true }, "default");
} catch (error) {
  // Si otra página ya inicializó Firestore en esta misma app, reutilizamos esa instancia.
  firestore = getFirestore(app, "default");
}
export const db = firestore;

export function normalizarUsuarioAZUL(usuario) {
  return String(usuario || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
}

export function correoTecnicoAZUL(usuario) {
  const limpio = normalizarUsuarioAZUL(usuario);
  if (!limpio) throw new Error("Ingresá un nombre de usuario válido.");

  // Alias diferenciados para las dos cuentas cuyo nombre visible es Kevin.
  // Los correos se escriben completos porque el dominio indicado en Firebase
  // Authentication para estas cuentas no lleva el guion de "azul".
  const correosEspeciales = {
    "kevin": "kevin@azul-f2155.firebaseapp.com",
    "kevin_": "kevin_@azul-f2155.firebaseapp.com"
  };

  return correosEspeciales[limpio] || (limpio + "@azul-e0.firebaseapp.com");
}

function convertirValorFirestoreAZUL(valor) {
  if (!valor || typeof valor !== "object") return null;
  if (Object.prototype.hasOwnProperty.call(valor, "stringValue")) return valor.stringValue;
  if (Object.prototype.hasOwnProperty.call(valor, "booleanValue")) return valor.booleanValue;
  if (Object.prototype.hasOwnProperty.call(valor, "integerValue")) return Number(valor.integerValue);
  if (Object.prototype.hasOwnProperty.call(valor, "doubleValue")) return Number(valor.doubleValue);
  if (Object.prototype.hasOwnProperty.call(valor, "timestampValue")) return valor.timestampValue;
  if (Object.prototype.hasOwnProperty.call(valor, "nullValue")) return null;
  if (Object.prototype.hasOwnProperty.call(valor, "arrayValue")) return (valor.arrayValue.values || []).map(convertirValorFirestoreAZUL);
  if (Object.prototype.hasOwnProperty.call(valor, "mapValue")) return convertirCamposFirestoreAZUL(valor.mapValue.fields || {});
  return null;
}

function convertirCamposFirestoreAZUL(campos) {
  const salida = {};
  Object.entries(campos || {}).forEach(([clave, valor]) => { salida[clave] = convertirValorFirestoreAZUL(valor); });
  return salida;
}

async function obtenerPerfilRESTAZUL(user) {
  const token = await user.getIdToken();
  const endpoint = "https://firestore.googleapis.com/v1/projects/estrella-4c51a/databases/(default)/documents/usuarios/" + encodeURIComponent(user.uid);
  const respuesta = await fetch(endpoint, {
    method: "GET",
    headers: { Authorization: "Bearer " + token },
    cache: "no-store"
  });
  if (respuesta.status === 404) return null;
  if (!respuesta.ok) {
    const detalle = await respuesta.text();
    throw new Error("Firestore REST HTTP " + respuesta.status + ": " + detalle.slice(0, 350));
  }
  const documento = await respuesta.json();
  return convertirCamposFirestoreAZUL(documento.fields || {});
}

export async function obtenerPerfilAZUL(user) {
  if (!user) return null;
  let perfil;
  try {
    const snapshot = await getDoc(doc(db, "usuarios", user.uid));
    if (!snapshot.exists()) return null;
    perfil = snapshot.data();
  } catch (errorSDK) {
    console.warn("AZUL: el SDK de Firestore no respondió; se intenta lectura REST autenticada.", errorSDK);
    perfil = await obtenerPerfilRESTAZUL(user);
  }
  if (!perfil || perfil.activo !== true) return null;
  const categorias = Array.isArray(perfil.categorias)
    ? perfil.categorias
    : (perfil.categoria ? [perfil.categoria] : []);
  return { ...perfil, categorias };
}
async function diagnosticarFirestoreRESTAZUL(user) {
  try {
    const token = await user.getIdToken();
    const endpoint = "https://firestore.googleapis.com/v1/projects/estrella-4c51a/databases/(default)/documents/usuarios/" + encodeURIComponent(user.uid);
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

export async function iniciarSesionAZUL(usuario, contrasena) {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch (error) {
    console.warn("AZUL: no se pudo fijar la persistencia local; se usará la persistencia disponible de Firebase.", error);
  }
  const credencial = await signInWithEmailAndPassword(auth, correoTecnicoAZUL(usuario), contrasena);
  let perfil;
  try {
    perfil = await obtenerPerfilAZUL(credencial.user);
  } catch (error) {
    console.error("AZUL: error real al consultar usuarios/{uid} en Firestore:", error);
    const pruebaREST = await diagnosticarFirestoreRESTAZUL(credencial.user);
    console.error("AZUL: diagnóstico alternativo de Firestore:", pruebaREST);
    await signOut(auth);
    const codigo = error?.code ? String(error.code) : "sin-codigo";
    const detalle = error?.message ? String(error.message) : "Sin detalle adicional.";
    const diagnostico = new Error("La cuenta inició sesión, pero falló la lectura del perfil. SDK: " + codigo + " · " + detalle + " · " + pruebaREST);
    diagnostico.code = codigo;
    throw diagnostico;
  }
  if (!perfil) {
    await signOut(auth);
    limpiarSesionAZUL();
    throw new Error("La cuenta todavía no tiene un perfil activo en AZUL. Contactá al administrador del club.");
  }
  guardarPerfilLocalAZUL(perfil, usuario);
  return { user: credencial.user, perfil };
}

export function guardarPerfilLocalAZUL(perfil, usuarioAlternativo = "") {
  const categorias = Array.isArray(perfil?.categorias)
    ? perfil.categorias
    : (perfil?.categoria ? [perfil.categoria] : []);
  const rol = String(perfil?.rol || perfil?.tipo || "").trim().toLowerCase();
  const usuario = String((rol === "jugadora" ? (perfil?.jugadora || perfil?.nombre) : perfil?.usuario) || usuarioAlternativo || perfil?.nombre || "").trim();
  try {
    localStorage.setItem("usuarioAZUL", usuario);
    localStorage.setItem("nombreAZUL", String(perfil?.nombre || usuario).trim());
    localStorage.setItem("rolAZUL", String(perfil?.rol || perfil?.tipo || "").trim().toLowerCase());
    localStorage.setItem("categoriasAZUL", JSON.stringify(categorias));
    localStorage.setItem("jugadoraAZUL", String(perfil?.jugadora || ""));
    localStorage.setItem("puedeEditarAZUL", String(perfil?.puedeEditar === true));
    localStorage.setItem("puedeEliminarAZUL", String(perfil?.puedeEliminar === true));
    localStorage.setItem("puedeGestionarUsuariosAZUL", String(perfil?.puedeGestionarUsuarios === true));
    if (Array.isArray(perfil?.paginasPermitidas)) localStorage.setItem("paginasPermitidasAZUL", JSON.stringify(perfil.paginasPermitidas));
    else localStorage.removeItem("paginasPermitidasAZUL");
  } catch (error) {
    console.warn("AZUL: no se pudo guardar el perfil de compatibilidad.", error);
  }
}

export function limpiarSesionAZUL() {
  try {
    ["usuarioAZUL","nombreAZUL","rolAZUL","categoriasAZUL","jugadoraAZUL","puedeEditarAZUL","puedeEliminarAZUL","puedeGestionarUsuariosAZUL","paginasPermitidasAZUL"].forEach(key => localStorage.removeItem(key));
  } catch (_) {}
}

export function observarSesionAZUL(callback) {
  // onAuthStateChanged espera la restauración inicial de persistencia antes
  // de emitir el primer usuario. No bloqueamos la página con authStateReady,
  // que en algunos navegadores puede quedar pendiente indefinidamente.
  return onAuthStateChanged(auth, callback);
}

export async function cerrarSesionAZUL() {
  await signOut(auth);
  limpiarSesionAZUL();
}
