/* TORITO · Gestor multimedia USB/SSD sin almacenamiento de pago.
   Los archivos permanecen en el almacenamiento externo. Firestore recibe solo metadatos.
   En navegadores compatibles se conserva el permiso de la carpeta; en iPhone/iPad se
   seleccionan archivos desde Archivos y deben volver a seleccionarse tras recargar. */
(function () {
  "use strict";
  const DB_NAME = "torito-usb-media-v1";
  const DB_STORE = "handles";
  const SUPPORTED = /\.(mp4|m4v|mov|webm|ogv|avi|mkv|3gp|3g2|mpg|mpeg|mts|m2ts|wmv|flv|jpg|jpeg|png|webp|gif|pdf)$/i;
  const state = { root: null, files: new Map(), selected: "", mobileFiles: new Map(), objectUrl: null, record: null, onChange: null, pendingPickerResolve: null };
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const isVideo = type => /^video\//i.test(type);
  const isImage = type => /^image\//i.test(type);
  const isPdf = type => type === "application/pdf";
  const humanSize = bytes => bytes < 1024 * 1024 ? Math.max(1, Math.round(bytes / 1024)) + " KB" : (bytes / 1024 / 1024).toFixed(1) + " MB";
  function openDB() {
    return new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) return reject(new Error("Este navegador no permite guardar el permiso de la carpeta."));
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(DB_STORE)) request.result.createObjectStore(DB_STORE); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("No se pudo abrir el registro local del USB."));
    });
  }
  async function storeRoot(handle) {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, "readwrite");
      tx.objectStore(DB_STORE).put(handle, "root");
      tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
    });
    db.close();
  }
  async function readRoot() {
    try {
      const db = await openDB();
      const value = await new Promise((resolve, reject) => {
        const request = db.transaction(DB_STORE, "readonly").objectStore(DB_STORE).get("root");
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error);
      });
      db.close(); return value;
    } catch (_) { return null; }
  }
  async function permission(handle, ask, mode = "read") {
    if (!handle) return false;
    let result = await handle.queryPermission({ mode });
    if (result !== "granted" && ask) result = await handle.requestPermission({ mode });
    return result === "granted";
  }
  function status(message, kind) {
    const el = $("usbMediaStatus");
    if (el) { el.textContent = message; el.dataset.state = kind || "info"; }
  }
  async function scanDirectory(dir, prefix, depth) {
    if (depth > 8) return;
    for await (const [name, handle] of dir.entries()) {
      const path = prefix ? prefix + "/" + name : name;
      if (handle.kind === "directory") await scanDirectory(handle, path, depth + 1);
      else if (SUPPORTED.test(name)) {
        const file = await handle.getFile();
        state.files.set(path, { path, name, type: normalizedType(name, file.type), size: file.size, lastModified: file.lastModified, handle, source: "usb" });
      }
    }
  }
  function normalizedType(name, type) {
    const mime = String(type || "").toLowerCase();
    if (mime && mime !== "application/octet-stream" && mime !== "binary/octet-stream") return mime;
    return mimeFromName(name);
  }
  function mimeFromName(name) {
    const ext = String(name).split(".").pop().toLowerCase();
    return ({ mp4:"video/mp4",m4v:"video/mp4",mov:"video/quicktime",webm:"video/webm",ogv:"video/ogg",avi:"video/x-msvideo",mkv:"video/x-matroska", "3gp":"video/3gpp","3g2":"video/3gpp2",mpg:"video/mpeg",mpeg:"video/mpeg",mts:"video/mp2t",m2ts:"video/mp2t",wmv:"video/x-ms-wmv",flv:"video/x-flv",jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",gif:"image/gif",pdf:"application/pdf" })[ext] || "application/octet-stream";
  }
  async function connectFolder() {
    if (!window.showDirectoryPicker) {
      status("Este navegador no permite conectar una carpeta completa. Usá «Elegir archivos desde Archivos» para seleccionar material del USB/SSD.", "warn");
      return;
    }
    try {
      const handle = await window.showDirectoryPicker({ mode: "readwrite" });
      if (!(await permission(handle, true, "readwrite"))) throw new Error("No se concedió permiso de lectura y escritura para la carpeta.");
      state.root = handle;
      await storeRoot(handle);
      const folders = ["01_EJERCICIOS","02_RUTINAS","03_MICROCICLOS","04_VIDEOS","05_IMAGENES","06_DOCUMENTOS","07_RESPALDOS","08_PARTIDOS","09_PIZARRAS","10_INFORMES","11_RENDIMIENTOS","12_RECURSOS"];
      for (const name of folders) await state.root.getDirectoryHandle(name, { create: true });
      status("USB/SSD conectado. Estructura completa creada automáticamente; organizando ejercicios…", "ok");
      await refresh();
      let bridgeReady = false;
      for (let attempt = 0; attempt < 20; attempt++) {
        const bridge = window.TORITO_BIBLIOTECA_BACKUP;
        if (bridge && typeof bridge.exportRecords === "function") { bridgeReady = true; break; }
        await new Promise(resolve => setTimeout(resolve, 250));
      }
      if (bridgeReady) await organizeExerciseFolders();
      else status("Carpetas generales creadas. La biblioteca todavía no terminó de cargar; al estar lista se podrán generar sus subcarpetas por ejercicio.", "warn");
    } catch (error) {
      if (error && error.name === "AbortError") return;
      status(error.message || "No se pudo conectar el almacenamiento.", "error");
    }
  }
  async function prepareFolderStructure() {
    if (!state.root) { status("Primero conectá la carpeta raíz del USB/SSD.", "warn"); return; }
    if (!("showDirectoryPicker" in window)) {
      status("La creación automática de carpetas no está disponible en este navegador. En iPhone/iPad, crealas desde Archivos.", "warn");
      return;
    }
    try {
      if (!(await permission(state.root, true, "readwrite"))) throw new Error("No se concedió permiso de escritura para preparar las carpetas.");
      const folders = ["01_EJERCICIOS","02_RUTINAS","03_MICROCICLOS","04_VIDEOS","05_IMAGENES","06_DOCUMENTOS","07_RESPALDOS"];
      const created = [];
      for (const name of folders) {
        await state.root.getDirectoryHandle(name, { create: true });
        created.push(name);
      }
      status("Estructura preparada. Ahora se están creando las subcarpetas de cada ejercicio…", "info");
      await refresh();
      // Espera a que la Biblioteca exponga sus registros antes de organizar.
      let bridgeReady = false;
      for (let attempt = 0; attempt < 20; attempt++) {
        const bridge = window.TORITO_BIBLIOTECA_BACKUP;
        if (bridge && typeof bridge.exportRecords === "function") { bridgeReady = true; break; }
        await new Promise(resolve => setTimeout(resolve, 250));
      }
      if (!bridgeReady) throw new Error("Las carpetas principales quedaron creadas, pero la Biblioteca todavía no terminó de cargar. Volvé a pulsar «Preparar carpetas» en unos segundos.");
      await organizeExerciseFolders();
    } catch (error) {
      status(error.message || "No se pudo preparar la estructura del USB/SSD.", "error");
    }
  }
  function slugPart(value, max = 40) {
    // Normaliza tildes sin eliminar letras del nombre original.
    return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, max) || "SIN_DATO";
  }
  function stableExerciseCode(record) {
    const id = String(record?.id || record?.nombre || "ejercicio");
    let hash = 2166136261;
    for (let i = 0; i < id.length; i++) { hash ^= id.charCodeAt(i); hash = Math.imul(hash, 16777619); }
    const area = slugPart(record?.areaKey || record?.area || "GENERAL", 12);
    const categoria = slugPart(record?.categoria || "TODAS", 16);
    const tipo = slugPart(record?.subcategoria || record?.tipo || record?.grupo || record?.area || "EJERCICIO", 20);
    const nombre = slugPart(record?.nombre || "EJERCICIO", 40);
    const suffix = (hash >>> 0).toString(36).toUpperCase().slice(-5).padStart(5, "0");
    return [area, categoria, tipo, nombre, suffix].join("-");
  }
  async function organizeExerciseFolders() {
    if (!state.root) { status("Primero conectá la carpeta raíz del USB/SSD.", "warn"); return; }
    const bridge = window.TORITO_BIBLIOTECA_BACKUP;
    if (!bridge || typeof bridge.exportRecords !== "function") {
      status("La Biblioteca todavía se está inicializando. Volvé a intentar en unos segundos.", "warn"); return;
    }
    try {
      if (!(await permission(state.root, true, "readwrite"))) throw new Error("No se concedió permiso de escritura para organizar las carpetas.");
      const records = bridge.exportRecords();
      if (!Array.isArray(records) || !records.length) throw new Error("No hay ejercicios disponibles para organizar con tu perfil.");
      const rootExercises = await state.root.getDirectoryHandle("01_EJERCICIOS", { create: true });
      const rootVideos = await state.root.getDirectoryHandle("04_VIDEOS", { create: true });
      const rootImages = await state.root.getDirectoryHandle("05_IMAGENES", { create: true });
      const entries = [];
      for (const record of records) {
        if (!record || !record.id || !String(record.nombre || "").trim()) continue;
        const code = stableExerciseCode(record);
        await rootExercises.getDirectoryHandle(code, { create: true });
        await rootVideos.getDirectoryHandle(code, { create: true });
        await rootImages.getDirectoryHandle(code, { create: true });
        entries.push({
          id: String(record.id), codigo: code, nombre: String(record.nombre).slice(0, 160),
          categoria: String(record.categoria || ""), area: String(record.area || record.areaKey || ""),
          tipo: String(record.subcategoria || record.tipo || record.grupo || ""),
          carpetas: {
            material: "01_EJERCICIOS/" + code,
            videos: "04_VIDEOS/" + code,
            imagenes: "05_IMAGENES/" + code
          }
        });
      }
      const index = {
        format: "TORITO_USB_EXERCISE_FOLDERS", version: 1,
        generatedAt: new Date().toISOString(), count: entries.length,
        naming: "AREA-CATEGORIA-TIPO-NOMBRE-CODIGO; nombres completos normalizados, sin perder la primera letra; el sufijo estable evita colisiones.",
        entries
      };
      const indexHandle = await rootExercises.getFileHandle("INDICE_CARPETAS_EJERCICIOS.json", { create: true });
      const writable = await indexHandle.createWritable();
      await writable.write(JSON.stringify(index, null, 2));
      await writable.close();
      await refresh();
      status("Organización lista: " + entries.length + " ejercicios. Se crearon carpetas individuales en EJERCICIOS, VIDEOS e IMAGENES y un índice JSON. No se movió ni eliminó ningún archivo.", "ok");
    } catch (error) {
      status(error.message || "No se pudieron organizar las carpetas por ejercicio.", "error");
    }
  }
  async function refresh() {
    if (!state.root) state.root = await readRoot();
    if (!state.root) {
      state.files.clear();
      state.mobileFiles.forEach((file,path) => state.files.set(path,{path,name:file.name,type:normalizedType(file.name,file.type),size:file.size,lastModified:file.lastModified,source:"selection"}));
      status("No hay carpeta USB/SSD conectada. Se conservan los archivos seleccionados manualmente en esta sesión.", "warn");
      renderFiles(); return;
    }
    try {
      if (!(await permission(state.root, false, "read"))) {
        state.files.clear();
        state.mobileFiles.forEach((file,path) => state.files.set(path,{path,name:file.name,type:normalizedType(file.name,file.type),size:file.size,lastModified:file.lastModified,source:"selection"}));
        status("El navegador necesita permiso para volver a leer el USB/SSD. Usá «Conectar carpeta USB/SSD» para autorizarlo. Se ocultaron los archivos de la carpeta hasta recuperar el acceso.", "warn");
        renderFiles(); return;
      }
      state.files.clear();
      await scanDirectory(state.root, "", 0);
      state.mobileFiles.forEach((file,path) => { if(!state.files.has(path)) state.files.set(path,{path,name:file.name,type:normalizedType(file.name,file.type),size:file.size,lastModified:file.lastModified,source:"selection"}); });
      status("USB/SSD conectado · " + state.files.size + " archivos encontrados. Los archivos no se copiaron a la nube.", "ok");
      renderFiles();
    } catch (error) {
      status("No se pudo leer el USB/SSD. Comprobá que siga conectado y volvé a intentar.", "error");
    }
  }
  function chooseFiles() {
    const input = $("usbMediaFiles");
    if (input) { input.accept = "video/*,image/*,application/pdf"; input.click(); }
  }
  // Selector público para módulos como Vídeo análisis. El File se entrega en memoria:
  // esta función no lo copia a IndexedDB ni lo sube a Firebase.
  function pickVideoFile() {
    const input = $("usbMediaFiles");
    if (!input) return Promise.reject(new Error("El gestor multimedia USB/SSD todavía no está inicializado."));
    if (state.pendingPickerResolve) return Promise.reject(new Error("Ya hay un selector de archivos abierto."));
    return new Promise(resolve => {
      state.pendingPickerResolve = resolve;
      const hayVideosDisponibles = [...state.files.values()].some(item => isVideo(item.type));
      if (hayVideosDisponibles) {
        status("Elegí en la lista el video que querés vincular a Vídeo análisis.", "info");
        renderFiles();
      } else {
        input.accept = "video/*,.mp4,.m4v,.mov,.webm,.ogv,.avi,.mkv,.3gp,.3g2,.mpg,.mpeg,.mts,.m2ts,.wmv,.flv";
        input.click();
      }
    });
  }
  async function getVerifiedLinkedFile(item, linked) {
    const file = await getFile(item);
    if (!file) throw new Error("El archivo vinculado no está disponible. Reconectá el USB/SSD o volvé a seleccionarlo.");
    if (!sameFileIdentity({ name:file.name, size:file.size, lastModified:file.lastModified }, linked)) {
      throw new Error("El archivo cambió desde que se vinculó. No se abrió para evitar reproducir una versión diferente.");
    }
    return file;
  }
  async function resolveLinkedFile(linked) {
    if (!linked) return null;
    const exact = state.files.get(linked.path);
    if (exact && sameFileIdentity(exact, linked)) return getVerifiedLinkedFile(exact, linked);
    const matches = [...state.files.values()].filter(item => sameFileIdentity(item, linked));
    if (matches.length !== 1) {
      if (matches.length > 1) throw new Error("Hay varios archivos coincidentes. Elegí el correcto en el USB/SSD.");
      throw new Error("No se encontró el archivo vinculado. Conectá el USB/SSD o volvé a seleccionarlo.");
    }
    return getVerifiedLinkedFile(matches[0], linked);
  }
  function acceptFiles(files) {
    Array.from(files || []).forEach((file,index) => {
      if (!SUPPORTED.test(file.name)) return;
      const path = "seleccionado/" + encodeURIComponent(file.name) + "__" + file.size + "__" + file.lastModified + "__" + index;
      state.mobileFiles.set(path, file);
      state.files.set(path, { path, name: file.name, type: normalizedType(file.name, file.type), size: file.size, lastModified: file.lastModified, source: "selection" });
    });
    status("Archivos seleccionados: " + state.mobileFiles.size + ". En iPhone/iPad, volvé a seleccionarlos después de cerrar o recargar TORITO.", "warn");
    renderFiles();
  }
  async function getFile(item) {
    if (item.handle) return item.handle.getFile();
    return state.mobileFiles.get(item.path) || null;
  }
  function renderFiles() {
    const list = $("usbMediaFilesList");
    if (!list) return;
    const items = [...state.files.values()].sort((a,b) => a.name.localeCompare(b.name, "es"));
    const cancelPick = state.pendingPickerResolve ? '<button type="button" class="btn light small" data-usb-cancel-pick>Cancelar selección para Vídeo análisis</button>' : '';
    list.innerHTML = cancelPick + (items.length ? items.map(item => {
      const active = state.selected === item.path;
      const icon = isVideo(item.type) ? "▶" : isImage(item.type) ? "▧" : "PDF";
      return '<article class="usb-media-item"><button type="button" class="usb-media-select" data-usb-select="' + esc(item.path) + '" aria-pressed="' + active + '"><span class="usb-media-icon">' + icon + '</span><span class="usb-media-name"><strong>' + esc(item.name) + '</strong><small>' + esc(item.path) + ' · ' + humanSize(item.size) + '</small></span><span class="usb-media-kind">' + (active ? "Seleccionado" : "Seleccionar") + '</span></button><button type="button" class="btn light small" data-usb-play="' + esc(item.path) + '">Abrir</button>' + (state.pendingPickerResolve && isVideo(item.type) ? '<button type="button" class="btn primary small" data-usb-use="' + esc(item.path) + '">Usar en Vídeo análisis</button>' : '') + '</article>';
    }).join("") : '<p class="usb-media-empty">Todavía no hay archivos cargados. Conectá el USB/SSD o elegí archivos desde la aplicación Archivos.</p>');
  }
  function sameFileIdentity(item, linked) {
    if (!item || !linked) return false;
    if (String(item.name) !== String(linked.name)) return false;
    if (Number(linked.size) > 0 && Number(item.size) !== Number(linked.size)) return false;
    if (Number(linked.lastModified) > 0 && Number(item.lastModified) !== Number(linked.lastModified)) return false;
    return true;
  }
  function openLinkedFile(linked) {
    if (!linked) return;
    const exact = state.files.get(linked.path);
    if (exact && sameFileIdentity(exact,linked)) { openFile(exact.path); return; }
    const matches = [...state.files.values()].filter(item => sameFileIdentity(item,linked));
    if (matches.length === 1) { openFile(matches[0].path); return; }
    status(matches.length
      ? "Hay varios archivos con ese nombre y datos. Seleccioná el correcto en la lista y volvé a abrirlo."
      : exact
        ? "El archivo de esa ruta cambió de tamaño o fecha. No lo abrí para evitar mostrar un archivo distinto; revisá el vínculo."
        : "No se encontró el archivo vinculado. Conectá el USB/SSD o volvé a elegir el archivo desde Archivos.", "warn");
  }
  async function openFile(path) {
    const item = state.files.get(path);
    if (!item) { status("El archivo no está disponible. Conectá el USB/SSD y actualizá la lista.", "warn"); return; }
    try {
      const file = await getFile(item);
      if (!file) throw new Error("El archivo ya no está disponible. Volvé a seleccionar el USB/SSD.");
      closeViewer();
      state.objectUrl = URL.createObjectURL(file);
      const body = isVideo(item.type)
        ? '<video controls playsinline preload="metadata" src="' + state.objectUrl + '"></video>'
        : isImage(item.type)
          ? '<img alt="' + esc(item.name) + '" src="' + state.objectUrl + '">'
          : isPdf(item.type)
            ? '<iframe title="' + esc(item.name) + '" src="' + state.objectUrl + '"></iframe>'
            : '<p>Formato no compatible para vista previa.</p>';
      const modal = $("usbMediaViewer");
      modal.innerHTML = '<div class="usb-media-viewer-card"><header><strong>' + esc(item.name) + '</strong><button type="button" class="btn light small" data-usb-close>Cerrar</button></header><div class="usb-media-viewer-body">' + body + '</div><p>Reproducción local desde el USB/SSD. No se subió ningún archivo.</p></div>';
      modal.hidden = false;
      modal.querySelector("[data-usb-close]").addEventListener("click", closeViewer);
      modal.addEventListener("click", e => { if (e.target === modal) closeViewer(); }, { once: true });
    } catch (error) { status(error.message || "No se pudo abrir el archivo.", "error"); }
  }
  function closeViewer() {
    const modal = $("usbMediaViewer");
    if (modal) { modal.hidden = true; modal.innerHTML = ""; }
    if (state.objectUrl) { URL.revokeObjectURL(state.objectUrl); state.objectUrl = null; }
  }
  function renderRecordPanel(record, onChange) {
    state.record = record; state.onChange = onChange;
    const host = $("usbMediaRecordPanel");
    if (!host) return;
    const linked = Array.isArray(record.mediaFiles) ? record.mediaFiles : [];
    const availability = item => {
      const exact = state.files.get(item.path);
      if (exact && sameFileIdentity(exact,item)) return "Disponible";
      const matches = [...state.files.values()].filter(file => sameFileIdentity(file,item));
      if (matches.length === 1) return "Disponible por coincidencia verificada";
      if (matches.length > 1) return "Coincidencia ambigua";
      return exact ? "Archivo modificado" : "No encontrado";
    };
    host.innerHTML = '<section class="usb-record-media"><div class="usb-record-media-head"><div><h4>Material multimedia asociado</h4><p>Los archivos permanecen en el USB/SSD. TORITO guarda solamente sus referencias.</p></div><span>' + linked.length + ' archivos</span></div>' +
      (linked.length ? '<ul>' + linked.map((item,index) => '<li><span><strong>' + esc(item.name) + '</strong><small>' + esc(item.path) + '</small><em class="usb-media-link-state" data-state="' + (availability(item).startsWith("Disponible") ? "ok" : "warn") + '">' + availability(item) + '</em></span><button type="button" class="btn light small" data-usb-linked-open="' + index + '">Abrir</button><button type="button" class="btn light small" data-usb-relink="' + index + '">Reemplazar vínculo</button><button type="button" class="btn danger small" data-usb-unlink="' + index + '">Desvincular</button></li>').join("") + '</ul>' : '<p class="usb-media-empty">Todavía no vinculaste archivos a este ejercicio.</p>') +
      '<p class="usb-record-media-help">1. Conectá el USB/SSD o seleccioná sus archivos arriba. 2. Elegí un archivo de la lista. 3. Vinculalo con este ejercicio.</p><button type="button" class="btn primary small" id="usbAttachSelected" ' + (state.selected && state.files.has(state.selected) ? "" : "disabled") + '>Vincular archivo seleccionado</button></section>';
    host.querySelector("#usbAttachSelected")?.addEventListener("click", async () => {
      const item = state.files.get(state.selected); if (!item || !state.onChange) return;
      const next = { ...state.record, mediaFiles: [...linked.filter(x => x.path !== item.path), { path:item.path, name:item.name, type:item.type, size:item.size, lastModified:item.lastModified, source:item.source || "usb" }] };
      await state.onChange(next);
    });
    host.querySelectorAll("[data-usb-unlink]").forEach(button => button.addEventListener("click", async () => {
      const index = Number(button.dataset.usbUnlink);
      const next = { ...state.record, mediaFiles: linked.filter((_,i) => i !== index) };
      if (state.onChange) await state.onChange(next);
    }));
    host.querySelectorAll("[data-usb-relink]").forEach(button => button.addEventListener("click", async () => {
      try {
        const index = Number(button.dataset.usbRelink), previous = linked[index], selected = state.files.get(state.selected);
        if (!previous) throw new Error("La referencia que querés reemplazar ya no existe.");
        if (!selected) throw new Error("Primero seleccioná en la lista el archivo nuevo del USB/SSD.");
        if (!(Number(previous.size) > 0) || Number(selected.size) !== Number(previous.size)) throw new Error("El tamaño no coincide con el archivo vinculado. No se modificó la referencia.");
        const file = await getFile(selected);
        if (!file || !sameFileIdentity({name:file.name,size:file.size,lastModified:file.lastModified},selected)) throw new Error("No se pudo verificar el archivo seleccionado. Actualizá el USB/SSD y volvé a intentarlo.");
        const exacta = selected.name === previous.name && ((!Number(selected.lastModified) && !Number(previous.lastModified)) || Number(selected.lastModified) === Number(previous.lastModified));
        if (!exacta && !confirm("El nombre o la fecha de modificación es diferente. El tamaño coincide, pero TORITO no puede comprobar que el contenido sea idéntico.\n\n¿Confirmás que seleccionaste el archivo correcto y querés reemplazar esta referencia?")) return;
        if (linked.some((item,i) => i !== index && item.path === selected.path)) throw new Error("Ese archivo ya está vinculado a esta ficha.");
        const next = {...state.record,mediaFiles:linked.map((item,i)=>i===index?{path:selected.path,name:selected.name,type:selected.type,size:selected.size,lastModified:selected.lastModified,source:selected.source||"usb"}:item)};
        const saved = await state.onChange?.(next);
        if (saved === false) throw new Error("No se pudo guardar el nuevo vínculo. La referencia anterior se conserva.");
        status("Referencia multimedia actualizada. El archivo original permanece en el USB/SSD.", "ok");
      } catch (error) { status(error.message || "No se pudo reemplazar el vínculo.", "error"); }
    }));
    host.querySelectorAll("[data-usb-linked-open]").forEach(button => button.addEventListener("click", () => {
      const item = linked[Number(button.dataset.usbLinkedOpen)];
      if (item) openLinkedFile(item);
    }));
  }
  function injectStyles() {
    if ($("toritoUsbMediaStyles")) return;
    const style = document.createElement("style"); style.id = "toritoUsbMediaStyles";
    style.textContent = '.usb-media-manager{margin:16px 0;padding:16px;border:1px solid #e4e7eb;border-radius:13px;background:#fafbfc}.usb-media-manager h3{margin:0 0 5px}.usb-media-manager p{margin:0 0 12px;color:#707782;font-size:12px;line-height:1.5}.usb-media-toolbar{display:flex;gap:8px;flex-wrap:wrap}.usb-media-status{margin:10px 0!important;padding:8px 10px;border-radius:7px;background:#f0f2f5}.usb-media-status[data-state=ok]{color:#176b38;background:#eaf7ef}.usb-media-status[data-state=warn]{color:#805600;background:#fff7df}.usb-media-status[data-state=error]{color:#a12626;background:#fff0f0}.usb-media-list{display:grid;gap:7px;margin-top:12px}.usb-media-item{display:flex;align-items:center;gap:8px;padding:9px;border:1px solid #e7e9ed;border-radius:9px;background:#fff}.usb-media-select{display:flex;align-items:center;gap:9px;min-width:0;flex:1;border:0;background:transparent;text-align:left;cursor:pointer}.usb-media-select[aria-pressed=true]{color:#a94c10}.usb-media-icon{display:grid;place-items:center;width:34px;height:34px;flex:0 0 34px;border-radius:8px;background:#fff0e6;color:#c35a12;font-size:11px;font-weight:900}.usb-media-name{display:grid;min-width:0;gap:3px}.usb-media-name strong,.usb-record-media li strong{overflow-wrap:anywhere;font-size:12px}.usb-media-name small,.usb-record-media li small{overflow-wrap:anywhere;color:#7b818b;font-size:10px}.usb-media-kind{color:#7b818b;font-size:10px}.usb-media-empty{padding:12px;border:1px dashed #d9dfe5;border-radius:8px;color:#777;font-size:11px}.usb-record-media{margin-top:15px;padding:14px;border:1px solid #e2e6eb;border-radius:10px;background:#fbfcfd}.usb-record-media-head{display:flex;justify-content:space-between;gap:10px}.usb-record-media h4{margin:0 0 5px;font-size:13px}.usb-record-media p{color:#727985;font-size:11px;line-height:1.5}.usb-record-media-head>span{white-space:nowrap;color:#a94c10;font-size:10px;font-weight:800}.usb-record-media ul{display:grid;gap:7px;padding:0;list-style:none}.usb-record-media li{display:flex;align-items:center;gap:7px;flex-wrap:wrap;padding:9px;border:1px solid #e8ebef;border-radius:8px;background:#fff}.usb-record-media li>span{display:grid;gap:3px;min-width:0;flex:1}.usb-media-link-state{font-size:10px;font-style:normal;color:#9a6410}.usb-media-link-state[data-state=ok]{color:#187344}.usb-record-media-help{margin-top:12px!important}.usb-media-viewer{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:18px;background:#111c}.usb-media-viewer[hidden]{display:none}.usb-media-viewer-card{display:flex;flex-direction:column;width:min(100%,1000px);max-height:92vh;padding:14px;border-radius:13px;background:#fff}.usb-media-viewer-card header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding-bottom:10px}.usb-media-viewer-card header strong{overflow-wrap:anywhere}.usb-media-viewer-body{display:grid;place-items:center;min-height:120px;overflow:auto;background:#111;border-radius:8px}.usb-media-viewer-body video,.usb-media-viewer-body img{display:block;max-width:100%;max-height:72vh}.usb-media-viewer-body iframe{width:100%;height:72vh;border:0;background:#fff}.usb-media-viewer-card>p{margin:9px 0 0;color:#777;font-size:10px}@media(max-width:600px){.usb-media-item{align-items:flex-start}.usb-media-kind{display:none}.usb-record-media li .btn{font-size:10px;padding:6px}.usb-media-viewer{padding:8px}}';
    document.head.appendChild(style);
  }
  function auditLibraryLinks() {
    const bridge = window.TORITO_BIBLIOTECA_BACKUP;
    if (!bridge || typeof bridge.exportRecords !== "function") {
      status("La biblioteca todavía se está inicializando. Volvé a intentar en unos segundos.", "warn");
      return;
    }
    const records = bridge.exportRecords();
    const report = { total: 0, available: 0, missing: [], ambiguous: [], changed: [] };
    records.forEach(record => {
      (Array.isArray(record.mediaFiles) ? record.mediaFiles : []).forEach(link => {
        report.total++;
        const exact = state.files.get(link.path);
        if (exact && sameFileIdentity(exact,link)) { report.available++; return; }
        const matches = [...state.files.values()].filter(file => sameFileIdentity(file,link));
        if (matches.length === 1) report.available++;
        else if (matches.length > 1) report.ambiguous.push(record.nombre + ": " + link.name);
        else if (exact) report.changed.push(record.nombre + ": " + link.name + " (ruta existente, archivo modificado)");
        else report.missing.push(record.nombre + ": " + link.name);
      });
    });
    const details = [];
    if (report.missing.length) details.push("Faltan: " + report.missing.slice(0, 3).join(" · "));
    if (report.changed.length) details.push("Archivos modificados: " + report.changed.slice(0, 3).join(" · "));
    if (report.ambiguous.length) details.push("Ambiguos: " + report.ambiguous.slice(0, 3).join(" · "));
    const clean = report.missing.length === 0 && report.ambiguous.length === 0 && report.changed.length === 0;
    status("Revisión de vínculos: " + report.available + "/" + report.total + " disponibles. " +
      (clean ? "No se detectaron referencias rotas." : details.join(" | ")),
      clean ? "ok" : "warn");
  }
  function downloadJson(data, filename) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  function exportLibraryBackup() {
    const bridge = window.TORITO_BIBLIOTECA_BACKUP;
    if (!bridge || typeof bridge.exportRecords !== "function") { status("La biblioteca todavía se está inicializando. Volvé a intentar en unos segundos.", "warn"); return; }
    try {
      const records = bridge.exportRecords();
      const conflicts = typeof bridge.exportConflicts === "function" ? bridge.exportConflicts() : {};
      const conflictCount = conflicts && typeof conflicts === "object" ? Object.keys(conflicts).length : 0;
      const backup = { format: "TORITO_LIBRARY_BACKUP", version: 1, exportedAt: new Date().toISOString(), recordCount: records.length, conflictCount, includesConflictSnapshots: conflictCount > 0, includesMediaBinary: false, note: "Incluye ejercicios, referencias a archivos y, si existen, ambas versiones de los conflictos locales. Las copias de conflicto se restauran solo en este dispositivo y nunca se envían automáticamente a la nube. Los videos, imágenes y PDF originales permanecen en el USB/SSD.", records, conflicts };
      const date = new Date().toISOString().slice(0, 10);
      downloadJson(backup, "TORITO_Biblioteca_Respaldo_" + date + ".json");
      status("Respaldo preparado: " + records.length + " ejercicios. Guardá el JSON dentro de TORITO_MULTIMEDIA/07_RESPALDOS en tu USB/SSD. Los archivos multimedia no están incluidos.", "ok");
    } catch (error) { status(error.message || "No se pudo crear el respaldo.", "error"); }
  }
  async function importLibraryBackup(file) {
    if (file.size > 25 * 1024 * 1024) { status("El respaldo supera 25 MB. No se importó.", "error"); return; }
    const bridge = window.TORITO_BIBLIOTECA_BACKUP;
    if (!bridge || typeof bridge.importRecords !== "function") { status("La biblioteca todavía se está inicializando. Volvé a intentar en unos segundos.", "warn"); return; }
    try {
      const backup = JSON.parse(await file.text());
      if (!backup || backup.format !== "TORITO_LIBRARY_BACKUP" || backup.version !== 1 || !Array.isArray(backup.records)) throw new Error("El archivo no es un respaldo compatible de la biblioteca TORITO.");
      if (backup.records.length > 2000) throw new Error("El respaldo contiene más de 2.000 ejercicios.");
      const conflictCount = backup.conflicts && typeof backup.conflicts === "object" && !Array.isArray(backup.conflicts) ? Object.keys(backup.conflicts).length : 0;
      if (conflictCount > 2000) throw new Error("El respaldo contiene más de 2.000 conflictos.");
      const proceed = window.confirm("El respaldo contiene " + backup.records.length + " ejercicios y " + conflictCount + " conflictos guardados. Se agregarán solamente ejercicios y conflictos que no existan en este dispositivo; nada actual se sobrescribirá ni eliminará. Las versiones de conflicto se recuperan localmente y no se sincronizan hasta que elijas resolverlas. Los archivos multimedia originales no están dentro del JSON: vas a necesitar el USB/SSD. ¿Continuar?");
      if (!proceed) return;
      status("Importando ejercicios y copias de recuperación…", "warn");
      const result = await bridge.importRecords(backup.records);
      const conflictsResult = conflictCount && typeof bridge.importConflicts === "function" ? bridge.importConflicts(backup.conflicts) : { imported: 0, existing: 0, invalid: 0 };
      status("Importación terminada · ejercicios agregados: " + result.imported + " · duplicados: " + result.duplicates + " · pendientes de nube: " + result.pending + " · inválidos: " + result.failed + " · conflictos recuperados: " + conflictsResult.imported + " · conflictos ya existentes: " + conflictsResult.existing + " · conflictos inválidos: " + conflictsResult.invalid + ". No se sobrescribieron datos existentes.", result.failed || result.pending || conflictsResult.invalid ? "warn" : "ok");
    } catch (error) { status(error.message || "No se pudo importar el respaldo.", "error"); }
  }
  function init() {
    const host = $("usbMediaManager"); if (!host) return;
    injectStyles();
    host.innerHTML = '<section class="usb-media-manager"><h3>Almacenamiento multimedia USB/SSD</h3><p>Conectá el almacenamiento para explorar videos, imágenes y PDF. TORITO no sube ni copia estos archivos a Firebase.</p><div class="usb-media-toolbar"><button type="button" class="btn primary" id="usbConnect">Conectar carpeta USB/SSD</button><button type="button" class="btn light" id="usbChooseFiles">Elegir archivos desde Archivos</button><button type="button" class="btn light" id="usbRefresh">Actualizar lista</button><button type="button" class="btn light" id="usbPrepareFolders">Preparar carpetas</button><button type="button" class="btn light" id="usbAuditLinks">Revisar vínculos</button><button type="button" class="btn light" id="usbExportBackup">Exportar respaldo JSON</button><button type="button" class="btn light" id="usbImportBackup">Importar respaldo JSON</button></div><input id="usbBackupFile" type="file" accept="application/json,.json" hidden><p class="usb-media-status" id="usbMediaStatus" data-state="warn">Todavía no hay un USB/SSD conectado.</p><div class="usb-media-list" id="usbMediaFilesList"></div><input id="usbMediaFiles" type="file" multiple accept="video/*,image/*,application/pdf" hidden></section><div class="usb-media-viewer" id="usbMediaViewer" hidden></div>';
    $("usbConnect").addEventListener("click", connectFolder);
    $("usbChooseFiles").addEventListener("click", chooseFiles);
    $("usbRefresh").addEventListener("click", refresh);
    $("usbPrepareFolders").addEventListener("click", prepareFolderStructure);
    $("usbAuditLinks").addEventListener("click", auditLibraryLinks);
    $("usbExportBackup").addEventListener("click", exportLibraryBackup);
    $("usbImportBackup").addEventListener("click", () => $("usbBackupFile").click());
    $("usbBackupFile").addEventListener("change", async event => {
      const file = event.target.files && event.target.files[0];
      event.target.value = "";
      if (file) await importLibraryBackup(file);
    });
    $("usbMediaFiles").addEventListener("change", event => {
      const selected = Array.from(event.target.files || []);
      acceptFiles(selected);
      const resolver = state.pendingPickerResolve;
      if (resolver) {
        state.pendingPickerResolve = null;
        const file = selected.find(item => /^video\//i.test(item.type || "") || /\.(mp4|m4v|mov|webm|ogv|avi|mkv)$/i.test(item.name)) || null;
        if (!file) resolver(null);
        else {
          const entry = [...state.files.values()].find(item => state.mobileFiles.get(item.path) === file);
          resolver(entry ? { file, reference: { path:entry.path, name:entry.name, type:entry.type, size:entry.size, lastModified:entry.lastModified, source:"selection" } } : null);
        }
      }
      event.target.value = "";
      event.target.accept = "video/*,image/*,application/pdf";
    });
    $("usbMediaFiles").addEventListener("cancel", () => {
      const resolver = state.pendingPickerResolve;
      state.pendingPickerResolve = null;
      if (resolver) resolver(null);
      $("usbMediaFiles").accept = "video/*,image/*,application/pdf";
    });
    $("usbMediaFilesList").addEventListener("click", async event => {
      const select = event.target.closest("[data-usb-select]"); const play = event.target.closest("[data-usb-play]"); const use = event.target.closest("[data-usb-use]"); const cancelPick = event.target.closest("[data-usb-cancel-pick]");
      if (cancelPick && state.pendingPickerResolve) { const resolve = state.pendingPickerResolve; state.pendingPickerResolve = null; resolve(null); status("Selección cancelada.", "info"); renderFiles(); return; }
      if (select) { state.selected = select.dataset.usbSelect; renderFiles(); if (state.record) renderRecordPanel(state.record, state.onChange); }
      if (play) openFile(play.dataset.usbPlay);
      if (use && state.pendingPickerResolve) {
        const item = state.files.get(use.dataset.usbUse), resolve = state.pendingPickerResolve;
        try {
          if (!item || !isVideo(item.type)) throw new Error("El archivo seleccionado ya no está disponible como video.");
          const file = await getFile(item);
          if (!file) throw new Error("No se pudo leer el video. Reconectá el USB/SSD y volvé a intentar.");
          if (!sameFileIdentity({ name:file.name, size:file.size, lastModified:file.lastModified }, item)) {
            throw new Error("El archivo cambió desde la última actualización de la lista. Actualizá el USB/SSD y volvé a seleccionarlo.");
          }
          state.pendingPickerResolve = null;
          resolve({ file, reference: { path:item.path, name:item.name, type:item.type, size:item.size, lastModified:item.lastModified, source:item.source || "usb" } });
          status("Video seleccionado para Vídeo análisis. El archivo sigue en el USB/SSD.", "ok");
          renderFiles();
        } catch (error) { status(error.message || "No se pudo seleccionar el video.", "error"); }
      }
    });
    readRoot().then(async root => {
      if (!root) return;
      state.root = root;
      if (await permission(root, false, "read")) refresh();
      else status("Hay una carpeta USB/SSD guardada. Reconectala y autorizá el acceso para explorarla.", "warn");
    });
    renderFiles();
  }
  window.TORITO_USB_MEDIA = { init, refresh, renderRecordPanel, openFile, closeViewer, prepareFolderStructure, auditLibraryLinks, pickVideoFile, resolveLinkedFile };
  document.addEventListener("DOMContentLoaded", init, { once: true });
})();
