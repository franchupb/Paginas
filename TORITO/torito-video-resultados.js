/**
 * TORITO · contrato unificado de resultados de vídeo análisis.
 * Firestore guarda metadatos y referencias; los artefactos pesados permanecen locales/USB.
 */
export const VIDEO_ANALYSIS_SCHEMA_VERSION = 1;
export const VIDEO_ANALYSIS_COLLECTION = "torito_video_analisis";

const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const safeText = (value, max = 240) => String(value ?? "").trim().slice(0, max);

export function normalizeVideoAnalysisV1({ stats, video, category, engineVersion, createdAt = new Date().toISOString(), artifacts = {} }) {
  if (!isObject(stats) || stats.schema_version !== 1) throw new Error("stats.json no cumple el esquema Pitch Replay v1.");
  if (!isObject(stats.source) || !isObject(stats.metrics) || !isObject(stats.tracking) || !Array.isArray(stats.limitations)) {
    throw new Error("stats.json tiene una estructura incompleta.");
  }
  const videoId = safeText(video?.id || stats.source.video_id, 180);
  const division = safeText(category || video?.categoria || stats.source.category, 40);
  if (!videoId || !division) throw new Error("El resultado debe quedar vinculado a un video y categoría.");
  const metrics = Object.entries(stats.metrics).filter(([, value]) =>
    typeof value === "number" && Number.isFinite(value)
  ).map(([key, value]) => ({ key: safeText(key, 120), value, provenance: "engine_output", classification: "unclassified_engine_output", verified: false }));
  return {
    schemaVersion: VIDEO_ANALYSIS_SCHEMA_VERSION,
    video_id: videoId,
    category: division,
    match_date: safeText(video?.fecha || video?.fechaPartido || "", 40) || null,
    created_at: safeText(createdAt, 40),
    engine: "pitch-replay",
    engine_version: safeText(engineVersion || stats.source.engine || "no-informada", 80),
    stats_schema_version: stats.schema_version,
    calibration: isObject(stats.calibration) ? { format_version: stats.calibration.format_version ?? null, fps: Number.isFinite(stats.calibration.fps) ? stats.calibration.fps : null, pitch_length: Number.isFinite(stats.calibration.pitch_length) ? stats.calibration.pitch_length : null, pitch_width: Number.isFinite(stats.calibration.pitch_width) ? stats.calibration.pitch_width : null, keyframe_count: Array.isArray(stats.calibration.keyframes) ? stats.calibration.keyframes.length : null } : {},
    tracking_summary: isObject(stats.tracking) ? stats.tracking : {},
    metrics,
    metric_policy: "Solo valores numéricos entregados por el motor. Se conservan como salida del motor no verificada independientemente; su carácter real o estimado solo se clasifica si el motor lo declara explícitamente.",
    identity_policy: "Las asociaciones de jugadoras requieren selección manual por ID de Firestore y no atribuyen métricas individuales automáticamente.",
    analysis_modules: {
      tracking: "engine_data",
      identity: "manual_link_required",
      physical: "engine_metrics_only",
      heatmaps: "requires_valid_calibration_and_positions",
      tactical: "requires_review",
      collective: "estimated_only_when_engine_supplies",
      overlays: artifacts.replay?.available ? "replay_available" : "not_available",
      reports: artifacts.report?.available ? "report_available" : "not_generated"
    },
    limitations: stats.limitations.map(x => safeText(x, 500)).filter(Boolean),
    artifacts: Object.fromEntries(["source", "tracking", "replay", "stats", "report"].map(name => {
      const item = artifacts[name] || {};
      return [name, {
        available: item.available === true,
        storage: item.available === true ? (item.storage || "local") : "unavailable",
        relative_path: safeText(item.relativePath, 500) || null,
        mime_type: safeText(item.mimeType, 100) || null,
        size_bytes: Number.isFinite(item.size) && item.size >= 0 ? item.size : null,
        sha256: safeText(item.sha256, 64) || null
      }];
    }))
  };
}

export function buildVideoAnalysisManifest({ analysisId, metadata, files }) {
  if (!safeText(analysisId, 180) || !isObject(metadata) || !Array.isArray(files)) throw new Error("Paquete de análisis incompleto.");
  const id = safeText(analysisId, 180);
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error("El identificador del análisis no es válido.");
  const paths = files.map(file => safeText(file.path, 500));
  if (new Set(paths).size !== paths.length) throw new Error("El paquete contiene rutas duplicadas.");
  if (files.some(file => {
    const path = safeText(file.path, 500);
    const parts = path.split("/");
    return !path.startsWith("analisis/" + id + "/") ||
      parts.some(part => !part || part === "." || part === "..") ||
      parts.length !== 3 ||
      !/^[a-f0-9]{64}$/i.test(safeText(file.sha256, 64)) ||
      !Number.isSafeInteger(Number(file.size)) || Number(file.size) < 0;
  })) throw new Error("El paquete contiene rutas, checksums o tamaños inválidos.");
  if (!safeText(metadata.video_id, 180) || !safeText(metadata.category, 40)) throw new Error("El manifiesto debe identificar video y categoría.");
  return {
    format: "TORITO_VIDEO_ANALYSIS_PACKAGE",
    schema_version: VIDEO_ANALYSIS_SCHEMA_VERSION,
    analysis_id: analysisId,
    video_id: metadata.video_id,
    category: metadata.category,
    created_at: metadata.created_at,
    engine_version: metadata.engine_version,
    files: files.map(file => ({
      path: safeText(file.path, 500),
      size_bytes: Number(file.size) || 0,
      sha256: safeText(file.sha256, 64)
    }))
  };
}

