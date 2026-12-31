import { collection, getDocs, query, where, addDoc, updateDoc, doc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "./TORITO-auth.js?v=20261224-auth4";
import { mountVideoAnalysisShared } from "./torito-video-analysis-shared.js?v=1";

const COLLECTION="torito_multimedia_archivos";
const DIVISIONS=["Sub 10","Sub 12","Sub 14","Sub 16","Primera"];
const $=id=>document.getElementById(id);
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const formatBytes=value=>{const n=Number(value)||0;if(n<1024)return n+" B";const units=["KB","MB","GB","TB"];let v=n/1024,i=0;while(v>=1024&&i<units.length-1){v/=1024;i++;}return v.toFixed(1)+" "+units[i];};
const formatDate=value=>{try{const d=value?.toDate?value.toDate():new Date(value);return Number.isNaN(d.getTime())?"Fecha no disponible":d.toLocaleString("es-AR");}catch(_){return "Fecha no disponible";}};
const fileIcon=file=>{const mime=String(file.mimeType||file.type||"").toLowerCase();if(mime.startsWith("image/"))return "▧";if(mime.startsWith("video/"))return "▶";if(mime.startsWith("audio/"))return "♫";if(mime==="application/pdf")return "PDF";return "▤";};
const typeMatches=(file,filter)=>{if(!filter)return true;const mime=String(file.mimeType||file.type||"").toLowerCase();if(filter==="image")return mime.startsWith("image/");if(filter==="video")return mime.startsWith("video/");if(filter==="audio")return mime.startsWith("audio/");if(filter==="pdf")return mime==="application/pdf"||/\.pdf$/i.test(file.name||"");return !/^(image|video|audio)\//.test(mime)&&mime!=="application/pdf"&&!/\.pdf$/i.test(file.name||"");};
const splitRefs=value=>String(value||"").split(",").map(x=>x.trim()).filter(Boolean).slice(0,30);
const fileDate=file=>{const value=file.createdAt||file.modifiedTime||file.lastModified||null;const d=value?.toDate?value.toDate():new Date(value||0);return Number.isNaN(d.getTime())?null:d;};
const fileTags=file=>["jugadoras","ejercicios","entrenamientos","partidos"].flatMap(key=>(Array.isArray(file[key])?file[key]:[]).map(String));
const searchableText=file=>[file.name,file.nombre,file.categoria,file.actividad,file.coleccion,file.comentarioTecnico,...fileTags(file)].join(" ").toLowerCase();
function fillAdvancedFilters(){const categories=profile?.rol==="admin"?DIVISIONS:(profile?.categorias||[]).filter(x=>DIVISIONS.includes(x));$("mmFilterCategory").innerHTML='<option value="">Todas las divisiones</option>'+categories.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join("");}
function refreshCollections(){const values=[...new Set(cloudFiles.map(x=>String(x.coleccion||"").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es"));$("mmCollectionOptions").innerHTML=values.map(x=>'<option value="'+esc(x)+'"></option>').join("");$("mmFilterCollection").innerHTML='<option value="">Todas las colecciones</option>'+values.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join("");}

let profile=null,source="cloud",cloudFiles=[],usbFiles=[],objectUrl=null,uploading=false;
function setStatus(id,message,kind="info"){const el=$(id);if(el){el.textContent=message;el.dataset.kind=kind;}}
function fillCategories(){
  const select=$("mmCategory");
  const categories=profile?.rol==="admin"?DIVISIONS:(profile?.categorias||[]).filter(x=>DIVISIONS.includes(x));
  select.innerHTML=categories.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join("");
  if(!categories.length){select.innerHTML='<option value="">Sin división habilitada</option>';select.disabled=true;}
}
function renderUsbStatus(){
  const state=window.TORITO_USB_GLOBAL?.getStatus?.()||{};
  setStatus("mmUsbStatus",state.connected?"USB/SSD conectado · "+(state.records||0)+" registros indexados.":"USB/SSD no conectado. La nube TORITO sigue disponible.",state.connected?"ok":"warn");
}
async function loadCloud(){
  setStatus("mmListStatus","Consultando archivos registrados en Firestore…");
  try{
    const ref=collection(db,COLLECTION);
    let snap;
    if(profile?.rol==="admin")snap=await getDocs(ref);
    else{
      const categories=(profile?.categorias||[]).filter(x=>DIVISIONS.includes(x));
      if(!categories.length){cloudFiles=[];renderFiles();setStatus("mmListStatus","Tu perfil no tiene divisiones habilitadas para consultar multimedia.","warn");return;}
      snap=await getDocs(query(ref,where("categoria","in",categories)));
    }
    cloudFiles=snap.docs.map(d=>({id:d.id,...d.data(),source:"cloud"})).sort((a,b)=>(fileDate(b)?.getTime()||0)-(fileDate(a)?.getTime()||0));
    refreshCollections();renderFiles();setStatus("mmListStatus",cloudFiles.length+" archivo(s) indexado(s) en la nube TORITO.","ok");
  }catch(error){
    cloudFiles=[];renderFiles();setStatus("mmListStatus","No se pudo consultar el índice de multimedia en Firestore. Revisá las reglas y la conexión. "+(error.message||error),"error");
  }
}
async function loadUsb(){
  const api=window.TORITO_USB_GLOBAL;
  if(!api){setStatus("mmListStatus","El gestor USB todavía se está cargando. Volvé a actualizar en unos segundos.","warn");return;}
  try{
    const result=await api.listFiles({askPermission:false,maxFiles:2000,maxDepth:8});
    const manifest=api.getManifest?.(),metadataByPath=new Map();
    (manifest?.records||[]).forEach(record=>(record.files||[]).forEach(item=>{
      const path=String(item.folder||"")+"/"+String(item.storedAs||"");
      const raw=String(record.reference||"");
      if(!raw.startsWith("multimedia-meta:"))return;
      try{metadataByPath.set(path,JSON.parse(decodeURIComponent(raw.slice(16))));}catch(_){}
    }));
    usbFiles=(result.files||[]).map(file=>({...file,...(metadataByPath.get(file.path)||{})}));renderFiles();
    setStatus("mmListStatus",usbFiles.length+" archivo(s) encontrados en el USB/SSD."+(result.truncated?" Se alcanzó el límite de exploración; conectá una carpeta más específica o filtrá el contenido.":""),"ok");
  }catch(error){usbFiles=[];renderFiles();setStatus("mmListStatus",error.message||"No se pudo explorar el USB/SSD.","warn");}
}
function currentItems(){return source==="cloud"?cloudFiles:usbFiles;}
function renderBreadcrumb(){
  $("mmBreadcrumb").textContent=source==="cloud"?"Índice de archivos de TORITO":"USB / SSD · raíz del dispositivo";
}
function renderFiles(){
  renderBreadcrumb();
  const queryText=$("mmSearch").value.trim().toLowerCase(),filter=$("mmType").value;
  const from=$("mmDateFrom").value?new Date($("mmDateFrom").value+"T00:00:00"):null;
  const to=$("mmDateTo").value?new Date($("mmDateTo").value+"T23:59:59.999"):null;
  const category=$("mmFilterCategory").value,activity=$("mmFilterActivity").value,collection=$("mmFilterCollection").value;
  const items=currentItems().filter(file=>{const date=fileDate(file),text=searchableText(file);return (!queryText||text.includes(queryText))&&typeMatches(file,filter)&&(!from||(date&&date>=from))&&(!to||(date&&date<=to))&&(!category||file.categoria===category)&&(!activity||file.actividad===activity)&&(!collection||file.coleccion===collection);});
  const container=$("mmFiles");
  if(!items.length){container.innerHTML='<div class="mm-empty">No hay archivos para mostrar con estos filtros.</div>';return;}
  container.innerHTML=items.map((file,index)=>{
    const name=file.name||file.nombre||"Archivo sin nombre";
    const meta=source==="cloud"?(String(file.categoria||"Sin división")+" · "+String((file.destinosCompletados||file.destinos||[]).join(", ")||"Solo índice de nube")+" · "+formatDate(file.createdAt)):
      (formatBytes(file.size)+" · "+formatDate(file.modifiedTime||file.lastModified));
    const action='<button type="button" data-open-file="'+index+'">Previsualizar</button>'+(source==="cloud"&&profile?.puedeEditar!==false?'<button type="button" data-edit-comment="'+index+'">Comentario técnico</button>':'');
    const tags=[...fileTags(file).slice(0,8),file.actividad,file.coleccion].filter(Boolean).map(x=>'<span class="mm-tag">'+esc(x)+'</span>').join("");
    const storage=source==="cloud"?'Nube: '+(file.estado||"índice")+' · USB: '+(file.usbPath?"vinculado":"no vinculado"):(file.path||"USB/SSD");
    return '<article class="mm-file"><div class="mm-file-top"><div class="mm-file-icon">'+fileIcon(file)+'</div><div class="mm-file-name">'+esc(name)+'</div></div><div class="mm-file-meta">'+esc(meta)+'<br>'+esc(storage)+'</div><div class="mm-tags">'+tags+'</div>'+(file.comentarioTecnico?'<div class="mm-file-meta">Nota técnica: '+esc(file.comentarioTecnico)+'</div>':'')+'<div class="mm-file-actions">'+action+'</div></article>';
  }).join("");
  container.querySelectorAll("[data-open-file]").forEach(button=>button.addEventListener("click",()=>openItem(items[Number(button.dataset.openFile)])));
  container.querySelectorAll("[data-edit-comment]").forEach(button=>button.addEventListener("click",()=>editTechnicalComment(items[Number(button.dataset.editComment)])));
}
async function editTechnicalComment(file){const next=window.prompt("Comentario técnico (se guarda en la ficha de nube):",String(file.comentarioTecnico||""));if(next===null)return;try{await updateDoc(doc(db,COLLECTION,file.id),{comentarioTecnico:next.trim().slice(0,1200),comentarioActualizadoEn:new Date().toISOString(),comentarioActualizadoPor:profile?.usuario||profile?.nombre||"usuario"});file.comentarioTecnico=next.trim();renderFiles();setStatus("mmListStatus","Comentario técnico actualizado en la nube.","ok");}catch(error){setStatus("mmListStatus","No se pudo guardar el comentario: "+(error.message||error),"error");}}
function closePreview(){
  $("mmPreview").hidden=true;$("mmPreviewBody").innerHTML="";
  if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}
}
async function openItem(file){
  let blob=null;
  try{
    if(source==="usb")blob=await window.TORITO_USB_GLOBAL.getFile(file.path);
    else if(file.usbPath)blob=await window.TORITO_USB_GLOBAL.getFile(file.usbPath);
    else throw new Error("Este registro conserva metadatos en la nube, pero no tiene un archivo binario vinculado al USB. Conectá el dispositivo donde se guardó el original.");
    if(objectUrl)URL.revokeObjectURL(objectUrl);
    objectUrl=URL.createObjectURL(blob);
    const mime=blob.type||file.mimeType||file.mime||"application/octet-stream",body=$("mmPreviewBody");
    $("mmPreviewTitle").textContent=file.name||file.nombre||"Vista previa";
    if(mime.startsWith("image/"))body.innerHTML='<img src="'+objectUrl+'" alt="'+esc(file.name||file.nombre||"Imagen")+'">';
    else if(mime.startsWith("video/"))body.innerHTML='<video src="'+objectUrl+'" controls playsinline></video>';
    else if(mime==="application/pdf")body.innerHTML='<iframe title="Vista previa PDF" src="'+objectUrl+'"></iframe>';
    else body.innerHTML='<a class="mm-button primary" href="'+objectUrl+'" download="'+esc(file.name||file.nombre||"archivo")+'">Descargar archivo</a>';
    $("mmPreview").hidden=false;
  }catch(error){setStatus("mmListStatus",error.message||"No se pudo abrir el archivo.","error");}
}
async function saveOneFile(file,category,destinations){
  const record={nombre:file.name,mimeType:file.type||"application/octet-stream",size:file.size||0,categoria:category,actividad:$("mmActivity").value||"",jugadoras:splitRefs($("mmPlayers").value),ejercicios:splitRefs($("mmExercises").value),entrenamientos:splitRefs($("mmTrainings").value),partidos:splitRefs($("mmMatches").value),coleccion:$("mmCollection").value.trim().slice(0,100),comentarioTecnico:$("mmTechnicalComment").value.trim().slice(0,1200),destinos:destinations,createdAt:new Date().toISOString(),estado:"procesando",createdBy:profile?.usuario||profile?.nombre||"usuario"};
  let cloudRef=null,usbPath="",usbCode="";const errors=[];
  if(destinations.includes("cloud")){
    try{cloudRef=await addDoc(collection(db,COLLECTION),record);}
    catch(error){errors.push("Nube: "+(error.message||error));}
  }
  if(destinations.includes("usb")){
    try{
      const usbMetadata={categoria:category,actividad:record.actividad,coleccion:record.coleccion,comentarioTecnico:record.comentarioTecnico,jugadoras:record.jugadoras,ejercicios:record.ejercicios,entrenamientos:record.entrenamientos,partidos:record.partidos,createdAt:record.createdAt};
      const result=await window.TORITO_USB_GLOBAL.addFiles([file],file.name,"multimedia-meta:"+encodeURIComponent(JSON.stringify(usbMetadata)));
      const stored=result?.files?.[0];usbPath=stored?stored.folder+"/"+stored.storedAs:"";
      usbCode=result?.code||"";
    }catch(error){errors.push("USB: "+(error.message||error));}
  }
  const successful=[];
  if(destinations.includes("cloud")&&cloudRef)successful.push("cloud");
  if(destinations.includes("usb")&&usbPath)successful.push("usb");
  if(cloudRef){
    try{
      await updateDoc(doc(db,COLLECTION,cloudRef.id),{
        estado:errors.length?"parcial":"guardado",
        destinosCompletados:successful,
        usbPath:usbPath||null,usbRecordCode:usbCode||null,
        errores:errors
      });
    }catch(error){errors.push("No se pudo actualizar el estado del índice en Firestore: "+(error.message||error));}
  }
  return {successful,errors};
}
async function uploadSelected(){
  if(uploading)return;
  const files=Array.from($("mmUploadFiles").files||[]);
  if(!files.length){setStatus("mmUploadStatus","Seleccioná al menos un archivo.","warn");return;}
  const category=$("mmCategory").value;
  if(!category){setStatus("mmUploadStatus","Tu perfil no tiene una división disponible para asociar el archivo.","error");return;}
  const destinations=[];
  if($("mmSaveCloud").checked)destinations.push("cloud");
  if($("mmSaveUsb").checked)destinations.push("usb");
  if(!destinations.length){setStatus("mmUploadStatus","Elegí al menos un destino de almacenamiento.","warn");return;}
  if(destinations.includes("usb")&&!window.TORITO_USB_GLOBAL?.getStatus?.().connected){setStatus("mmUploadStatus","Conectá el USB/SSD antes de guardar en ese destino. Los otros destinos no se iniciaron.","warn");return;}
  uploading=true;$("mmUploadButton").disabled=true;
  const summary=[];
  try{
    for(let i=0;i<files.length;i++){
      setStatus("mmUploadStatus","Procesando "+(i+1)+" de "+files.length+": "+files[i].name,"info");
      const result=await saveOneFile(files[i],category,destinations);
      summary.push(files[i].name+": "+(result.successful.length?"guardado en "+result.successful.join(", "):"sin destinos confirmados")+(result.errors.length?" · "+result.errors.join(" | "):""));
    }
    setStatus("mmUploadStatus",summary.join("\n"),summary.every(x=>x.includes("sin destinos confirmados"))?"error":summary.some(x=>x.includes("·"))?"warn":"ok");
    $("mmUploadFiles").value="";
    if(source==="cloud")await loadCloud();
    if(source==="usb")await loadUsb();
  }finally{uploading=false;$("mmUploadButton").disabled=false;}
}
function changeSource(next){
  source=next;
  document.querySelectorAll(".mm-tab").forEach(button=>{
    const active=button.dataset.source===source;button.classList.toggle("active",active);button.setAttribute("aria-selected",String(active));
  });
  if(source==="cloud")loadCloud();else loadUsb();
}
$("mmUploadButton").addEventListener("click",()=>uploadSelected().catch(error=>setStatus("mmUploadStatus",error.message||"Falló la carga.","error")));
$("mmClearUpload").addEventListener("click",()=>{$("mmUploadFiles").value="";setStatus("mmUploadStatus","Selección limpiada.");});
$("mmConnectUsb").addEventListener("click",async()=>{try{await window.TORITO_USB_GLOBAL?.connect?.();renderUsbStatus();await loadUsb();}catch(error){setStatus("mmUsbStatus",error.message||"No se pudo conectar el USB.","error");}});
$("mmRefreshUsb").addEventListener("click",async()=>{renderUsbStatus();await loadUsb();});
$("mmRefresh").addEventListener("click",()=>{if(source==="cloud")loadCloud();else loadUsb();});
["mmSearch","mmType","mmDateFrom","mmDateTo","mmFilterCategory","mmFilterActivity","mmFilterCollection"].forEach(id=>$(id).addEventListener(id==="mmSearch"?"input":"change",renderFiles));
document.querySelectorAll(".mm-tab").forEach(button=>button.addEventListener("click",()=>changeSource(button.dataset.source)));
$("mmPreviewClose").addEventListener("click",closePreview);
$("mmPreview").addEventListener("click",event=>{if(event.target===$("mmPreview"))closePreview();});
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!$("mmPreview").hidden)closePreview();});

async function init(){
  try{
    profile=window.TORITO_PERMISOS||await window.TORITO_PERMISOS_READY;
    if(!profile){document.querySelector(".mm-main").innerHTML='<section class="mm-card"><h2>Acceso restringido</h2><p>No se pudo validar tu perfil de TORITO.</p><a href="TORITO-Pagina Principal.html">Volver al inicio</a></section>';return;}
    if(profile.rol==="jugadora"){document.querySelector(".mm-main").innerHTML='<section class="mm-card"><h2>Acceso restringido</h2><p>Multimedia está disponible para el personal autorizado del club.</p><a href="TORITO-Pagina Principal.html">Volver al inicio</a></section>';return;}
    fillCategories();fillAdvancedFilters();renderUsbStatus();
    if(profile.puedeEditar===false){
      const uploadCard=$("mmUploadCard");
      if(uploadCard)uploadCard.hidden=true;
      setStatus("mmUploadStatus","Tu perfil tiene permisos de solo lectura para Multimedia.","warn");
    }
    await loadCloud();
  }catch(error){setStatus("mmListStatus","No se pudo inicializar Multimedia: "+(error.message||error),"error");}
}
init();
mountVideoAnalysisShared("multimedia");