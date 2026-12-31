import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeVideoAnalysisV1,
  buildVideoAnalysisManifest,
  validateVideoAnalysisManifest,
  importVideoAnalysisPackage,
  restoreVideoAnalysisExportState,
  sha256Hex,
  VIDEO_ANALYSIS_SCHEMA_VERSION
} from "../torito-video-resultados.js";

const stats = {
  schema_version: 1,
  source: { video_id: "match-01", category: "Primera", engine: "pitch-replay" },
  calibration: { format_version: 1 },
  metrics: { total_distance: 1234.5, estimated_speed: 4.2, ignored: "not numeric" },
  tracking: { frames: 120 },
  limitations: ["La posesión es estimada."],
  raw_engine_stats: { untouched: true }
};

test("normaliza resultados sin inventar métricas ni atribuciones individuales", () => {
  const result = normalizeVideoAnalysisV1({
    stats, video: { id: "match-01", fecha: "2026-12-30" },
    category: "Primera", engineVersion: "pitch-replay-local"
  });
  assert.equal(result.schemaVersion, VIDEO_ANALYSIS_SCHEMA_VERSION);
  assert.equal(result.video_id, "match-01");
  assert.equal(result.metrics.length, 2);
  assert.ok(result.metrics.every(metric => metric.provenance === "engine_output" && metric.classification === "unclassified_engine_output" && metric.verified === false));
  assert.match(result.identity_policy, /manual/);
  assert.equal(result.analysis_modules.heatmaps, "requires_valid_calibration_and_positions");
});

test("acepta el vínculo de video desde stats.source y rechaza vínculos/categorías ausentes y esquemas desconocidos", () => {
  // El ID del video puede llegar desde la ficha original o desde stats.source.video_id.
  const fromEngineSource = normalizeVideoAnalysisV1({ stats, category: "Primera" });
  assert.equal(fromEngineSource.video_id, "match-01");

  const statsWithoutVideo = { ...stats, source: { category: "Primera", engine: "pitch-replay" } };
  assert.throws(() => normalizeVideoAnalysisV1({ stats: statsWithoutVideo, category: "Primera" }), /video/);
  const statsWithoutCategory = { ...stats, source: { video_id: "match-01", engine: "pitch-replay" } };
  assert.throws(() => normalizeVideoAnalysisV1({ stats: statsWithoutCategory, video: { id: "match-01" } }), /categoría/);
  assert.throws(() => normalizeVideoAnalysisV1({ stats: { ...stats, schema_version: 2 }, video: { id: "x" }, category: "Primera" }), /esquema/);
});

test("manifiesto exige rutas únicas y SHA-256 válido", () => {
  const metadata = { video_id: "match-01", category: "Primera", created_at: "2026-12-30", engine_version: "v1" };
  const manifest = buildVideoAnalysisManifest({
    analysisId: "analysis-01", metadata,
    files: [{ path: "analisis/analysis-01/stats.json", size: 10, sha256: "a".repeat(64) }]
  });
  assert.equal(manifest.format, "TORITO_VIDEO_ANALYSIS_PACKAGE");
  assert.equal(manifest.files.length, 1);
  assert.throws(() => buildVideoAnalysisManifest({
    analysisId: "analysis-01", metadata,
    files: [
      { path: "same", size: 1, sha256: "a".repeat(64) },
      { path: "same", size: 1, sha256: "b".repeat(64) }
    ]
  }), /duplicadas/);
  assert.throws(() => buildVideoAnalysisManifest({
    analysisId: "analysis-01", metadata,
    files: [{ path: "bad", size: 1, sha256: "invalid" }]
  }), /checksums/);
});


