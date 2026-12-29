import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizarCategoria,
  inferirDesdeId,
  revisarDocumento,
  COLECCIONES_REVISION
} from "../scripts/torito-migration.js";

test("normaliza categorías y variantes históricas", () => {
  assert.equal(normalizarCategoria("sub_14"), "Sub 14");
  assert.equal(normalizarCategoria(" SUB-10 "), "Sub 10");
  assert.equal(normalizarCategoria("primera"), "Primera");
  assert.equal(normalizarCategoria("Reserva"), "");
});

test("infiere categoría desde IDs históricos de asistencia y biblioteca", () => {
  assert.equal(inferirDesdeId("diasEntrenamientoSemanaTORITO_sub%2010"), "Sub 10");
  assert.equal(inferirDesdeId("__biblioteca__Primera_ejercicio-1"), "Primera");
  assert.equal(inferirDesdeId("documento-sin-categoria"), "");
});

test("prepara solo el campo categoria cuando division es consistente", () => {
  const result = revisarDocumento("torito_jugadoras", "jugadora-1", {
    nombre: "Ejemplo", division: "sub14", _syncRevision: 2
  });
  assert.equal(result.cambio.categoria, "Sub 14");
  assert.equal(result.cambio.original.syncRevision, 2);
});

test("detecta contradicciones entre todos los alias de categoría", () => {
  const result = revisarDocumento("torito_jugadoras", "jugadora-2", {
    categoria: "Primera", division: "Primera", category: "Sub 14"
  });
  assert.equal(result.conflicto, true);
});

test("bloquea categorías declaradas que no puede interpretar", () => {
  const result = revisarDocumento("torito_jugadoras", "jugadora-3", {
    division: "Reserva"
  });
  assert.equal(result.conflicto, true);
});

test("bloquea revisiones nulas, decimales o no numéricas en colecciones protegidas", () => {
  for (const revision of [null, 1.5, "2", -1]) {
    const result = revisarDocumento("torito_planificacion_categoriasTORITO", "primera", {
      division: "Primera", _syncRevision: revision
    });
    assert.equal(result.conflicto, true);
  }
});

test("acepta documentos protegidos sin revisión previa y deja que la transacción cree la revisión 1", () => {
  const result = revisarDocumento("torito_planificacion_categoriasTORITO", "primera", {
    division: "Primera"
  });
  assert.equal(result.cambio.categoria, "Primera");
});

test("omite la categoría compartida Todas y expone las colecciones con revisión", () => {
  assert.deepEqual(revisarDocumento("torito_biblioteca_ejercicios", "all", { categoria: "Todas" }), { ok: true });
  assert.ok(COLECCIONES_REVISION.includes("torito_planificacion_categoriasTORITO"));
});