export async function sha256Hex(blob) {
  if (!globalThis.crypto?.subtle) throw new Error("Este navegador no ofrece SHA-256 seguro; no se exportará un paquete sin verificar.");
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, "0")).join("");
}

export async function writePackageToDirectory({ directory, analysisId, metadata, artifacts }) {
  if (!directory?.getDirectoryHandle) throw new Error("El navegador no permite escribir carpetas USB/SSD desde esta página.");
  const entries = Object.entries(artifacts).filter(([, blob]) => blob instanceof Blob && blob.size > 0);
  if (!entries.some(([name]) => name === "source")) throw new Error("Falta el video original; el paquete no se exportó.");
  const files = [];
  for (const [name, blob] of entries) {
    const originalName = name === "source" ? (metadata.artifacts?.source?.relative_path || "origen") : null;
    const filename = name === "source" ? String(originalName).split(/[\\/]/).pop().replace(/[^a-zA-Z0-9._-]/g, "_") :
      ({ tracking: "tracking.zip", replay: "replay.mp4", stats: "stats.json", report: "informe.txt" })[name] || name;
    const path = "analisis/" + analysisId + "/" + filename;
    const parts = path.split("/");
    let folder = directory;
    for (const part of parts.slice(0, -1)) folder = await folder.getDirectoryHandle(part, { create: true });
    const handle = await folder.getFileHandle(parts.at(-1), { create: true });
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    files.push({ path, size: blob.size, sha256: await sha256Hex(blob) });
  }
  const manifest = buildVideoAnalysisManifest({ analysisId, metadata, files });
  const root = await directory.getDirectoryHandle("analisis/" + analysisId);
  const handle = await root.getFileHandle("manifest.json", { create: true });
  const writable = await handle.createWritable();
  await writable.write(new Blob([JSON.stringify(manifest, null, 2)], { type: "application/json" }));
  await writable.close();
  const audit = await verifyPackageDirectory(directory);
  if (!audit.some(item => item.analysisId === analysisId && item.ok)) throw new Error("El paquete se escribió, pero la verificación de integridad no fue satisfactoria.");
  return { manifest, fileCount: files.length, integrityVerified: true };
}

export async function verifyPackageDirectory(directory) {
  const root = await directory.getDirectoryHandle("analisis");
  const reports = [];
  for await (const [analysisId, handle] of root.entries()) {
    if (handle.kind !== "directory") continue;
    try {
      const manifestFile = await (await handle.getFileHandle("manifest.json")).getFile();
      const manifest = JSON.parse(await manifestFile.text());
      if (manifest.format !== "TORITO_VIDEO_ANALYSIS_PACKAGE" || manifest.schema_version !== VIDEO_ANALYSIS_SCHEMA_VERSION) throw new Error("Formato o versión no compatible.");
      const checks = [];
      for (const entry of manifest.files || []) {
        if (!String(entry.path).startsWith("analisis/" + analysisId + "/") || String(entry.path).split("/").some(part => !part || part === "." || part === "..")) throw new Error("Ruta de archivo fuera del paquete.");
        const parts = String(entry.path).split("/");
        let folder = directory;
        for (const part of parts.slice(0, -1)) folder = await folder.getDirectoryHandle(part);
        const file = await (await folder.getFileHandle(parts.at(-1))).getFile();
        const hash = await sha256Hex(file);
        checks.push({ path: entry.path, ok: file.size === entry.size_bytes && hash === entry.sha256 });
      }
      reports.push({ analysisId, ok: checks.length > 0 && checks.every(x => x.ok), checks, manifest });
    } catch (error) {
      reports.push({ analysisId, ok: false, error: safeText(error?.message || error, 300), checks: [] });
    }
  }
  return reports;
}


/**
 * Valida el manifiesto antes de leer o importar cualquier artefacto.
 * No acepta rutas absolutas, traversal, carpetas anidadas arbitrarias ni duplicados.
 */
