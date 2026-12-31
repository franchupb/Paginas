import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeVideoAnalysisV1,
  buildVideoAnalysisManifest,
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