function memoryFile(blob) {
  return { async getFile() { return blob; } };
}
function memoryDirectory({ directories = {}, files = {} } = {}) {
  return {
    async getDirectoryHandle(name) {
      if (!directories[name]) {
        const error = new Error("Not found"); error.name = "NotFoundError"; throw error;
      }
      return directories[name];
    },
    async getFileHandle(name) {
      if (!files[name]) {
        const error = new Error("Not found"); error.name = "NotFoundError"; throw error;
      }
      return files[name];
    }
  };
}
async function packageFixture({ includeReplay = false, corruptStats = false } = {}) {
  const statsBlob = new Blob([corruptStats ? "tampered" : '{"schema_version":1}'], { type: "application/json" });
  const manifest = {
    format: "TORITO_VIDEO_ANALYSIS_PACKAGE",
    schema_version: 1,
    analysis_id: "analysis-01",
    video_id: "match-01",
    category: "Primera",
    created_at: "2026-12-31",
    engine_version: "local",
    files: [{ path: "analisis/analysis-01/stats.json", size_bytes: statsBlob.size, sha256: await sha256Hex(new Blob(['{"schema_version":1}'])) }]
  };
  if (includeReplay) manifest.files.push({
    path: "analisis/analysis-01/replay.mp4", size_bytes: 4, sha256: "b".repeat(64)
  });
  const packageDir = memoryDirectory({
    files: {
      "manifest.json": memoryFile(new Blob([JSON.stringify(manifest)], { type: "application/json" })),
      ...(includeReplay || true ? { "stats.json": memoryFile(statsBlob) } : {})
    }
  });
  return {
    directory: memoryDirectory({ directories: { analisis: memoryDirectory({ directories: { "analysis-01": packageDir } }) } }),
    manifest
  };
}

test("valida manifiesto importable y bloquea traversal y carpetas duplicadas", () => {
  const manifest = {
    format: "TORITO_VIDEO_ANALYSIS_PACKAGE", schema_version: 1,
    analysis_id: "analysis-01", video_id: "match-01", category: "Primera",
    files: [{ path: "analisis/analysis-01/stats.json", size_bytes: 1, sha256: "a".repeat(64) }]
  };
  assert.equal(validateVideoAnalysisManifest(manifest, "analysis-01"), manifest);
  assert.throws(() => validateVideoAnalysisManifest({
    ...manifest, files: [{ ...manifest.files[0], path: "analisis/analysis-01/../stats.json" }]
  }, "analysis-01"), /Ruta/);
  assert.throws(() => validateVideoAnalysisManifest({
    ...manifest, files: [manifest.files[0], manifest.files[0]]
  }, "analysis-01"), /duplicadas/);
});

test("importa solo con integridad, informa faltantes y bloquea duplicados", async () => {
  const fixture = await packageFixture();
  const imported = await importVideoAnalysisPackage({ directory: fixture.directory, analysisId: "analysis-01" });
  assert.equal(imported.status, "ready");
  assert.equal(imported.integrityVerified, true);
  assert.ok(imported.files["stats.json"]);

  const duplicate = await importVideoAnalysisPackage({
    directory: fixture.directory, analysisId: "analysis-01", knownAnalysisIds: ["analysis-01"]
  });
  assert.equal(duplicate.status, "duplicate");
  assert.deepEqual(duplicate.files, {});

  const missingFixture = await packageFixture({ includeReplay: true });
  const incomplete = await importVideoAnalysisPackage({ directory: missingFixture.directory, analysisId: "analysis-01" });
  assert.equal(incomplete.status, "incomplete");
  assert.deepEqual(incomplete.missingFiles, ["analisis/analysis-01/replay.mp4"]);
});

test("rechaza archivos alterados y restaura el estado usando el ID estable del análisis", async () => {
  const fixture = await packageFixture({ corruptStats: true });
  await assert.rejects(
    importVideoAnalysisPackage({ directory: fixture.directory, analysisId: "analysis-01" }),
    /SHA-256/
  );
  const restored = restoreVideoAnalysisExportState(
    { analysis_id: "analysis-01", export_state: "exported", exported_at: "2026-12-31" },
    [{ analysisId: "analysis-01", ok: true }]
  );
  assert.equal(restored.packageAvailable, true);
  assert.equal(restored.packageIntegrity, "verified");
  assert.equal(restored.relativeRoot, "analisis/analysis-01");
  assert.equal(restored.relinkRequired, false);
});
