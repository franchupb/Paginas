import { db } from "./TORITO-auth.js";
import {
  collection, doc, getDoc, getDocs, query, where, setDoc, updateDoc,
  runTransaction, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = id => document.getElementById(id);
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : "survey-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2,10));
const norm = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
const categories = ["Sub 10","Sub 12","Sub 14","Sub 16","Primera"];
const dateInputValue = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
};
const profile = window.TORITO_PERMISOS || await window.TORITO_PERMISOS_READY;
if (!profile) throw new Error("No se pudo validar el perfil para Encuestas.");

const role = String(profile.rol || "").toLowerCase();
const isPlayer = role === "jugadora";
const isAdmin = role === "admin";
const canManage = !isPlayer && (isAdmin || ["coordinadora","cuerpo_tecnico"].includes(role) || profile.puedeEditar === true);
const allowedCategories = isAdmin ? categories : role === "coordinadora" ? ["Primera"] : categories.filter(category => (profile.categorias || []).some(value => norm(value) === norm(category)));
const playerId = String(profile.jugadoraId || "").trim();
let state = { category: allowedCategories[0] || "", roster: [], recipients: [], questions: [], mode: "division", editId: null, surveys: [], attendanceDate: dateInputValue() };

function assertCategory(category) {
  if (!allowedCategories.includes(category) || (role === "coordinadora" && category !== "Primera")) {
    throw new Error("Tu perfil no tiene permiso para gestionar esa división.");
  }
}
function playerName(player) {
  return player.nombreCompleto || player.nombre || [player.nombres,player.apellido||player.apellidos].filter(Boolean).join(" ") || player.usuario || player.id;
}
function renderShell() {
  const header = document.querySelector(".contenido .encabezado-seccion");
  if (!header || $("panelEncuestasNube")) return;
  const section = document.createElement("section");
  section.className = "panel panel-gestion-encuestas";
  section.id = "panelEncuestasNube";
  section.innerHTML = `
    <div class="encuesta-cloud-head">
      <div><h3>Encuestas sincronizadas</h3><p>Publicación, destinatarias y respuestas guardadas en Firebase.</p></div>
      <div class="encuesta-cloud-tools">
        <label for="encuestaCloudCategoria">División</label>
        <select id="encuestaCloudCategoria">${allowedCategories.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join("")}</select>
        ${canManage?'<button class="btn-principal" id="encuestaCloudNueva" type="button">+ Nueva encuesta</button>':""}
      </div>
    </div>
    <p class="encuesta-cloud-note" id="encuestaCloudEstado" role="status" aria-live="polite">Cargando encuestas…</p>
    <div class="encuesta-cloud-lista" id="encuestaCloudLista"></div>
    <p class="encuesta-cloud-legacy">Las encuestas históricas guardadas en el navegador siguen disponibles en el panel anterior. No se migran ni eliminan automáticamente.</p>
  `;
  header.insertAdjacentElement("afterend",section);
  const modal = document.createElement("div");
  modal.className = "modal";
  modal.id = "modalEncuestaCloud";
  modal.innerHTML = `
    <div class="modal-contenido encuesta-cloud-modal">
      <div class="modal-header"><h3 id="encuestaCloudModalTitulo">Nueva encuesta</h3><button class="btn-cerrar-modal" id="encuestaCloudCerrar" type="button" aria-label="Cerrar">&times;</button></div>
      <div class="form-group"><label for="encuestaCloudTitulo">Título de la encuesta</label><input id="encuestaCloudTitulo" maxlength="120" required></div>
      <div class="form-group"><label for="encuestaCloudPrivacidad">Privacidad de respuestas</label><select id="encuestaCloudPrivacidad"><option value="identificada">Identificada · el personal autorizado ve quién respondió</option><option value="anonima">Anónima · las respuestas no incluyen identidad</option></select></div>
      <div class="form-group"><label for="encuestaCloudModo">Destinatarias</label><select id="encuestaCloudModo"><option value="division">Todas las jugadoras de la división</option><option value="asistencia">Presentes o tardías en una fecha de Asistencia</option><option value="manual">Selección manual</option></select></div>
      <div class="form-group" id="encuestaCloudFechaWrap" hidden><label for="encuestaCloudFecha">Fecha de asistencia</label><input id="encuestaCloudFecha" type="date"></div>
      <div class="form-group" id="encuestaCloudEstadoWrap" hidden><label for="encuestaCloudEstadoAsistencia">Estado de asistencia</label><select id="encuestaCloudEstadoAsistencia"><option value="presentes">Presentes y tardías</option><option value="ausentes">Ausentes</option><option value="justificadas">Justificadas</option><option value="todas">Todas las registradas</option></select></div>
      <div class="form-group encuesta-cloud-destinatarias"><div class="encuesta-cloud-list-head"><label>Jugadoras destinatarias</label><button class="btn-secundario" id="encuestaCloudTodas" type="button">Seleccionar todas</button></div><div id="encuestaCloudRoster" class="encuesta-cloud-roster">Cargando plantel…</div><small id="encuestaCloudDestCount"></small></div>
      <div class="encuesta-cloud-question-head"><div><h4>Preguntas</h4><p>Agregá, editá o eliminá preguntas y revisá la vista previa.</p></div><button class="btn-secundario" id="encuestaCloudAgregarPregunta" type="button">+ Pregunta</button></div>
      <div id="encuestaCloudPreguntas"></div>
      <div class="encuesta-cloud-preview"><h4>Vista previa</h4><div id="encuestaCloudPreview"></div></div>
      <p id="encuestaCloudFormError" class="encuesta-cloud-error" role="alert"></p>
      <div class="modal-footer"><button class="btn-secundario" id="encuestaCloudCancelar" type="button">Cancelar</button><button class="btn-principal" id="encuestaCloudGuardar" type="button">Publicar encuesta</button></div>
    </div>`;
  document.body.appendChild(modal);
  const response = document.createElement("div");
  response.className = "modal";
  response.id = "modalResponderCloud";
  response.innerHTML = `<div class="modal-contenido encuesta-cloud-modal"><div class="modal-header"><h3 id="encuestaCloudResponderTitulo">Responder encuesta</h3><button class="btn-cerrar-modal" id="encuestaCloudResponderCerrar" type="button">&times;</button></div><form id="encuestaCloudResponderForm"><div id="encuestaCloudResponderCampos"></div><p id="encuestaCloudResponderError" class="encuesta-cloud-error" role="alert"></p><div class="modal-footer"><button class="btn-secundario" id="encuestaCloudResponderCancelar" type="button">Cancelar</button><button class="btn-principal" type="submit">Enviar respuesta</button></div></form></div>`;
  document.body.appendChild(response);
  const style = document.createElement("style");
  style.textContent = `
  .encuesta-cloud-head{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap}.encuesta-cloud-head h3{margin:0 0 6px}.encuesta-cloud-head p,.encuesta-cloud-question-head p{margin:0;color:var(--gris-texto);font-size:12px}.encuesta-cloud-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.encuesta-cloud-tools label,.encuesta-cloud-list-head label{font-size:12px;font-weight:700}.encuesta-cloud-tools select{padding:9px;border:1px solid var(--borde);border-radius:8px;background:var(--blanco)}.encuesta-cloud-note{font-size:12px;color:var(--gris-texto)}.encuesta-cloud-lista{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}.encuesta-cloud-card{border:1px solid var(--borde);border-radius:11px;padding:14px;background:#f8fafc;color:var(--negro)}.encuesta-cloud-card h4{margin:0 0 7px}.encuesta-cloud-card p{font-size:12px;color:#555;margin:5px 0}.encuesta-cloud-card-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:12px}.encuesta-cloud-card button{padding:7px 10px;border-radius:7px;border:1px solid var(--borde);font-size:12px}.encuesta-cloud-legacy{margin:14px 0 0;font-size:11px;color:var(--gris-texto)}.encuesta-cloud-modal{max-width:760px;max-height:92vh;overflow:auto}.encuesta-cloud-modal input,.encuesta-cloud-modal select,.encuesta-cloud-modal textarea{width:100%;padding:9px;border:1px solid var(--borde);border-radius:7px;background:#fff;color:#171717}.encuesta-cloud-roster{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:7px;max-height:190px;overflow:auto;padding:9px;border:1px solid var(--borde);border-radius:8px}.encuesta-cloud-roster label{display:flex;align-items:center;gap:7px;font-size:12px}.encuesta-cloud-roster input{width:auto}.encuesta-cloud-list-head,.encuesta-cloud-question-head{display:flex;justify-content:space-between;align-items:center;gap:10px}.encuesta-cloud-question-head{margin:18px 0 10px}.encuesta-cloud-question-head h4,.encuesta-cloud-preview h4{margin:0 0 4px}.encuesta-cloud-question{border:1px solid var(--borde);border-radius:9px;padding:12px;margin:9px 0;background:#f8fafc}.encuesta-cloud-question-grid{display:grid;grid-template-columns:1fr 170px;gap:9px}.encuesta-cloud-question textarea{min-height:58px}.encuesta-cloud-question-actions{display:flex;justify-content:flex-end;margin-top:7px}.encuesta-cloud-preview{background:#eef2f7;border:1px solid var(--borde);border-radius:9px;padding:13px;margin-top:14px}.encuesta-cloud-preview-item{padding:9px 0;border-bottom:1px solid #d4dbe4;font-size:13px}.encuesta-cloud-error{color:#b42318;font-size:12px;min-height:16px}.encuesta-cloud-roster small{grid-column:1/-1}.encuesta-cloud-card .privacy{display:inline-block;border-radius:20px;padding:3px 8px;background:#e7eaf0;font-size:10px;font-weight:800}.encuesta-cloud-results{margin-top:10px;padding-top:9px;border-top:1px solid var(--borde);font-size:12px}.encuesta-cloud-results article{padding:8px 0;border-bottom:1px solid var(--borde)}html[data-torito-tema="oscuro"] .encuesta-cloud-card,html[data-torito-tema="oscuro"] .encuesta-cloud-question{background:var(--bg-surface,#182330);color:var(--text-primary,#edf2f7);border-color:var(--border-subtle,#344252)}html[data-torito-tema="oscuro"] .encuesta-cloud-modal{background:var(--bg-surface,#182330);color:var(--text-primary,#edf2f7)}html[data-torito-tema="oscuro"] .encuesta-cloud-modal .btn-secundario{background:#253244;color:#edf2f7;border-color:#435267}html[data-torito-tema="oscuro"] .encuesta-cloud-card .privacy{background:#344254;color:#edf2f7}html[data-torito-tema="oscuro"] .encuesta-cloud-card p{color:var(--text-secondary,#aeb8c5)}html[data-torito-tema="oscuro"] .encuesta-cloud-tools select,html[data-torito-tema="oscuro"] .encuesta-cloud-modal input,html[data-torito-tema="oscuro"] .encuesta-cloud-modal select,html[data-torito-tema="oscuro"] .encuesta-cloud-modal textarea{background:var(--bg-canvas,#111a24);color:var(--text-primary,#edf2f7);border-color:var(--border-subtle,#344252)}html[data-torito-tema="oscuro"] .encuesta-cloud-roster,html[data-torito-tema="oscuro"] .encuesta-cloud-preview{background:var(--bg-canvas,#111a24);color:var(--text-primary,#edf2f7);border-color:var(--border-subtle,#344252)}html[data-torito-tema="oscuro"] .encuesta-cloud-preview-item{border-color:var(--border-subtle,#344252)}@media(max-width:650px){.encuesta-cloud-question-grid{grid-template-columns:1fr}.encuesta-cloud-tools{width:100%}.encuesta-cloud-tools select{flex:1}}
  `;
  document.head.appendChild(style);
}
function setStatus(message,error=false){const el=$("encuestaCloudEstado");if(el){el.textContent=message;el.style.color=error?"#b42318":"";}}
async function loadRoster(category) {
  assertCategory(category);
  const snap=await getDocs(query(collection(db,"torito_jugadoras"),where("categoria","==",category)));
  return snap.docs.map(d=>({id:d.id,...d.data()})).map(p=>({...p,nombreVisible:playerName(p)})).filter(p=>p.nombreVisible);
}
function attendanceStatusIncluded(status,filter) {
  const value=String(status||"").toLowerCase();
  if(filter==="presentes")return ["presente","present","tarde","late"].includes(value);
  if(filter==="ausentes")return ["ausente","absent"].includes(value);
  if(filter==="justificadas")return ["justificada","justificado","justified"].includes(value);
  return ["presente","present","tarde","late","ausente","absent","justificada","justificado","justified"].includes(value);
}
function attendanceIds(data,roster,filter) {
  const ids=new Set(),byName=new Map((roster||[]).map(p=>[norm(p.nombreVisible),String(p.id)]));
  const states=data.asistencias&&typeof data.asistencias==="object"?data.asistencias:{};
  Object.entries(states).forEach(([key,value])=>{
    const status=String(typeof value==="object"?(value.estado||value.status||""):value||"").toLowerCase();
    if(!attendanceStatusIncluded(status,filter))return;
    let id=String(key);
    if(id.startsWith("id:"))id=id.slice(3);
    else if(id.startsWith("nombre:"))id=byName.get(id.slice(7))||"";
    if(id)ids.add(id);
  });
  if(data.jugadoraId && attendanceStatusIncluded(data.estado,filter))ids.add(String(data.jugadoraId));
  return ids;
}
async function loadAttendanceRecipients(category,date,filter) {
  // Consultar por categoría y filtrar la fecha localmente evita exigir un índice compuesto.
  const snap=await getDocs(query(collection(db,"torito_asistenciaTORITO"),where("categoria","==",category)));
  const ids=new Set();
  snap.forEach(d=>{
    const data=d.data()||{};
    if(String(data.fecha||"")===String(date))attendanceIds(data,state.roster,filter).forEach(id=>ids.add(id));
  });
  return [...ids];
}
function selectedIds(){return [...document.querySelectorAll("#encuestaCloudRoster input[data-recipient]:checked")].map(x=>x.value);}
function renderRoster(selected=[]) {
  const target=$("encuestaCloudRoster"),chosen=new Set(selected);
  target.innerHTML=state.roster.length?state.roster.map(p=>'<label><input type="checkbox" data-recipient value="'+esc(p.id)+'" '+(chosen.has(p.id)?"checked":"")+'> '+esc(p.nombreVisible)+'</label>').join(""):'<small>No hay jugadoras disponibles para esta división.</small>';
  updateRecipientCount();
}
function updateRecipientCount(){const el=$("encuestaCloudDestCount");if(el)el.textContent=selectedIds().length+" destinataria(s) seleccionada(s).";}
function renderQuestions(){
  const host=$("encuestaCloudPreguntas");
  host.innerHTML=state.questions.map((q,i)=>`
    <article class="encuesta-cloud-question" data-question-index="${i}">
      <div class="encuesta-cloud-question-grid">
        <div><label>Pregunta ${i+1}</label><textarea data-question-field="texto" maxlength="240">${esc(q.texto)}</textarea></div>
        <div><label>Tipo de respuesta</label><select data-question-field="tipo"><option value="texto" ${q.tipo==="texto"?"selected":""}>Texto breve</option><option value="texto_largo" ${q.tipo==="texto_largo"?"selected":""}>Texto largo</option><option value="escala" ${q.tipo==="escala"?"selected":""}>Escala 1 a 5</option><option value="opcion_unica" ${q.tipo==="opcion_unica"?"selected":""}>Una opción</option><option value="opcion_multiple" ${q.tipo==="opcion_multiple"?"selected":""}>Varias opciones</option></select></div>
      </div>
      ${["opcion_unica","opcion_multiple"].includes(q.tipo)?'<div class="form-group"><label>Opciones · una por línea</label><textarea data-question-field="opciones">'+esc((q.opciones||[]).join("\n"))+'</textarea></div>':""}
      <label><input type="checkbox" data-question-field="obligatoria" ${q.obligatoria!==false?"checked":""} style="width:auto"> Obligatoria</label>
      <div class="encuesta-cloud-question-actions"><button type="button" class="btn-secundario" data-delete-question="${i}">Eliminar pregunta</button></div>
    </article>`).join("");
  renderPreview();
}
function readQuestionInputs(){
  document.querySelectorAll(".encuesta-cloud-question").forEach(card=>{
    const i=Number(card.dataset.questionIndex),q=state.questions[i];if(!q)return;
    card.querySelectorAll("[data-question-field]").forEach(el=>{
      const key=el.dataset.questionField;
      if(key==="obligatoria")q.obligatoria=el.checked;
      else if(key==="opciones")q.opciones=el.value.split("\n").map(x=>x.trim()).filter(Boolean);
      else q[key]=el.value;
    });
  });
}
function renderPreview(){
  const host=$("encuestaCloudPreview");if(!host)return;
  host.innerHTML=state.questions.map((q,i)=>'<div class="encuesta-cloud-preview-item"><strong>'+esc(q.texto||("Pregunta "+(i+1)))+'</strong><div>'+esc(({texto:"Respuesta breve",texto_largo:"Respuesta extensa",escala:"Escala de 1 a 5",opcion_unica:"Elegir una opción",opcion_multiple:"Elegir varias opciones"})[q.tipo]||"Respuesta")+(q.obligatoria!==false?" · Obligatoria":" · Opcional")+'</div>'+(q.opciones?.length?'<small>'+q.opciones.map(esc).join(" · ")+'</small>':"")+'</div>').join("")||"<p>Agregá preguntas para ver la vista previa.</p>";
}
async function loadRecipientMode(){
  const mode=$("encuestaCloudModo").value;
  state.mode=mode;
  $("encuestaCloudFechaWrap").hidden=mode!=="asistencia";
  $("encuestaCloudEstadoWrap").hidden=mode!=="asistencia";
  if(mode==="division"){state.recipients=state.roster.map(p=>p.id);renderRoster(state.recipients);}
  else if(mode==="manual"){renderRoster(state.recipients);}
  else{
    const date=$("encuestaCloudFecha").value;
    if(!date){renderRoster([]);return;}
    try{const ids=await loadAttendanceRecipients(state.category,date,$("encuestaCloudEstadoAsistencia").value);state.recipients=ids.filter(id=>state.roster.some(p=>p.id===id));renderRoster(state.recipients);}
    catch(error){setFormError("No se pudo consultar la asistencia: "+error.message);}
  }
}
function setFormError(message){$("encuestaCloudFormError").textContent=message||"";}
function newQuestion(){return{id:crypto.randomUUID?crypto.randomUUID():"q-"+Date.now()+"-"+Math.random().toString(36).slice(2),texto:"",tipo:"texto",opciones:[],obligatoria:true};}
async function openEditor(survey=null){
  if(!canManage)throw new Error("Tu perfil no puede crear ni editar encuestas.");
  state.category=$("encuestaCloudCategoria").value;assertCategory(state.category);
  state.editId=survey?.id||null;
  state.questions=survey?(survey.preguntas||[]).map(q=>({...q,opciones:Array.isArray(q.opciones)?q.opciones:[]})):[newQuestion()];
  $("encuestaCloudModalTitulo").textContent=survey?"Editar encuesta":"Nueva encuesta";
  $("encuestaCloudTitulo").value=survey?.titulo||"";
  $("encuestaCloudPrivacidad").value=survey?.privacidad||"identificada";
  $("encuestaCloudModo").value=survey?.modoDestinatarios||"division";
  $("encuestaCloudFecha").value=survey?.fechaAsistencia||state.attendanceDate;
  state.roster=await loadRoster(state.category);
  state.recipients=survey?(survey.destinatarios||[]):state.roster.map(p=>p.id);
  if(state.mode==="manual")state.recipients=survey?.destinatarios||[];
  await loadRecipientMode();
  if(survey){state.recipients=survey.destinatarios||[];renderRoster(state.recipients);}
  renderQuestions();setFormError("");
  $("modalEncuestaCloud").classList.add("activo");
}
function closeEditor(){$("modalEncuestaCloud").classList.remove("activo");}
function validateSurvey(){
  readQuestionInputs();
  const title=$("encuestaCloudTitulo").value.trim();
  const ids=selectedIds();
  if(title.length<3)throw new Error("El título debe tener al menos 3 caracteres.");
  if(!ids.length)throw new Error("Seleccioná al menos una destinataria.");
  if(ids.length>500)throw new Error("Una encuesta no puede superar 500 destinatarias.");
  if(!state.questions.length||state.questions.length>20)throw new Error("La encuesta debe tener entre 1 y 20 preguntas.");
  state.questions.forEach((q,i)=>{
    if(String(q.texto||"").trim().length<3)throw new Error("La pregunta "+(i+1)+" debe tener al menos 3 caracteres.");
    if(["opcion_unica","opcion_multiple"].includes(q.tipo)){
      q.opciones=[...new Set((q.opciones||[]).map(x=>String(x).trim()).filter(Boolean))];
      if(q.opciones.length<2)throw new Error("La pregunta "+(i+1)+" necesita al menos dos opciones distintas.");
      if(q.opciones.length>20)throw new Error("La pregunta "+(i+1)+" supera las 20 opciones.");
    }
  });
  return {titulo:title,categoria:state.category,destinatarios:ids,modoDestinatarios:$("encuestaCloudModo").value,fechaAsistencia:$("encuestaCloudModo").value==="asistencia"?$("encuestaCloudFecha").value:"",privacidad:$("encuestaCloudPrivacidad").value,preguntas:state.questions.map(q=>({...q,texto:q.texto.trim()}))};
}
async function saveSurvey(){
  if(!canManage)throw new Error("No tenés permisos para publicar encuestas.");
  const data=validateSurvey(),id=state.editId||("enc_"+uid().replace(/-/g,""));
  const ref=doc(db,"torito_encuestas",id);
  if(state.editId){
    await runTransaction(db,async tx=>{
      const snap=await tx.get(ref);if(!snap.exists())throw new Error("La encuesta ya no existe.");
      const old=snap.data()||{};
      if(old.tieneRespuestas===true)throw new Error("La encuesta ya recibió respuestas y quedó bloqueada para conservar su integridad.");
      const revision=Number(old._syncRevision)||0;
      tx.update(ref,{...data,actualizadoEn:serverTimestamp(),_syncRevision:revision+1});
    });
  }else{
    await setDoc(ref,{...data,estado:"publicada",creadaPor:String(profile.usuario||profile.nombre||""),creadaEn:serverTimestamp(),actualizadoEn:serverTimestamp(),tieneRespuestas:false,_syncRevision:1,version:1});
  }
  closeEditor();await loadSurveys();
}
async function loadSurveys(){
  const category=$("encuestaCloudCategoria").value;state.category=category;
  if(!category){$("encuestaCloudLista").innerHTML="<p>Tu perfil no tiene divisiones habilitadas.</p>";return;}
  try{
    let snap;
    if(isPlayer){
      if(!playerId)throw new Error("Tu cuenta todavía no está vinculada a una jugadora.");
      snap=await getDocs(query(collection(db,"torito_encuestas"),where("categoria","==",category),where("destinatarios","array-contains",playerId)));
    }else{
      assertCategory(category);
      snap=await getDocs(query(collection(db,"torito_encuestas"),where("categoria","==",category)));
    }
    state.surveys=snap.docs.map(d=>({id:d.id,...d.data()})).filter(s=>s.estado==="publicada").sort((a,b)=>Number(b.creadaEn?.seconds||0)-Number(a.creadaEn?.seconds||0));
    await renderSurveyCards();
    setStatus(state.surveys.length?state.surveys.length+" encuesta(s) sincronizada(s).":"No hay encuestas publicadas para esta división.");
  }catch(error){setStatus("No se pudieron cargar las encuestas: "+error.message,true);}
}
async function renderSurveyCards(){
  const host=$("encuestaCloudLista");
  if(!state.surveys.length){host.innerHTML="<p>No hay encuestas disponibles.</p>";return;}
  const cards=[];
  for(const s of state.surveys){
    const marker=isPlayer&&playerId?await getDoc(doc(db,"torito_encuestas",s.id,"participacion",playerId)):null;
    const responseCount=!isPlayer&&canManage?(await getDocs(collection(db,"torito_encuestas",s.id,"respuestas"))).size:null;
    cards.push(`<article class="encuesta-cloud-card" data-survey-card="${esc(s.id)}"><span class="privacy">${s.privacidad==="anonima"?"Anónima":"Identificada"}</span><h4>${esc(s.titulo)}</h4><p>${esc(s.categoria)} · ${(s.preguntas||[]).length} pregunta(s) · ${(s.destinatarios||[]).length} destinataria(s)</p><p>${s.tieneRespuestas?"Respuestas recibidas":"Sin respuestas todavía"}${responseCount!==null?" · "+responseCount+" respuesta(s)":""}</p><div class="encuesta-cloud-card-actions">${isPlayer?(marker?.exists()?"<button type=\"button\" disabled>✓ Respondida</button>":'<button type="button" data-answer="'+esc(s.id)+'">Responder</button>'):(canManage?'<button type="button" data-results="'+esc(s.id)+'">Ver resultados</button><button type="button" data-edit="'+esc(s.id)+'" '+(s.tieneRespuestas?"disabled":"")+'>Editar preguntas</button>':"")}</div><div class="encuesta-cloud-results" data-results-host="${esc(s.id)}" hidden></div></article>`);
  }
  host.innerHTML=cards.join("");
}
function renderResponseForm(survey){
  $("encuestaCloudResponderTitulo").textContent=survey.titulo;
  $("encuestaCloudResponderError").textContent="";
  $("encuestaCloudResponderCampos").innerHTML=(survey.preguntas||[]).map((q,i)=>{
    const id=esc(q.id),name="answer_"+id,label=esc(q.texto);
    if(q.tipo==="escala")return '<div class="form-group"><label>'+label+(q.obligatoria!==false?" *":"")+'</label><select name="'+name+'" '+(q.obligatoria!==false?"required":"")+'><option value="">Seleccioná</option>'+[1,2,3,4,5].map(n=>'<option value="'+n+'">'+n+'</option>').join("")+'</select></div>';
    if(q.tipo==="opcion_unica"||q.tipo==="opcion_multiple")return '<fieldset class="form-group"><legend>'+label+(q.obligatoria!==false?" *":"")+'</legend>'+(q.opciones||[]).map((o,n)=>'<label class="opcion-check-label"><input type="'+(q.tipo==="opcion_unica"?"radio":"checkbox")+'" name="'+name+'" value="'+esc(o)+'"> '+esc(o)+'</label>').join("")+'</fieldset>';
    if(q.tipo==="texto_largo")return '<div class="form-group"><label>'+label+(q.obligatoria!==false?" *":"")+'</label><textarea name="'+name+'" maxlength="2000" '+(q.obligatoria!==false?"required":"")+'></textarea></div>';
    return '<div class="form-group"><label>'+label+(q.obligatoria!==false?" *":"")+'</label><input name="'+name+'" maxlength="500" '+(q.obligatoria!==false?"required":"")+'></div>';
  }).join("");
  $("modalResponderCloud").dataset.surveyId=survey.id;
  $("modalResponderCloud").classList.add("activo");
}
async function submitResponse(event){
  event.preventDefault();
  const surveyId=$("modalResponderCloud").dataset.surveyId,survey=state.surveys.find(s=>s.id===surveyId);
  if(!survey||!isPlayer||!playerId)throw new Error("No se pudo validar la encuesta o la jugadora.");
  const answers={};
  (survey.preguntas||[]).forEach(q=>{
    const name="answer_"+q.id,els=[...$("encuestaCloudResponderCampos").querySelectorAll('[name="'+CSS.escape(name)+'"]')];
    let value;
    if(q.tipo==="opcion_multiple")value=els.filter(e=>e.checked).map(e=>e.value);
    else if(q.tipo==="opcion_unica")value=els.find(e=>e.checked)?.value||"";
    else value=els[0]?.value?.trim()||"";
    if(q.obligatoria!==false&&(!value||(Array.isArray(value)&&!value.length)))throw new Error("Completá la pregunta: "+q.texto);
    answers[q.id]=value;
  });
  const surveyRef=doc(db,"torito_encuestas",surveyId),markerRef=doc(db,"torito_encuestas",surveyId,"participacion",playerId),responseRef=doc(collection(db,"torito_encuestas",surveyId,"respuestas"));
  const privacy=survey.privacidad==="anonima"?"anonima":"identificada";
  const responseData={encuestaId:surveyId,privacidad:privacy,respuestas:answers,creadaEn:serverTimestamp(),...(privacy==="identificada"?{jugadoraId:playerId,jugadoraNombre:String(profile.nombre||profile.jugadora||profile.usuario||"Jugadora")}:{})};
  await runTransaction(db,async tx=>{
    const surveySnap=await tx.get(surveyRef),markerSnap=await tx.get(markerRef);
    if(!surveySnap.exists())throw new Error("La encuesta ya no está disponible.");
    const live=surveySnap.data()||{};
    if(!(live.destinatarios||[]).includes(playerId))throw new Error("Esta encuesta no está asignada a tu cuenta.");
    if(markerSnap.exists())throw new Error("Ya registraste una respuesta para esta encuesta.");
    tx.update(surveyRef,{tieneRespuestas:true});
    tx.set(responseRef,responseData);
    tx.set(markerRef,{encuestaId:surveyId,responseId:responseRef.id,creadaEn:serverTimestamp()});
  });
  $("modalResponderCloud").classList.remove("activo");
  await loadSurveys();
  setStatus("Respuesta registrada correctamente.");
}
async function showResults(surveyId){
  const survey=state.surveys.find(s=>s.id===surveyId);if(!survey||!canManage)return;
  const host=document.querySelector('[data-results-host="'+CSS.escape(surveyId)+'"]');
  const snap=await getDocs(collection(db,"torito_encuestas",surveyId,"respuestas"));
  const responses=snap.docs.map(d=>d.data()||{});
  host.hidden=false;
  host.innerHTML=responses.length?responses.map((r,i)=>{
    const who=survey.privacidad==="anonima"?"Respuesta anónima "+(i+1):esc(r.jugadoraNombre||"Jugadora");
    const values=(survey.preguntas||[]).map(q=>'<div><b>'+esc(q.texto)+':</b> '+esc(Array.isArray(r.respuestas?.[q.id])?r.respuestas[q.id].join(", "):r.respuestas?.[q.id]??"—")+'</div>').join("");
    return '<article><b>'+who+'</b>'+values+'</article>';
  }).join(""):"Todavía no hay respuestas.";
}
function bindEvents(){
  $("encuestaCloudCategoria").value=state.category;
  $("encuestaCloudCategoria").addEventListener("change",loadSurveys);
  $("encuestaCloudNueva")?.addEventListener("click",()=>openEditor().catch(e=>setStatus(e.message,true)));
  $("encuestaCloudCerrar").addEventListener("click",closeEditor);
  $("encuestaCloudCancelar").addEventListener("click",closeEditor);
  $("encuestaCloudModo").addEventListener("change",()=>{const next=$("encuestaCloudModo").value;if(next==="manual"&&state.mode!=="manual")state.recipients=[];loadRecipientMode().catch(e=>setFormError(e.message));});
  $("encuestaCloudFecha").addEventListener("change",()=>{if($("encuestaCloudModo").value==="asistencia")loadRecipientMode().catch(e=>setFormError(e.message));});
  $("encuestaCloudEstadoAsistencia").addEventListener("change",()=>{if($("encuestaCloudModo").value==="asistencia")loadRecipientMode().catch(e=>setFormError(e.message));});
  $("encuestaCloudRoster").addEventListener("change",updateRecipientCount);
  $("encuestaCloudTodas").addEventListener("click",()=>{document.querySelectorAll("#encuestaCloudRoster input[data-recipient]").forEach(x=>x.checked=true);updateRecipientCount();});
  $("encuestaCloudAgregarPregunta").addEventListener("click",()=>{readQuestionInputs();if(state.questions.length>=20){setFormError("El máximo es 20 preguntas.");return;}state.questions.push(newQuestion());renderQuestions();setFormError("");});
  $("encuestaCloudPreguntas").addEventListener("input",event=>{if(event.target.matches("[data-question-field]")){readQuestionInputs();renderPreview();}});
  $("encuestaCloudPreguntas").addEventListener("change",event=>{if(event.target.matches("[data-question-field]")){readQuestionInputs();renderQuestions();}});
  $("encuestaCloudPreguntas").addEventListener("click",event=>{const button=event.target.closest("[data-delete-question]");if(!button)return;readQuestionInputs();state.questions.splice(Number(button.dataset.deleteQuestion),1);renderQuestions();});
  $("encuestaCloudGuardar").addEventListener("click",async()=>{const button=$("encuestaCloudGuardar");button.disabled=true;try{await saveSurvey();setStatus("Encuesta guardada y sincronizada.");}catch(e){setFormError(e.message||"No se pudo guardar la encuesta.");}finally{button.disabled=false;}});
  $("encuestaCloudLista").addEventListener("click",async event=>{
    const answer=event.target.closest("[data-answer]"),edit=event.target.closest("[data-edit]"),results=event.target.closest("[data-results]");
    try{
      if(answer){const survey=state.surveys.find(s=>s.id===answer.dataset.answer);if(survey)renderResponseForm(survey);}
      if(edit){const survey=state.surveys.find(s=>s.id===edit.dataset.edit);if(survey)await openEditor(survey);}
      if(results)await showResults(results.dataset.results);
    }catch(e){setStatus(e.message||"No se pudo completar la acción.",true);}
  });
  $("encuestaCloudResponderCerrar").addEventListener("click",()=>$("modalResponderCloud").classList.remove("activo"));
  $("encuestaCloudResponderCancelar").addEventListener("click",()=>$("modalResponderCloud").classList.remove("activo"));
  $("encuestaCloudResponderForm").addEventListener("submit",async event=>{
    const button=event.submitter; if(button)button.disabled=true;
    try{await submitResponse(event);}catch(e){$("encuestaCloudResponderError").textContent=e.message||"No se pudo registrar la respuesta.";}
    finally{if(button)button.disabled=false;}
  });
}
async function init(){
  if(!canManage&&!isPlayer){setStatus("Tu perfil no tiene acceso al módulo de encuestas.",true);return;}
  if(isPlayer&&!playerId){setStatus("Falta vincular tu perfil con el ID de jugadora.",true);return;}
  renderShell();bindEvents();await loadSurveys();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>init().catch(e=>setStatus(e.message,true)),{once:true});
else init().catch(e=>setStatus(e.message,true));
