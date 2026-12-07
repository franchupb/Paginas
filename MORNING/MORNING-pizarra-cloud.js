import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

(async function connectPizarraMORNING() {
  "use strict";
  const club = "MORNING";
  const state = window.pizarraMORNINGState;
  const selector = document.getElementById("pizarraCategoria");
  const status = document.getElementById("pizarraSyncEstado");
  const authModule = await import("./MORNING-auth.js");
  const { auth, db, obtenerPerfilMORNING } = authModule;
  const categories = ["Sub 10", "Sub 12", "Sub 14", "Sub 16", "Primera"];
  const categoryIds = new Map(categories.map(value => [value, value.toLowerCase().replace(/[^a-z0-9]/g, "")]));
  let profile = null;
  let canEdit = false;
  let category = "";
  let ready = false;
  let dirty = false;
  let timer = 0;
  let writeQueue = Promise.resolve();
  let loadRevision = 0;

  function setStatus(message, kind = "info") {
    if (!status) return;
    status.textContent = message;
    status.dataset.state = kind;
  }

  function setEditorEnabled(enabled) {
    ["#formationOwn", "#formationRival", "#addRival", "#undo", "#redo", "[data-tool]", "[data-color]"]
      .forEach(selector => document.querySelectorAll(selector).forEach(element => {
        element.disabled = !enabled;
        element.setAttribute("aria-disabled", String(!enabled));
      }));
  }

  function cleanState(value) {
    if (!value || !Array.isArray(value.players) || !Array.isArray(value.drawings)) return null;
    if (value.players.length > 32 || value.drawings.length > 100) return null;
    const players = value.players.map(player => {
      if (!player || typeof player.id !== "string" || !["own", "rival"].includes(player.team)) return null;
      const x = Number(player.x), y = Number(player.y);
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) return null;
      return { id: player.id.slice(0, 40), team: player.team, number: String(player.number || "").slice(0, 8), x, y };
    });
    if (players.some(player => !player)) return null;
    const types = new Set(["line", "arrow", "dash", "zone", "free"]);
    const drawings = value.drawings.map(drawing => {
      if (!drawing || !types.has(drawing.type) || typeof drawing.color !== "string" || !/^#[0-9a-f]{6}$/i.test(drawing.color)) return null;
      const coords = ["x", "y", "X", "Y"].map(key => Number(drawing[key]));
      if (coords.some(number => !Number.isFinite(number) || number < -0.1 || number > 1.1)) return null;
      let points = [];
      if (drawing.type === "free") {
        if (!Array.isArray(drawing.points) || drawing.points.length > 1000) return null;
        points = drawing.points.map(point => {
          const x = Number(point?.x), y = Number(point?.y);
          return Number.isFinite(x) && Number.isFinite(y) && x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { x, y } : null;
        });
        if (points.some(point => !point)) return null;
      }
      return { type: drawing.type, x: coords[0], y: coords[1], X: coords[2], Y: coords[3], color: drawing.color, ...(drawing.type === "free" ? { points } : {}) };
    });
    if (drawings.some(drawing => !drawing)) return null;
    const result = {
      players, drawings,
      formationOwn: typeof value.formationOwn === "string" ? value.formationOwn : "4-3-3",
      formationRival: typeof value.formationRival === "string" ? value.formationRival : "4-3-3"
    };
    return JSON.stringify(result).length <= 350000 ? result : null;
  }

  async function saveNow() {
    if (!ready || !canEdit || !category || !dirty) return;
    clearTimeout(timer);
    const targetCategory = category;
    const payload = cleanState(state.get());
    if (!payload) {
      setStatus("El tablero tiene datos inválidos o demasiado grandes.", "error");
      return;
    }
    dirty = false;
    setStatus("Guardando en la nube…", "sync");
    const ref = doc(db, "banco_pizarraMORNING", categoryIds.get(targetCategory));
    writeQueue = writeQueue.catch(() => {}).then(() => setDoc(ref, {
      ...payload,
      categoria: targetCategory,
      updatedAt: serverTimestamp(),
      updatedBy: auth.currentUser.uid
    }));
    try {
      await writeQueue;
      if (category === targetCategory) setStatus("Guardado en la nube · " + targetCategory, "ok");
    } catch (error) {
      dirty = true;
      console.error("MORNING Pizarra: no se pudo guardar en Firestore.", error);
      if (category === targetCategory) setStatus("No se pudo guardar. Revisá la conexión o los permisos y volvé a editar para reintentar.", "error");
    }
  }

  function scheduleSave() {
    if (!ready || !canEdit) return;
    dirty = true;
    clearTimeout(timer);
    timer = window.setTimeout(saveNow, 450);
    setStatus("Cambios pendientes de sincronizar…", "sync");
  }

  async function loadCategory(nextCategory) {
    const revision = ++loadRevision;
    category = nextCategory;
    ready = false;
    dirty = false;
    clearTimeout(timer);
    state.reset();
    if (selector.value !== nextCategory) selector.value = nextCategory;
    setStatus("Cargando pizarra de " + nextCategory + "…", "sync");
    try {
      const ref = doc(db, "banco_pizarraMORNING", categoryIds.get(nextCategory));
      const snapshot = await getDoc(ref);
      if (revision !== loadRevision) return;
      if (snapshot.exists()) {
        const data = snapshot.data();
        if (data.categoria !== nextCategory) throw new Error("La categoría del tablero no coincide con su perfil.");
        const clean = cleanState(data);
        if (!clean || !state.set(clean)) throw new Error("El tablero guardado tiene un formato inválido.");
        setStatus("Sincronizado · " + nextCategory, "ok");
      } else {
        setStatus("Listo · el primer guardado se sincronizará con la nube.", "info");
      }
      ready = true;
    } catch (error) {
      if (revision !== loadRevision) return;
      console.error("MORNING Pizarra: no se pudo cargar Firestore.", error);
      setStatus("No se pudo cargar la pizarra. Revisá la conexión o los permisos.", "error");
    }
  }

  document.querySelector(".controlbar")?.addEventListener("change", event => {
    if (event.target.id === "formationOwn" || event.target.id === "formationRival") setTimeout(scheduleSave, 0);
  });
  document.querySelector(".controlbar")?.addEventListener("click", event => {
    if (event.target.closest("#addRival, #undo, #redo")) setTimeout(scheduleSave, 0);
  });
  document.addEventListener("pointerup", event => {
    if (event.target.closest("#players .player") || event.target.id === "draw") setTimeout(scheduleSave, 0);
  }, true);
  window.addEventListener("online", () => { if (dirty) scheduleSave(); });
  window.addEventListener("beforeunload", event => {
    if (!dirty) return;
    event.preventDefault();
    event.returnValue = "";
  });

  setEditorEnabled(false);
  setStatus("Validando la sesión…", "sync");
  await new Promise(resolve => {
    let stop = () => {};
    stop = onAuthStateChanged(auth, async user => {
      stop();
      if (!user) {
        setStatus("Iniciá sesión para sincronizar la pizarra.", "error");
        resolve();
        return;
      }
      try {
        profile = await obtenerPerfilMORNING(user);
        if (!profile) throw new Error("No hay un perfil activo.");
        const role = String(profile.rol || "").trim().toLowerCase();
        const allowed = role === "admin" ? categories : (Array.isArray(profile.categorias) ? profile.categorias.filter(value => categories.includes(value)) : []);
        if (!allowed.length) throw new Error("Tu perfil no tiene categorías habilitadas.");
        canEdit = role === "admin" || profile.puedeEditar === true;
        selector.replaceChildren(...allowed.map(value => new Option(value, value)));
        const previous = localStorage.getItem("bancoCategoriaGlobal") || "";
        const preferred = allowed.includes(previous) ? previous : allowed[0];
        selector.value = preferred;
        selector.disabled = allowed.length <= 1;
        setEditorEnabled(canEdit);
        await loadCategory(preferred);
        selector.addEventListener("change", async () => {
          if (dirty) await saveNow();
          try { localStorage.setItem("bancoCategoriaGlobal", selector.value); } catch (_) {}
          await loadCategory(selector.value);
        });
        resolve();
      } catch (error) {
        console.error("MORNING Pizarra: no se pudo validar el perfil.", error);
        setStatus(error.message || "No se pudo validar el acceso a la pizarra.", "error");
        resolve();
      }
    });
  });
})().catch(error => {
  console.error("MORNING Pizarra: no se pudo iniciar la sincronización.", error);
  const status = document.getElementById("pizarraSyncEstado");
  if (status) status.textContent = "No se pudo conectar con Firebase.";
});