export function validateVideoAnalysisManifest(manifest, expectedAnalysisId) {
  if (!isObject(manifest) || manifest.format !== "TORITO_VIDEO_ANALYSIS_PACKAGE" ||
      manifest.schema_version !== VIDEO_ANALYSIS_SCHEMA_VERSION) {
    throw new Error("Formato o versión de paquete no compatible.");
  }
  const analysisId = safeText(manifest.analysis_id, 180);
  if (!/^[a-zA-Z0-9_-]+$/.test(analysisId) || analysisId !== safeText(expectedAnalysisId, 180)) {
    throw new Error("El ID del manifiesto no coincide con la carpeta del paquete.");
  }
  if (!safeText(manifest.video_id, 180) || !safeText(manifest.category, 40) ||
      !Array.isArray(manifest.files) || manifest.files.length === 0) {
    throw new Error("El manifiesto no contiene vínculo de video, categoría o archivos.");
  }
  const seen = new Set();
  for (const entry of manifest.files) {
    if (!isObject(entry)) throw new Error("Entrada de archivo inválida.");
    const path = safeText(entry.path, 500);
    const parts = path.split("/");
    if (parts.length !== 3 || parts[0] !== "analisis" || parts[1] !== analysisId ||
        parts.some(part => !part || part === "." || part === ".." || part.includes(":") || part.includes("\\\\"))) {
      throw new Error("Ruta de archivo fuera del paquete.");
    }
    if (seen.has(path)) throw new Error("El paquete contiene rutas duplicadas.");
    seen.add(path);
    if (!Number.isSafeInteger(entry.size_bytes) || entry.size_bytes < 0 ||
        !/^[a-f0-9]{64}$/i.test(safeText(entry.sha256, 64))) {
      throw new Error("El paquete contiene checksums o tamaños inválidos.");
    }
  }
  if (!manifest.files.some(entry => entry.path === "analisis/" + analysisId + "/" + manifest.files.find(x => x.path === entry.path)?.path.split("/").at(-1) && entry.path.endsWith("/stats.json"))) {
    throw new Error("El paquete no contiene stats.json.");
  }
  return manifest;
}

/**
 * Importa de forma no destructiva un paquete seleccionado por el usuario.
 * La identidad estable es analysis_id, no la letra o etiqueta de la unidad.
 * knownAnalysisIds evita duplicar fichas; la escritura en Firestore queda a cargo
 * del flujo autenticado de la página y nunca se hace desde esta función.
 */
export async function importVideoAnalysisPackage({ directory, analysisId, knownAnalysisIds = [] }) {
  if (!directory?.getDirectoryHandle) throw new Error("Seleccioná una carpeta USB/SSD compatible.");
  if (!/^[a-zA-Z0-9_-]{1,180}$/.test(String(analysisId || ""))) throw new Error("ID de análisis inválido.");
  const analysisRoot = await directory.getDirectoryHandle("analisis");
  const packageRoot = await analysisRoot.getDirectoryHandle(String(analysisId));
  const manifestFile = await (await packageRoot.getFileHandle("manifest.json")).getFile();
  const manifest = validateVideoAnalysisManifest(JSON.parse(await manifestFile.text()), analysisId);
  const known = new Set((knownAnalysisIds || []).map(value => safeText(value, 180)));
  const duplicate = known.has(manifest.analysis_id);
  const files = {};
  const checks = [];
  const missingFiles = [];
  for (const entry of manifest.files) {
    try {
      const file = await (await packageRoot.getFileHandle(entry.path.split("/").at(-1))).getFile();
      const matches = file.size === entry.size_bytes && (await sha256Hex(file)) === entry.sha256;
      checks.push({ path: entry.path, ok: matches });
      if (!matches) throw new Error("El tamaño o SHA-256 no coincide: " + entry.path);
      files[entry.path.split("/").at(-1)] = file;
    } catch (error) {
      if (error?.name === "NotFoundError") {
        missingFiles.push(entry.path);
        checks.push({ path: entry.path, ok: false, missing: true });
      } else {
        throw error;
      }
    }
  }
  if (missingFiles.length) {
    return { status: "incomplete", analysisId: manifest.analysis_id, manifest, files: {}, checks, missingFiles, duplicate };
  }
  if (duplicate) {
    return { status: "duplicate", analysisId: manifest.analysis_id, manifest, files: {}, checks, missingFiles: [], duplicate: true };
  }
  return { status: "ready", analysisId: manifest.analysis_id, manifest, files, checks, missingFiles: [], duplicate: false, integrityVerified: true };
}

/** Devuelve la ficha y la ruta relativa que permite volver a vincular otra unidad. */
export function restoreVideoAnalysisExportState(firestoreMetadata, packageAudit = []) {
  const analysisId = safeText(firestoreMetadata?.analysis_id || firestoreMetadata?.analysisId, 180);
  const local = (packageAudit || []).find(item => item?.analysisId === analysisId);
  return {
    analysisId: analysisId || null,
    exportState: firestoreMetadata?.export_state || firestoreMetadata?.exportState || "unknown",
    exportedAt: firestoreMetadata?.exported_at || firestoreMetadata?.exportedAt || null,
    packageAvailable: local?.ok === true,
    packageIntegrity: local ? (local.ok ? "verified" : "failed") : "not_connected",
    relativeRoot: analysisId ? "analisis/" + analysisId : null,
    relinkRequired: Boolean(analysisId && !local)
  };
}
