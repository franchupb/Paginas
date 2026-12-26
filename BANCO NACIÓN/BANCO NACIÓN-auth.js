/* BANCO_NACION · AUTENTICACIÓN CENTRALIZADA CON FIREBASE
   Las cuentas se administran en Firebase Authentication.
   El perfil se valida en Firestore: usuarios/{uid}.
   Este módulo utiliza exclusivamente el proyecto Firebase de BANCO_NACION.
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

const app = getApps().find(item => item.name === "banco_santa_fe-auth") || initializeApp(firebaseConfig, "banco_santa_fe-auth");
export const auth = getAuth(app);
export const db = getFirestore(app);

export function normalizarUsuarioBANCO_NACION(usuario) {
  return String(usuario || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
}

export function correoTecnicoBANCO_NACION(usuario) {
  const entrada = String(usuario || "").trim();
  // Permite ingresar con el correo real de Firebase Authentication o con el
  // nombre de usuario histórico que utiliza el correo técnico del proyecto.
  if (entrada.includes("@")) return entrada.toLowerCase();
  const limpio = normalizarUsuarioBANCO_NACION(entrada);
  if (!limpio) throw new Error("Ingresá un nombre de usuario o correo válido.");

  // Se conserva la distinción entre las dos cuentas llamadas Kevin.
  // Los alias pertenecen exclusivamente al proyecto de BANCO_NACION.
  const correosEspeciales = {
    "kevin": "kevin@banco-santa-fe-futsal.firebaseapp.com",
    "kevin_": "kevin_@banco-santa-fe-futsal.firebaseapp.com"
  };

  return correosEspeciales[limpio] || (limpio + "@banco-santa-fe-futsal.firebaseapp.com");
}

export async function obtenerPerfilBANCO_NACION(user) {
  if (!user) return null;
  const snapshot = await getDoc(doc(db, "usuarios", user.uid));
  if (!snapshot.exists()) return null;
  const perfil = snapshot.data();
  if (perfil?.activo !== true) return null;

  // Los administradores no necesitan divisiones asignadas en Firestore.
  const rolNormalizado = String(perfil.rol || perfil.tipo || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[\s._-]+/g, "");
  const esAdmin = ["admin", "administrador", "superadmin"].includes(rolNormalizado);
  const categorias = esAdmin ? [] : (Array.isArray(perfil.categorias)
    ? perfil.categorias
    : (perfil.categoria ? [perfil.categoria] : []));

  return { ...perfil, categorias };
}

export async function iniciarSesionBANCO_NACION(usuario, contrasena) {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch (error) {
    console.warn("BANCO_NACION: no se pudo fijar la persistencia local; se usará la persistencia disponible de Firebase.", error);
  }
  const credencial = await signInWithEmailAndPassword(auth, correoTecnicoBANCO_NACION(usuario), contrasena);
  let perfil;
  try {
    perfil = await obtenerPerfilBANCO_NACION(credencial.user);
  } catch (error) {
    await signOut(auth);
    throw new Error("La cuenta inició sesión, pero no se pudo consultar su perfil en Firestore. Revisá los permisos de la colección usuarios.");
  }
  if (!perfil) {
    await signOut(auth);
    limpiarSesionBANCO_NACION();
    throw new Error("La cuenta todavía no tiene un perfil activo en BANCO NACIÓN. Contactá al administrador del club.");
  }
  guardarPerfilLocalBANCO_NACION(perfil, usuario);
  return { user: credencial.user, perfil };
}

export function guardarPerfilLocalBANCO_NACION(perfil, usuarioAlternativo = "") {
  const rol = String(perfil?.rol || perfil?.tipo || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[\s._-]+/g, "");
  const esAdmin = ["admin", "administrador", "superadmin"].includes(rol);
  const categorias = esAdmin ? [] : (Array.isArray(perfil?.categorias)
    ? perfil.categorias
    : (perfil?.categoria ? [perfil.categoria] : []));
  const usuario = String((rol === "jugadora" ? (perfil?.jugadora || perfil?.nombre) : perfil?.usuario) || usuarioAlternativo || perfil?.nombre || "").trim();
  try {
    localStorage.setItem("usuarioBANCO_NACION", usuario);
    localStorage.setItem("nombreBANCO_NACION", String(perfil?.nombre || usuario).trim());
    localStorage.setItem("rolBANCO_NACION", String(perfil?.rol || perfil?.tipo || "").trim().toLowerCase());
    localStorage.setItem("categoriasBANCO_NACION", JSON.stringify(categorias));
    localStorage.setItem("jugadoraBANCO_NACION", String(perfil?.jugadora || ""));
    localStorage.setItem("puedeEditarBANCO_NACION", String(esAdmin || perfil?.puedeEditar === true));
    localStorage.setItem("puedeEliminarBANCO_NACION", String(esAdmin || perfil?.puedeEliminar === true));
    localStorage.setItem("puedeGestionarUsuariosBANCO_NACION", String(esAdmin || perfil?.puedeGestionarUsuarios === true));
    if (!esAdmin && Array.isArray(perfil?.paginasPermitidas)) localStorage.setItem("paginasPermitidasBANCO_NACION", JSON.stringify(perfil.paginasPermitidas));
    else localStorage.removeItem("paginasPermitidasBANCO_NACION");
  } catch (error) {
    console.warn("BANCO_NACION: no se pudo guardar el perfil de compatibilidad.", error);
  }
}

export function limpiarSesionBANCO_NACION() {
  try {
    ["usuarioBANCO_NACION","nombreBANCO_NACION","rolBANCO_NACION","categoriasBANCO_NACION","jugadoraBANCO_NACION","puedeEditarBANCO_NACION","puedeEliminarBANCO_NACION","puedeGestionarUsuariosBANCO_NACION","paginasPermitidasBANCO_NACION"].forEach(key => localStorage.removeItem(key));
  } catch (_) {}
}

export function observarSesionBANCO_NACION(callback) {
  // onAuthStateChanged espera internamente a que Firebase restaure la sesión.
  // No bloquear el registro del observador con authStateReady(): si esa promesa
  // queda pendiente, las páginas protegidas permanecen ocultas indefinidamente.
  return onAuthStateChanged(auth, callback);
}

export async function cerrarSesionBANCO_NACION() {
  await signOut(auth);
  limpiarSesionBANCO_NACION();
}
