/* bancosantafe · AUTENTICACIÓN CENTRALIZADA CON FIREBASE
   Las cuentas se administran en Firebase Authentication.
   El perfil se valida en Firestore: usuarios/{uid}.
   Este módulo utiliza exclusivamente el proyecto Firebase de bancosantafe.
*/
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAinfRr-k4GCa9g6u0Bdiy2h06cofLqr00",
  authDomain: "banco-santa-fe-futsal.firebaseapp.com",
  projectId: "banco-santa-fe-futsal",
  storageBucket: "banco-santa-fe-futsal.firebasestorage.app",
  messagingSenderId: "907708170696",
  appId: "1:907708170696:web:f1040c471985eb9b7f80fd",
  measurementId: "G-Q8G7N1C4HL"
};

const app = getApps().find(item => item.name === "banco-santa-fe-auth") || initializeApp(firebaseConfig, "banco-santa-fe-auth");
export const auth = getAuth(app);
export const db = getFirestore(app);

export function normalizarUsuariobancosantafe(usuario) {
  return String(usuario || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
}

export function correoTecnicobancosantafe(usuario) {
  const limpio = normalizarUsuariobancosantafe(usuario);
  if (!limpio) throw new Error("Ingresá un nombre de usuario válido.");

  // Se conserva la distinción entre las dos cuentas llamadas Kevin.
  // Los alias pertenecen exclusivamente al proyecto de bancosantafe.
  const correosEspeciales = {
    "kevin": "kevin@bancosantafe-21aa1.firebaseapp.com",
    "kevin_": "kevin_@bancosantafe-21aa1.firebaseapp.com"
  };

  return correosEspeciales[limpio] || (limpio + "@bancosantafe-21aa1.firebaseapp.com");
}

export async function obtenerPerfilbancosantafe(user) {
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

export async function iniciarSesionbancosantafe(usuario, contrasena) {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch (error) {
    console.warn("bancosantafe: no se pudo fijar la persistencia local; se usará la persistencia disponible de Firebase.", error);
  }
  const credencial = await signInWithEmailAndPassword(auth, correoTecnicobancosantafe(usuario), contrasena);
  let perfil;
  try {
    perfil = await obtenerPerfilbancosantafe(credencial.user);
  } catch (error) {
    await signOut(auth);
    throw new Error("La cuenta inició sesión, pero no se pudo consultar su perfil en Firestore. Revisá los permisos de la colección usuarios.");
  }
  if (!perfil) {
    await signOut(auth);
    limpiarSesionbancosantafe();
    throw new Error("La cuenta todavía no tiene un perfil activo en bancosantafe. Contactá al administrador del club.");
  }
  guardarPerfilLocalbancosantafe(perfil, usuario);
  return { user: credencial.user, perfil };
}

export function guardarPerfilLocalbancosantafe(perfil, usuarioAlternativo = "") {
  const categorias = Array.isArray(perfil?.categorias)
    ? perfil.categorias
    : (perfil?.categoria ? [perfil.categoria] : []);
  const rol = String(perfil?.rol || perfil?.tipo || "").trim().toLowerCase();
  const usuario = String((rol === "jugadora" ? (perfil?.jugadora || perfil?.nombre) : perfil?.usuario) || usuarioAlternativo || perfil?.nombre || "").trim();
  try {
    localStorage.setItem("usuariobancosantafe", usuario);
    localStorage.setItem("nombrebancosantafe", String(perfil?.nombre || usuario).trim());
    localStorage.setItem("rolbancosantafe", String(perfil?.rol || perfil?.tipo || "").trim().toLowerCase());
    localStorage.setItem("categoriasbancosantafe", JSON.stringify(categorias));
    localStorage.setItem("jugadorabancosantafe", String(perfil?.jugadora || ""));
    localStorage.setItem("puedeEditarbancosantafe", String(perfil?.puedeEditar === true));
    localStorage.setItem("puedeEliminarbancosantafe", String(perfil?.puedeEliminar === true));
    localStorage.setItem("puedeGestionarUsuariosbancosantafe", String(perfil?.puedeGestionarUsuarios === true));
    if (Array.isArray(perfil?.paginasPermitidas)) localStorage.setItem("paginasPermitidasbancosantafe", JSON.stringify(perfil.paginasPermitidas));
    else localStorage.removeItem("paginasPermitidasbancosantafe");
  } catch (error) {
    console.warn("bancosantafe: no se pudo guardar el perfil de compatibilidad.", error);
  }
}

export function limpiarSesionbancosantafe() {
  try {
    ["usuariobancosantafe","nombrebancosantafe","rolbancosantafe","categoriasbancosantafe","jugadorabancosantafe","puedeEditarbancosantafe","puedeEliminarbancosantafe","puedeGestionarUsuariosbancosantafe","paginasPermitidasbancosantafe"].forEach(key => localStorage.removeItem(key));
  } catch (_) {}
}

export async function observarSesionbancosantafe(callback) {
  if (typeof auth.authStateReady === "function") await auth.authStateReady();
  return onAuthStateChanged(auth, callback);
}

export async function cerrarSesionbancosantafe() {
  await signOut(auth);
  limpiarSesionbancosantafe();
}
