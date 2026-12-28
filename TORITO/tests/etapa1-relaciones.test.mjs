import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../TORITO-relaciones-etapa1.js", import.meta.url), "utf8");
const context = { window: {} };
vm.runInNewContext(source, context);
const api = context.window.TORITO_RELACIONES_ETAPA1;

test("normaliza categorías históricas sin cambiar sus nombres visibles", () => {
  assert.equal(api.normalizarCategoria("Sub 14"), "sub14");
  assert.equal(api.normalizarCategoria("Sub14"), "sub14");
  assert.equal(api.normalizarCategoria("Primera"), "primera");
});

test("solo resuelve una jugadora cuando nombre y categoría identifican un único registro", () => {
  const lista = [
    { id: "j-1", nombre: "Ana Pérez", categoria: "Primera" },
    { id: "j-2", nombre: "Ana Pérez", categoria: "Sub 14" }
  ];
  assert.equal(api.resolverJugadoraId({ jugadora: "Ana Pérez", categoria: "Primera" }, lista), "j-1");
  assert.equal(api.resolverJugadoraId({ jugadora: "Ana Pérez", categoria: "Sub 12" }, lista), "");
});

test("auditoría conserva la creación legacy y agrega campos nuevos opcionales", () => {
  const result = api.auditoria({ creadoEn: "2025-01-01T00:00:00.000Z" }, "fran", "2026-12-28T12:00:00.000Z");
  assert.equal(result.createdAt, "2025-01-01T00:00:00.000Z");
  assert.equal(Object.hasOwn(result, "createdBy"), false);
  assert.equal(result.updatedAt, "2026-12-28T12:00:00.000Z");
  assert.equal(result.updatedBy, "fran");
});

test("relacionar agrega referencias opcionales sin reemplazar IDs existentes", () => {
  const result = api.relacionar({ jugadoraId: "j-existente" }, {
    jugadora: { id: "j-nueva", categoria: "Primera" },
    partidoId: "p-1",
    temporadaId: "2027"
  });
  assert.equal(result.jugadoraId, "j-existente");
  assert.equal(result.partidoId, "p-1");
  assert.equal(result.temporadaId, "2027");
});

test("fecha local conserva el día calendario local", () => {
  const fecha = new Date(2026, 11, 28, 23, 30, 0);
  assert.equal(api.fechaLocalISO(fecha), "2026-12-28");
});

test("deduplicar conserva la versión más reciente por ID y no colapsa registros sin ID", () => {
  const result = api.deduplicarPorId([
    { id: "a", actualizadoEn: "2026-01-01T00:00:00Z", valor: 1 },
    { id: "a", actualizadoEn: "2026-02-01T00:00:00Z", valor: 2 },
    { valor: 3 }
  ]);
  assert.equal(result.length, 1);
  assert.equal(result[0].valor, 2);
});

test("un registro nuevo sí recibe creador y fecha de creación", () => {
  const result = api.auditoria({}, "fran", "2026-12-28T12:00:00.000Z");
  assert.equal(result.createdBy, "fran");
  assert.equal(result.createdAt, "2026-12-28T12:00:00.000Z");
});
