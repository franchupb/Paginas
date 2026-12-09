/* PROV · AUTENTICACIÓN CENTRALIZADA CON FIREBASE
   Las cuentas se administran en Firebase Authentication.
   El perfil se valida en Firestore: usuarios/{uid}.
   Este módulo usa exclusivamente el proyecto Firebase de PROV.
*/
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore, initializeFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBb59YE6iYYeZ783hYlsO1DZuIlXvzISEQ",
  authDomain: "provincial-9b2b6.firebaseapp.com",
  projectId: "provincial-9b2b6",
  storageBucket: "provincial-9b2b6.firebasestorage.app",
  messagingSenderId: "628356460382",
  appId: "1:628356460382:web:76f96e351cc95e1d5629cf",
  measurementId: "G-1ZV61GX44H"
};

// Usar SIEMPRE la instancia nombrada de PROV. No reutilizar otra app
// solo porque casualmente tenga el mismo projectId.
export const app = getApps().find(item => item.name === "provincial-auth") || initializeApp(firebaseConfig, "provincial-auth");
if (app.options?.projectId !== "provincial-9b2b6") {
  throw new Error("Configuración Firebase incorrecta: PROV debe conectarse exclusivamente al proyecto provincial-9b2b6.");
}
export const auth = getAuth(app);
// PROV: long polling mejora la conexión en navegadores/redes donde WebChannel
// queda bloqueado y Firestore informa falsamente que el cliente está offline.
let firestore;
try {
  firestore = initializeFirestore(app, { experimentalForceLongPolling: true }, "default");
} catch (error) {
  // Si otra página ya inicializó Firestore en esta misma app, reutilizamos esa instancia.
  firestore = getFirestore(app, "default");
}
export const db = firestore;

