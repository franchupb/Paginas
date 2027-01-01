/* TORITO · Catálogo USB real (lectura no destructiva)
 * No crea carpetas, no escribe en el USB y no importa el catálogo a Firestore.
 * Requiere TORITO_USB_GLOBAL conectado mediante File System Access API.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root && root.window === root) root.TORITO_USB_CATALOG = api.createBrowserAdapter(root);
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";
  const CATALOG_PATH = "EJERCICIOS/BASE-DATOS/CATALOGO-MAESTRO-TORITO.json";
  const SOURCE_ROOT = "EJERCICIOS/EJERCICIOS-INDIVIDUALES";
  const norm = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es").trim();
  const arr = value => Array.isArray(value) ? value : value == null ? [] : [value];
  const unique = values => [...new Set(values.map(v => String(v ?? "").trim()).filter(Boolean))];
  function parseCatalog(input) {
    const data = typeof input === "string" ? JSON.parse(input) : input;
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("El catálogo maestro no contiene un objeto JSON.");
    const records = data.Exercises;
    if (!Array.isArray(records)) throw new Error("El catálogo maestro no contiene el arreglo Exercises.");
    if (Number.isFinite(Number(data.TotalRecords)) && Number(data.TotalRecords) !== records.length) {
      throw new Error("TotalRecords no coincide con la cantidad real de ejercicios.");
    }
    const ids = new Set(), slugs = new Set(), errors = [];
    records.forEach((record, index) => {
      if (!record || typeof record !== "object") { errors.push("Registro " + index + " inválido."); return; }
      if (!String(record.RecordID || "").trim()) errors.push("Registro " + index + " sin RecordID.");
      else if (ids.has(record.RecordID)) errors.push("RecordID duplicado: " + record.RecordID);
      else ids.add(record.RecordID);
      if (!String(record.Slug || "").trim()) errors.push("Registro " + index + " sin Slug.");
      const sourceSlug = norm(record.Source) + ":" + norm(record.Slug);
      if (record.Slug && slugs.has(sourceSlug)) errors.push("Slug duplicado: " + sourceSlug);
      if (record.Slug) slugs.add(sourceSlug);
    });
    if (errors.length) throw new Error("Catálogo inválido: " + errors.slice(0, 8).join(" · "));
    return Object.freeze({ metadata: data, records: records.slice(), count: records.length });
  }
  function searchableValues(record) {
    return unique([
      record.RecordID, record.Slug, record.NameOriginal, record.NameSpanish,
      ...arr(record.SpanishAliases), ...arr(record.Aliases),
      ...arr(record.Muscles?.Primary), ...arr(record.Muscles?.Secondary),
      ...arr(record.Muscles), ...arr(record.MovementPatterns),
      ...arr(record.Equipment), ...arr(record.ImplementsNeeded),
      record.Source, record.Difficulty
    ]);
  }
  function searchCatalog(catalog, query, options = {}) {
    const terms = norm(query).split(/\s+/).filter(Boolean);
    if (!terms.length) return catalog.records.slice(0, Math.max(1, Number(options.limit) || 100));
    const fields = record => ({
      name: norm([record.NameSpanish, record.NameOriginal, record.Slug].join(" ")),
      alias: norm([...arr(record.SpanishAliases), ...arr(record.Aliases)].join(" ")),
      muscle: norm([ ...arr(record.Muscles?.Primary), ...arr(record.Muscles?.Secondary), ...arr(record.Muscles) ].join(" ")),
      pattern: norm(arr(record.MovementPatterns).join(" ")),
      equipment: norm([...arr(record.Equipment), ...arr(record.ImplementsNeeded)].join(" "))
    });
    const results = [];
    for (const record of catalog.records) {
      const f = fields(record), haystack = Object.values(f).join(" ");
      if (!terms.every(term => haystack.includes(term))) continue;
      const score = terms.reduce((sum, term) => sum + (f.name.includes(term) ? 8 : 0) + (f.alias.includes(term) ? 5 : 0) + (f.muscle.includes(term) ? 3 : 0) + (f.pattern.includes(term) ? 2 : 0) + (f.equipment.includes(term) ? 2 : 0), 0);
      results.push({ record, score });
    }
    results.sort((a,b) => b.score - a.score || String(a.record.NameSpanish || a.record.NameOriginal).localeCompare(String(b.record.NameSpanish || b.record.NameOriginal), "es"));
    return results.slice(0, Math.max(1, Number(options.limit) || 100)).map(x => x.record);
  }
  function sourceFolder(record) {
    const source = norm(record.Source);
    if (source === "movekit") return "MOVEKIT";
    if (source === "workout-free" || source === "workoutfree" || source === "workout free" || source === "workout free videos") return "WORKOUT-FREE";
    return null;
  }
  function exercisePaths(record) {
    const source = sourceFolder(record);
    if (!source) return { ficha: null, video: null };
    const base = SOURCE_ROOT + "/" + source + "/" + record.Slug;
    return { ficha: base + "/ficha.json", video: source === "WORKOUT-FREE" ? base + "/video.mp4" : null };
  }
  function makeLibraryReference(record) {
    return Object.freeze({
      catalog: "TORITO Exercise Master Catalog",
      catalogVersion: "1.0.0",
      recordId: String(record.RecordID),
      source: String(record.Source || ""),
      slug: String(record.Slug || ""),
      name: String(record.NameSpanish || record.NameOriginal || record.Slug || ""),
      sourceLicense: String(record.SourceLicense || ""),
      sourceAttribution: String(record.SourceAttribution || "")
    });
  }
  function attachReference(libraryRecord, record) {
    if (!libraryRecord || typeof libraryRecord !== "object" || Array.isArray(libraryRecord)) throw new Error("La ficha existente de Biblioteca no es válida.");
    if (!record || !record.RecordID) throw new Error("No se encontró el ejercicio del catálogo.");
    return { ...libraryRecord, catalogReference: makeLibraryReference(record) };
  }
  function mergeBackupNonDestructive(existing, incoming, getId = item => item?.id) {
    if (!Array.isArray(existing) || !Array.isArray(incoming)) throw new Error("La importación requiere arreglos de registros.");
    const seen = new Set(existing.map(getId).filter(Boolean));
    const added = [], duplicates = [], invalid = [];
    for (const item of incoming) {
      const id = getId(item);
      if (!id || typeof item !== "object") { invalid.push(item); continue; }
      if (seen.has(id)) { duplicates.push(id); continue; }
      seen.add(id); added.push(item);
    }
    return { records: existing.concat(added), imported: added.length, duplicates, invalid };
  }
  function detectMissing(catalog, files) {
    const paths = new Set((files || []).map(item => String(item.path || "").replace(/\\/g, "/")));
    const missing = [];
    for (const record of catalog.records) {
      const expected = exercisePaths(record);
      if (!expected.ficha || !paths.has(expected.ficha)) missing.push({ recordId: record.RecordID, path: expected.ficha, kind: "ficha" });
      if (expected.video && !paths.has(expected.video)) missing.push({ recordId: record.RecordID, path: expected.video, kind: "video" });
    }
    return missing;
  }
  function createBrowserAdapter(win) {
    let catalog = null, indexedFiles = [];
    const usb = () => {
      const manager = win.TORITO_USB_GLOBAL;
      if (!manager) throw new Error("El gestor USB global todavía no está disponible.");
      if (!manager.getStatus?.().connected) throw new Error("Conectá el USB/SSD para leer el catálogo.");
      return manager;
    };
    async function scan(options = {}) {
      const manager = usb();
      const listing = await manager.listFiles({ maxDepth: 12, maxFiles: 5000, askPermission: true });
      indexedFiles = listing.files || [];
      const master = indexedFiles.find(item => item.path === CATALOG_PATH);
      if (!master) throw new Error("No se encontró " + CATALOG_PATH + ". No se modificó el USB.");
      catalog = parseCatalog(await (await manager.getFile(CATALOG_PATH)).text());
      return { count: catalog.count, files: indexedFiles.length, truncated: !!listing.truncated, missing: detectMissing(catalog, indexedFiles) };
    }
    function requireCatalog() { if (!catalog) throw new Error("Primero ejecutá la lectura del catálogo USB."); return catalog; }
    async function getFicha(recordOrId) {
      const current = requireCatalog(), record = typeof recordOrId === "string" ? current.records.find(item => item.RecordID === recordOrId) : recordOrId;
      if (!record) throw new Error("No se encontró el ejercicio solicitado.");
      const path = exercisePaths(record).ficha;
      if (!path || !indexedFiles.some(item => item.path === path)) throw new Error("La ficha JSON no está disponible en el USB.");
      return JSON.parse(await (await usb().getFile(path)).text());
    }
    async function getVideo(recordOrId) {
      const current = requireCatalog(), record = typeof recordOrId === "string" ? current.records.find(item => item.RecordID === recordOrId) : recordOrId;
      if (!record) throw new Error("No se encontró el ejercicio solicitado.");
      const path = exercisePaths(record).video;
      if (!path || !indexedFiles.some(item => item.path === path)) throw new Error("Este ejercicio no tiene un video local indexado.");
      return usb().getFile(path);
    }
    return {
      version: 1, catalogPath: CATALOG_PATH, scan,
      getCatalog: () => catalog ? { metadata: catalog.metadata, count: catalog.count } : null,
      search: (query, options) => searchCatalog(requireCatalog(), query, options),
      getRecord: id => requireCatalog().records.find(item => item.RecordID === id) || null,
      getFicha, getVideo, getIndexedFiles: () => indexedFiles.slice(),
      getMissing: () => catalog ? detectMissing(catalog, indexedFiles) : [],
      makeLibraryReference,
      linkToLibrary: recordOrId => {
        const record = typeof recordOrId === "string" ? requireCatalog().records.find(item => item.RecordID === recordOrId) : recordOrId;
        if (!record) throw new Error("No se encontró el ejercicio del catálogo.");
        return makeLibraryReference(record);
      },
      attachReference: (libraryRecord, recordOrId) => {
        const reference = typeof recordOrId === "string" ? (requireCatalog().records.find(item => item.RecordID === recordOrId)) : recordOrId;
        return attachReference(libraryRecord, reference);
      }
    };
  }
  return { parseCatalog, searchCatalog, exercisePaths, makeLibraryReference, attachReference, mergeBackupNonDestructive, detectMissing, createBrowserAdapter, CATALOG_PATH };
});
