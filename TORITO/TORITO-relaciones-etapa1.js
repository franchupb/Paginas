/* TORITO FEM · Capa común de relaciones para la Etapa 1.
 * Compatible con documentos legacy: nunca migra ni elimina datos por sí sola.
 */
(function (root) {
  "use strict";

  const CATEGORIAS = ["Sub 10", "Sub 12", "Sub 14", "Sub 16", "Primera"];

  function normalizarCategoria(valor) {
    const limpio = String(valor || "").normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const match = limpio.match(/(?:sub|s|u)?(10|12|14|16)/);
    if (match) return "sub" + match[1];
    return limpio.includes("primera") ? "primera" : limpio;
  }

  function fechaLocalISO(fecha = new Date()) {
    const d = fecha instanceof Date ? fecha : new Date(fecha);
    if (Number.isNaN(d.getTime())) return "";
    const pad = n => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function referenciaJugadora(jugadora) {
    if (!jugadora || typeof jugadora !== "object") return null;
    const id = String(jugadora.id || jugadora.jugadoraId || "").trim();
    const categoria = String(jugadora.categoria || jugadora.division || "").trim();
    if (!id || !categoria) return null;
    return { jugadoraId: id, categoria };
  }

  function resolverJugadoraId(registro, jugadoras) {
    const existente = String(registro?.jugadoraId || registro?.idJugadora || "").trim();
    if (existente) return existente;
    const nombre = String(registro?.jugadora || registro?.nombreJugadora || registro?.nombre || "").trim().toLocaleLowerCase("es");
    const categoria = normalizarCategoria(registro?.categoria || registro?.division || "");
    if (!nombre || !categoria || !Array.isArray(jugadoras)) return "";
    const candidatas = jugadoras.filter(j => {
      const nombreJ = String(j?.nombre || j?.nombreCompleto || "").trim().toLocaleLowerCase("es");
      const categoriaJ = normalizarCategoria(j?.categoria || j?.division || "");
      return nombreJ === nombre && categoriaJ === categoria && String(j?.id || "").trim();
    });
    return candidatas.length === 1 ? String(candidatas[0].id) : "";
  }

  function auditoria(registro = {}, actor = "", ahora = new Date().toISOString()) {
    const usuario = String(actor || "usuario-no-identificado").trim();
    const tieneFechaCreacion = Boolean(registro.createdAt || registro.creadoEn);
    const creado = String(registro.createdAt || registro.creadoEn || ahora);
    const creador = String(registro.createdBy || registro.creadoPor || "");
    const salida = { createdAt: creado, updatedAt: ahora, updatedBy: usuario };
    if (creador) salida.createdBy = creador;
    else if (!tieneFechaCreacion) salida.createdBy = usuario;
    return salida;
  }

  function relacionar(registro, opciones = {}) {
    const salida = { ...(registro || {}) };
    const referencia = referenciaJugadora(opciones.jugadora);
    if (referencia) {
      salida.jugadoraId = salida.jugadoraId || referencia.jugadoraId;
      salida.categoria = salida.categoria || referencia.categoria;
    } else if (!salida.jugadoraId && Array.isArray(opciones.jugadoras)) {
      salida.jugadoraId = resolverJugadoraId(salida, opciones.jugadoras) || salida.jugadoraId || "";
    }
    ["actividadId", "partidoId", "temporadaId"].forEach(campo => {
      const valor = opciones[campo];
      if (valor !== undefined && valor !== null && String(valor).trim() && !salida[campo]) {
        salida[campo] = String(valor).trim();
      }
    });
    return salida;
  }

  function deduplicarPorId(registros) {
    const mapa = new Map();
    (Array.isArray(registros) ? registros : []).forEach(registro => {
      if (!registro || typeof registro !== "object") return;
      const id = String(registro.id || registro.documentId || "").trim();
      if (!id) return;
      const anterior = mapa.get(id);
      const tNuevo = Date.parse(registro.updatedAt || registro.actualizadoEn || registro.creadoEn || "") || 0;
      const tAnterior = Date.parse(anterior?.updatedAt || anterior?.actualizadoEn || anterior?.creadoEn || "") || 0;
      if (!anterior || tNuevo >= tAnterior) mapa.set(id, registro);
    });
    return [...mapa.values()];
  }

  root.TORITO_RELACIONES_ETAPA1 = Object.freeze({
    categorias: CATEGORIAS.slice(),
    normalizarCategoria,
    fechaLocalISO,
    referenciaJugadora,
    resolverJugadoraId,
    auditoria,
    relacionar,
    deduplicarPorId
  });
})(window);
