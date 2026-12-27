import test from "node:test";
import assert from "node:assert/strict";
import { analyzeRecord, classifyThreeGroups } from "../TORITO-tiempos-clasificacion.js";

const record = (id, times, extra = {}) => ({
  id: String(id),
  jugadora: "Jugadora " + id,
  categoria: "Primera",
  pasadas: times,
  ...extra
});

test("excluye outlier del score robusto y permite validarlo por PF", () => {
  const item = record("outlier", [10, 10.1, 10.2, 10.3, 14]);
  const automatic = analyzeRecord(item, "average", { outlierDeviation: 0.18 });
  assert.equal(automatic.outliers.length, 1);
  assert.equal(automatic.outliers[0], 14);
  assert.equal(automatic.value, 10.15);
  const validated = analyzeRecord({ ...item, outliersValidados: true }, "average", { outlierDeviation: 0.18 });
  assert.equal(validated.excludedOutliers.length, 0);
  assert.equal(validated.value, 10.2);
});

test("no corta un empate exacto en la frontera si hay brechas válidas", () => {
  const rows = [
    record("a", [20]), record("b", [18]), record("c", [18]),
    record("d", [18]), record("e", [12]), record("f", [10]),
    record("g", [6]), record("h", [3]), record("i", [1])
  ];
  const result = classifyThreeGroups(rows, "first", { marginSeconds: 1.5 });
  const group = id => result.groups.get(id);
  assert.equal(group("b"), group("c"));
  assert.equal(group("c"), group("d"));
  assert.notEqual(group("a"), group("b"));
});

test("una diferencia de 0.8 segundos no se usa como corte seguro", () => {
  const rows = [20, 17, 16.2, 15, 11, 8, 5, 2, 1].map((v, i) => record(i, [v]));
  const result = classifyThreeGroups(rows, "first", { marginSeconds: 1.5 });
  const ordered = result.scored.filter(x => x.value !== null).sort((a, b) => b.value - a.value);
  const cutIndexes = result.cuts;
  assert.equal(Math.abs(ordered[1].value - ordered[2].value), 0.8);
  assert.equal(cutIndexes.includes(2), false);
});

test("primer y último bloque faltantes no se sustituyen por otro bloque", () => {
  const item = record("missing", [null, 8, null], {
    bloques: [{ tiempo: null }, { tiempo: 8 }, { tiempo: null }]
  });
  assert.equal(analyzeRecord(item, "first").value, null);
  assert.equal(analyzeRecord(item, "last").value, null);
  assert.equal(analyzeRecord(item, "average").value, 8);
});

test("conserva el override manual al recalcular automáticamente", () => {
  const rows = [
    record("manual", [20, 20.1, 19.9], { grupoRendimiento: "3", grupoManual: true }),
    record("auto1", [15, 15.1, 14.9]),
    record("auto2", [10, 10.1, 9.9]),
    record("auto3", [5, 5.1, 4.9])
  ];
  const result = classifyThreeGroups(rows, "average", { marginSeconds: 1.5 });
  assert.equal(result.groups.get("manual"), "3");
  assert.equal(result.scored.find(item => item.record.id === "manual").manual, true);
  assert.equal(["1", "2", "3"].includes(result.groups.get("auto1")), true);
});
