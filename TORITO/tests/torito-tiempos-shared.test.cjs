const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const source = readFileSync(join(__dirname, "..", "TORITO-tiempos-compartido.js"), "utf8");
const context = { window: {}, crypto: { randomUUID: () => "uuid-test" }, Date, Number, String, Array, Map, Object, Math };
vm.runInNewContext(source, context);
const api = context.window.TORITO_TIEMPOS_SHARED;

test("normaliza categorías y respeta alcance de admin, coordinadora y cuerpo técnico", () => {
  assert.equal(api.normalizarCategoria("Sub 14"), "sub14");
  assert.equal(api.puedeGestionar({ rol: "admin" }, "Sub 10"), true);
  assert.equal(api.puedeGestionar({ rol: "admin" }, ""), true);
  assert.equal(api.puedeGestionar({ rol: "coordinadora", categorias: ["Primera"] }, "Primera"), true);
  assert.equal(api.puedeGestionar({ rol: "coordinadora", categorias: ["Primera", "Sub 14"] }, "Sub 14"), false);
  assert.equal(api.puedeGestionar({ rol: "cuerpo_tecnico", categorias: ["Sub 14"] }, "Sub 14"), true);
  assert.equal(api.puedeGestionar({ rol: "jugadora", categorias: ["Sub 14"] }, "Sub 14"), false);
});

test("conserva el esquema legado de pasadas y metadatos de la evaluación", () => {
  const record = api.crearEvaluacion({
    id: "eval-1", jugadoraId: "j-1", jugadora: "Jugadora", categoria: "Sub 14",
    pasadas: [12.4, 12.1], bloques: [{ numero: 1, tiempo: 12.4, inicio: "a", fin: "b" }],
    planificacion: { semana: 1 }, gpsTrack: [{ lat: 0, lon: 0 }]
  });
  assert.equal(record.id, "eval-1");
  assert.equal(record.bloques[0].tiempo, 12.4);
  assert.equal(record.bloques[0].tiempoSegundos, 12.4);
  assert.equal(record.planificacion.semana, 1);
  assert.equal(record.gpsTrack.length, 1);
  assert.deepEqual(Array.from(api.pasadas(record)), [12.4]);
});

test("agrupa sesiones, compara valores y recupera historial por jugadora", () => {
  const records = [
    { id: "a", sesionId: "s1", jugadoraId: "j1", fecha: "2027-01-01" },
    { id: "b", sesionId: "s1", jugadoraId: "j2", fecha: "2027-01-01" },
    { id: "c", sesionId: "s2", jugadoraId: "j1", fecha: "2026-12-01" }
  ];
  const groups = api.agruparPorSesion(records);
  assert.equal(groups.length, 2);
  assert.equal(groups.find(x => x.key === "s1").rows.length, 2);
  const comparison = api.comparar([{ v: 10 }, { v: null }, { v: 20 }, { v: 30 }], x => x.v);
  assert.equal(comparison.promedio, 20);
  assert.equal(comparison.mediana, 20);
  assert.equal(comparison.menor.valor, 10);
  assert.deepEqual(Array.from(api.historial(records, "j1"), x => x.id), ["a", "c"]);
});