export function normalizarUsuarioPROV(usuario) {
  return String(usuario || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
}

export function correoTecnicoPROV(usuario) {
  const limpio = normalizarUsuarioPROV(usuario);
  if (!limpio) throw new Error("Ingresá un nombre de usuario válido.");

  // Alias diferenciados para las dos cuentas cuyo nombre visible es Kevin.
  // Los correos se escriben completos porque el dominio indicado en Firebase
  // Authentication para estas cuentas no lleva el guion de "provincial".
  const correosEspeciales = {};

  return correosEspeciales[limpio] || (limpio + "@provincial-9b2b6.firebaseapp.com");
}

function convertirValorFirestorePROV(valor) {
  if (!valor || typeof valor !== "object") return null;
  if (Object.prototype.hasOwnProperty.call(valor, "stringValue")) return valor.stringValue;
  if (Object.prototype.hasOwnProperty.call(valor, "booleanValue")) return valor.booleanValue;
  if (Object.prototype.hasOwnProperty.call(valor, "integerValue")) return Number(valor.integerValue);
  if (Object.prototype.hasOwnProperty.call(valor, "doubleValue")) return Number(valor.doubleValue);
  if (Object.prototype.hasOwnProperty.call(valor, "timestampValue")) return valor.timestampValue;
  if (Object.prototype.hasOwnProperty.call(valor, "nullValue")) return null;
  if (Object.prototype.hasOwnProperty.call(valor, "arrayValue")) return (valor.arrayValue.values || []).map(convertirValorFirestorePROV);
  if (Object.prototype.hasOwnProperty.call(valor, "mapValue")) return convertirCamposFirestorePROV(valor.mapValue.fields || {});
  return null;
}

function convertirCamposFirestorePROV(campos) {
  const salida = {};
  Object.entries(campos || {}).forEach(([clave, valor]) => { salida[clave] = convertirValorFirestorePROV(valor); });
  return salida;
}

async function obtenerPerfilRESTPROV(user) {
  const token = await user.getIdToken();
  const endpoint = "https://firestore.googleapis.com/v1/projects/provincial-9b2b6/databases/(default)/documents/usuarios/" + encodeURIComponent(user.uid);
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
  return convertirCamposFirestorePROV(documento.fields || {});
}

export async function obtenerPerfilPROV(user) {
  if (!user) return null;
  let perfil;
  try {
    const snapshot = await getDoc(doc(db, "usuarios", user.uid));
    if (!snapshot.exists()) return null;
    perfil = snapshot.data();
  } catch (errorSDK) {
    console.warn("PROV: el SDK de Firestore no respondió; se intenta lectura REST autenticada.", errorSDK);
    perfil = await obtenerPerfilRESTPROV(user);
  }
  if (!perfil || perfil.activo !== true) return null;
  const categorias = Array.isArray(perfil.categorias)
    ? perfil.categorias
    : (perfil.categoria ? [perfil.categoria] : []);
  return { ...perfil, categorias };
}
async function diagnosticarFirestoreRESTPROV(user) {
  try {
    const token = await user.getIdToken();
    const endpoint = "https://firestore.googleapis.com/v1/projects/provincial-9b2b6/databases/(default)/documents/usuarios/" + encodeURIComponent(user.uid);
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

export async function iniciarSesionPROV(usuario, contrasena) {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch (error) {
    console.warn("PROV: no se pudo fijar la persistencia local; se usará la persistencia disponible de Firebase.", error);
  }
  const credencial = await signInWithEmailAndPassword(auth, correoTecnicoPROV(usuario), contrasena);
  let perfil;
  try {
    perfil = await obtenerPerfilPROV(credencial.user);
  } catch (error) {
    console.error("PROV: error real al consultar usuarios/{uid} en Firestore:", error);
    const pruebaREST = await diagnosticarFirestoreRESTPROV(credencial.user);
    console.error("PROV: diagnóstico alternativo de Firestore:", pruebaREST);
    await signOut(auth);
    const codigo = error?.code ? String(error.code) : "sin-codigo";
    const detalle = error?.message ? String(error.message) : "Sin detalle adicional.";
    const diagnostico = new Error("La cuenta inició sesión, pero falló la lectura del perfil. SDK: " + codigo + " · " + detalle + " · " + pruebaREST);
    diagnostico.code = codigo;
    throw diagnostico;
  }
  if (!perfil) {
    await signOut(auth);
    limpiarSesionPROV();
    throw new Error("La cuenta todavía no tiene un perfil activo en PROV. Contactá al administrador del club.");
  }
  guardarPerfilLocalPROV(perfil, usuario);
  return { user: credencial.user, perfil };
}

export function guardarPerfilLocalPROV(perfil, usuarioAlternativo = "") {
  const categorias = Array.isArray(perfil?.categorias)
    ? perfil.categorias
    : (perfil?.categoria ? [perfil.categoria] : []);
  const rol = String(perfil?.rol || perfil?.tipo || "").trim().toLowerCase();
  const usuario = String((rol === "jugadora" ? (perfil?.jugadora || perfil?.nombre) : perfil?.usuario) || usuarioAlternativo || perfil?.nombre || "").trim();
  try {
    localStorage.setItem("usuarioPROV", usuario);
    localStorage.setItem("nombrePROV", String(perfil?.nombre || usuario).trim());
    localStorage.setItem("rolPROV", String(perfil?.rol || perfil?.tipo || "").trim().toLowerCase());
    localStorage.setItem("categoriasPROV", JSON.stringify(categorias));
    localStorage.setItem("jugadoraPROV", String(perfil?.jugadora || ""));
    localStorage.setItem("puedeEditarPROV", String(perfil?.puedeEditar === true));
    localStorage.setItem("puedeEliminarPROV", String(perfil?.puedeEliminar === true));
    localStorage.setItem("puedeGestionarUsuariosPROV", String(perfil?.puedeGestionarUsuarios === true));
    if (Array.isArray(perfil?.paginasPermitidas)) localStorage.setItem("paginasPermitidasPROV", JSON.stringify(perfil.paginasPermitidas));
    else localStorage.removeItem("paginasPermitidasPROV");
  } catch (error) {
    console.warn("PROV: no se pudo guardar el perfil de compatibilidad.", error);
  }
}

export function limpiarSesionPROV() {
  try {
    ["usuarioPROV","nombrePROV","rolPROV","categoriasPROV","jugadoraPROV","puedeEditarPROV","puedeEliminarPROV","puedeGestionarUsuariosPROV","paginasPermitidasPROV"].forEach(key => localStorage.removeItem(key));
  } catch (_) {}
}

export function observarSesionPROV(callback) {
  // onAuthStateChanged espera la restauración inicial de persistencia antes
  // de emitir el primer usuario. No bloqueamos la página con authStateReady,
  // que en algunos navegadores puede quedar pendiente indefinidamente.
  return onAuthStateChanged(auth, callback);
}

export async function cerrarSesionPROV() {
  await signOut(auth);
  limpiarSesionPROV();
}
