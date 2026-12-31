/**
 * TORITO · consulta transversal de fichas de Vídeo Análisis.
 * Lectura exclusivamente administrativa: las reglas Firestore mantienen torito_video_analisis
 * cerrado a admin. No copia blobs ni genera métricas; USB/SSD sigue siendo local.
 */
import { collection, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db, auth } from "./TORITO-auth.js?v=20261224-auth4";

const COLLECTION = "torito_video_analisis";
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateText = value => {
  const date = value?.toDate ? value.toDate() : new Date(value || "");
  return Number.isNaN(date.getTime()) ? "Fecha no disponible" : date.toLocaleString("es-AR");
};
const isAdmin = profile => ["admin","administrador","superadmin","super admin"].includes(String(profile?.rol || profile?.tipo || "").trim().toLowerCase());
const getPayload = record => record.resultadoVideoV1 || record.videoAnalysis || record.analysis || record;
const metricRows = payload => {
  const raw = Array.isArray(payload?.metrics) ? payload.metrics : [];
  return raw.filter(item => item && typeof item.key === "string" && Number.isFinite(item.value)).map(item => ({
    key: item.key, value: item.value,
    verified: item.verified === true && /verified|medicion_verificada/i.test(String(item.classification || ""))
  }));
};
const artifactRows = payload => Object.entries(payload?.artifacts || {}).filter(([, item]) => item && item.available === true);

function panelMarkup(kind) {
  const descriptions = {
    multimedia: "Fichas compartidas de análisis y disponibilidad de sus artefactos. Los archivos pesados continúan en el dispositivo o USB/SSD.",
    informes: "Informes tácticos y resultados del motor disponibles para revisión. No se presentan como mediciones verificadas.",
    estadisticas: "Resultados agrupados por categoría y partido, separando salidas del motor de mediciones verificadas.",
    jugadoras: "Clips y eventos asociados manualmente a IDs reales de Firestore. No se atribuyen métricas automatizadas a jugadoras."
  };
  return `<section class="torito-video-shared" data-kind="${kind}" style="margin:16px 0;padding:16px;border:1px solid var(--borde,#ddd);border-radius:14px;background:var(--blanco,#fff);color:var(--texto,#222)">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><div><h2 style="margin:0 0 5px;font-size:18px">Vídeo Análisis · fichas compartidas</h2><p style="margin:0;font-size:12px;opacity:.75">${descriptions[kind]}</p></div><button type="button" data-refresh-video-shared style="padding:8px 12px;border:1px solid #bbb;border-radius:8px;background:transparent;cursor:pointer">Actualizar</button></div>
    <p data-video-shared-status role="status" style="font-size:12px;margin:12px 0">Comprobando permisos…</p><div data-video-shared-list></div>
  </section>`;
}

function renderRecord(record, kind) {
  const payload = getPayload(record);
  const metrics = metricRows(payload);
  const artifacts = artifactRows(payload);
  const title = record.titulo || payload.title || "Análisis de video";
  const category = record.categoria || payload.category || "Categoría no informada";
  const match = record.videoTitulo || payload.video_id || record.videoId || record.video_id || "Partido sin identificar";
  const engine = payload.engine || record.engine || "Motor no informado";
  const manual = record.tipoRegistro && ["clip","nota","dibujo","mapa_tactico"].includes(record.tipoRegistro);
  if (kind === "jugadoras" && !manual) return "";
  if (kind !== "jugadoras" && manual) return "";
  const metricHtml = metrics.length ? metrics.map(item => `<li>${esc(item.key)}: <b>${esc(item.value)}</b> <small>(${item.verified ? "medición verificada" : "salida del motor · no verificada"})</small></li>`).join("") : "<li>Sin métricas numéricas disponibles.</li>";
  const artifactHtml = artifacts.length ? artifacts.map(([name, item]) => `<li>${esc(name)} · ${esc(item.storage || "local")} · ${esc(item.relative_path || "ruta no informada")}</li>`).join("") : "<li>Sin artefactos declarados en esta ficha.</li>";
  const manualHtml = manual ? `<p><b>Asociación manual:</b> ${esc(record.jugadoraId || "Colectivo")} · ${esc(record.jugadora || "Sin nombre")} · ${esc(record.etiqueta || record.tipoRegistro)} · ${esc(record.titulo || "Evento")} · ${esc(record.videoId || "")}</p>` : "";
  return `<article style="padding:12px 0;border-top:1px solid var(--borde,#ddd)">
    <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><b>${esc(title)}</b><small>${esc(category)} · ${esc(dateText(record.creadoEn || payload.created_at))}</small></div>
    <p style="font-size:12px;margin:5px 0">${esc(match)} · ${esc(engine)} · ID: <code>${esc(record.id)}</code></p>
    ${manualHtml}
    ${kind === "informes" ? `<p>${esc(record.informeTactico || record.informe || payload.report_text || "El documento no contiene un informe táctico textual compartido.")}</p>` : ""}
    ${kind === "estadisticas" ? `<details><summary>Detalle de métricas (${metrics.length})</summary><ul>${metricHtml}</ul></details>` : ""}
    ${kind === "multimedia" ? `<details><summary>Artefactos y disponibilidad (${artifacts.length})</summary><ul>${artifactHtml}</ul><p style="font-size:11px">Para abrir archivos locales, conectá y volvé a vincular el USB/SSD desde Vídeo Análisis. La ficha de Firestore no contiene el video ni el replay.</p></details>` : ""}
  </article>`;
}

