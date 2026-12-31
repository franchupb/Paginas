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
  const paths = files.map(file => safeText(file.path, 500));
  if (new Set(paths).size !== paths.length) throw new Error("El paquete contiene rutas duplicadas.");
  if (files.some(file => !/^[a-f0-9]{64}$/i.test(safeText(file.sha256, 64)) || !Number.isFinite(Number(file.size)) || Number(file.size) < 0)) throw new Error("El paquete contiene checksums o tamaños inválidos.");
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
