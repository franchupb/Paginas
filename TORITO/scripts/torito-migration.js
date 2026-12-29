export const COLECCIONES_REVISION = Object.freeze([
  "torito_jugadoras",
  "torito_asistenciaTORITO",
  "torito_lesiones",
  "torito_tiemposRendimiento",
  "torito_planificacion_categoriasTORITO"
]);

export function normalizarCategoria(valor) {
  const s = String(valor || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  const m = s.match(/^(?:sub\s*)?(10|12|14|16)$/);
  if (m) return "Sub " + m[1];
  if (s === "primera") return "Primera";
  return "";
}

export function inferirDesdeId(id) {
  let s = String(id || "");
  try { s = decodeURIComponent(s); } catch (_) {}
  s = s.replace(/^__biblioteca__/, "");
  const prefijo = s.match(/^(Sub[ _]*10|Sub[ _]*12|Sub[ _]*14|Sub[ _]*16|Primera)(?:_|$)/i);
  if (prefijo) return normalizarCategoria(prefijo[1]);
  const simple = normalizarCategoria(s);
  if (simple) return simple;
  const asistencia = s.match(/diasEntrenamientoSemanaTORITO_(sub\s*10|sub\s*12|sub\s*14|sub\s*16|primera)$/i);
  return asistencia ? normalizarCategoria(asistencia[1]) : "";
}

export function revisarDocumento(nombre, id, data = {}) {
  if (String(data.categoria || "").trim().toLowerCase() === "todas") return { ok: true };
  const rawCategoria = data.categoria;
  const actual = normalizarCategoria(rawCategoria);
  const aliasRaw = [data.division, data.categoría, data.category, data.divisionNombre]
    .filter(valor => valor != null && String(valor).trim() !== "");
  const aliasNorm = aliasRaw.map(normalizarCategoria);
  if (rawCategoria != null && String(rawCategoria).trim() !== "" && !actual) {
    return { conflicto: true, detalle: nombre + "/" + id + " · categoria no reconocida: " + String(rawCategoria) };
  }
  if (aliasNorm.some(valor => !valor)) {
    return { conflicto: true, detalle: nombre + "/" + id + " · campo legado de categoría no reconocido" };
  }
  const categoriasDeclaradas = [actual, ...aliasNorm].filter(Boolean);
  if (new Set(categoriasDeclaradas).size > 1) {
    return { conflicto: true, detalle: nombre + "/" + id + " · campos de categoría contradictorios: " + categoriasDeclaradas.join(" / ") };
  }
  const legacy = aliasNorm[0] || "";
  const inferida = actual || legacy || inferirDesdeId(id);
  const revisionRequerida = COLECCIONES_REVISION.includes(nombre);
  const revisionPresente = Object.prototype.hasOwnProperty.call(data, "_syncRevision");
  if (inferida && revisionRequerida && revisionPresente && (!Number.isSafeInteger(data._syncRevision) || data._syncRevision < 0)) {
    return { conflicto: true, detalle: nombre + "/" + id + " · revisión _syncRevision inválida; requiere revisión manual" };
  }
  if (actual) {
    if (String(data.categoria) !== actual) {
      return { cambio: { nombre, id, categoria: actual, original: { categoria: data.categoria ?? null, division: data.division ?? null, categoriaAlt: data.categoría ?? null, category: data.category ?? null, divisionNombre: data.divisionNombre ?? null, syncRevision: data._syncRevision ?? null } } };
    }
    return { ok: true };
  }
  if (inferida) {
    return { cambio: { nombre, id, categoria: inferida, original: { categoria: data.categoria ?? null, division: data.division ?? null, categoriaAlt: data.categoría ?? null, category: data.category ?? null, divisionNombre: data.divisionNombre ?? null, syncRevision: data._syncRevision ?? null } } };
  }
  return { conflicto: true, detalle: nombre + "/" + id + " · no se pudo identificar una categoría" };
}