function aggregate(records) {
  const groups = new Map();
  for (const record of records) {
    const payload = getPayload(record), metrics = metricRows(payload);
    const category = record.categoria || payload.category || "Sin categoría";
    const match = record.videoTitulo || payload.video_id || record.videoId || payload.video_id || "Partido sin identificar";
    for (const metric of metrics) {
      const key = [category, match, metric.key, metric.verified ? "verified" : "engine"].join("::");
      const current = groups.get(key) || { category, match, metric: metric.key, verified: metric.verified, total: 0, count: 0 };
      current.total += metric.value; current.count += 1; groups.set(key, current);
    }
  }
  return [...groups.values()].map(item => ({...item, average: item.total / item.count}));
}

export async function mountVideoAnalysisShared(kind) {
  if (!["multimedia","informes","estadisticas","jugadoras"].includes(kind)) return;
  const main = document.querySelector("main") || document.querySelector(".main") || document.body;
  if (main.querySelector(".torito-video-shared")) return;
  const holder = document.createElement("div");
  holder.innerHTML = panelMarkup(kind);
  const panel = holder.firstElementChild;
  main.prepend(panel);
  const status = panel.querySelector("[data-video-shared-status]");
  const list = panel.querySelector("[data-video-shared-list]");
  let unsubscribe = null;
  let records = [];
  const profile = window.TORITO_PERMISOS || await window.TORITO_PERMISOS_READY || null;
  const render = () => {
    let selected = records;
    if (kind === "jugadoras") selected = records.filter(item => item.jugadoraId && ["clip","nota","dibujo","mapa_tactico"].includes(item.tipoRegistro));
    else selected = records.filter(item => item.tipoRegistro === "analisis_automatizado");
    if (kind === "estadisticas") {
      const groups = aggregate(selected);
      list.innerHTML = groups.length ? groups.map(item => `<article style="padding:10px 0;border-top:1px solid var(--borde,#ddd)"><b>${esc(item.category)} · ${esc(item.match)}</b><p style="margin:4px 0;font-size:12px">${esc(item.metric)}: ${item.average.toFixed(3)} promedio de ${item.count} salida(s) · ${item.verified ? "medición verificada" : "motor no verificado"}</p></article>`).join("") : "<p>No hay métricas disponibles para agrupar.</p>";
      return;
    }
    list.innerHTML = selected.length ? selected.map(item => renderRecord(item, kind)).filter(Boolean).join("") : "<p>No hay registros compartidos para mostrar.</p>";
  };
  const load = async () => {
    if (!profile || !isAdmin(profile)) {
      status.textContent = "Acceso restringido: las fichas de Vídeo Análisis son exclusivas de administración. No se modificaron las reglas ni se consultó la colección.";
      return;
    }
    if (!auth.currentUser) { status.textContent = "La sesión de Firebase no está disponible."; return; }
    status.textContent = "Conectando sincronización de fichas…";
    try {
      if (unsubscribe) unsubscribe();
      unsubscribe = onSnapshot(collection(db, COLLECTION), snapshot => {
        records = snapshot.docs.map(item => ({id:item.id,...item.data()}));
        render();
        status.textContent = records.length + " registro(s) sincronizados desde Firestore. Los binarios permanecen locales/USB.";
      }, error => {
        status.textContent = "No se pudieron sincronizar las fichas: " + (error?.message || error);
        console.error("TORITO Vídeo Análisis compartido:", error);
      });
    } catch (error) {
      status.textContent = "No se pudo iniciar la sincronización: " + (error?.message || error);
      console.error("TORITO Vídeo Análisis compartido:", error);
    }
  };
  panel.querySelector("[data-refresh-video-shared]").addEventListener("click", () => load());
  load();
  window.addEventListener("beforeunload", () => { if (unsubscribe) unsubscribe(); }, {once:true});
}
