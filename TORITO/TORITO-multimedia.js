import { collection, getDocs, query, where, addDoc, updateDoc, doc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "./TORITO-auth.js?v=20261224-auth4";

const COLLECTION="torito_multimedia_archivos";
const DIVISIONS=["Sub 10","Sub 12","Sub 14","Sub 16","Primera"];
const $=id=>document.getElementById(id);
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const formatBytes=value=>{const n=Number(value)||0;if(n<1024)return n+" B";const units=["KB","MB","GB","TB"];let v=n/1024,i=0;while(v>=1024&&i<units.length-1){v/=1024;i++;}return v.toFixed(1)+" "+units[i];};
const formatDate=value=>{try{const d=value?.toDate?value.toDate():new Date(value);return Number.isNaN(d.getTime())?"Fecha no disponible":d.toLocaleString("es-AR");}catch(_){return "Fecha no disponible";}};
const fileIcon=file=>{const mime=String(file.mimeType||file.type||"").toLowerCase();if(mime.startsWith("image/"))return "▧";if(mime.startsWith("video/"))return "▶";if(mime.startsWith("audio/"))return "♫";if(mime==="application/pdf")return "PDF";if(mime.includes("folder"))return "📁";return "▤";};
const typeMatches=(file,filter)=>{if(!filter)return true;const mime=String(file.mimeType||file.type||"").toLowerCase();if(filter==="image")return mime.startsWith("image/");if(filter==="video")return mime.startsWith("video/");if(filter==="audio")return mime.startsWith("audio/");if(filter==="pdf")return mime==="application/pdf"||/\.pdf$/i.test(file.name||"");return !/^(image|video|audio)\//.test(mime)&&mime!=="application/pdf"&&!/\.pdf$/i.test(file.name||"");};

let profile=null,source="cloud",cloudFiles=[],usbFiles=[],driveFiles=[],driveFolderStack=[],objectUrl=null,uploading=false;
function setStatus(id,message,kind="info"){const el=$(id);if(el){el.textContent=message;el.dataset.kind=kind;}}
function currentDriveFolder(){return driveFolderStack[driveFolderStack.length-1]||null;}
function fillCategories(){
  const select=$("mmCategory");
  const categories=profile?.rol==="admin"?DIVISIONS:(profile?.categorias||[]).filter(x=>DIVISIONS.includes(x));
  select.innerHTML=categories.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join("");
  if(!categories.length){select.innerHTML='<option value="">Sin división habilitada</option>';select.disabled=true;}
}
function renderDriveStatus(){
  const state=window.TORITO_DRIVE?.getStatus?.()||{};
  $("mmDriveClientId").value=state.clientId||"";
  setStatus("mmDriveStatus",!state.configured?"Falta configurar el Client ID OAuth de Google.":state.connected?"Drive conectado en esta pestaña.":"Client ID configurado; falta conectar la cuenta.",state.connected?"ok":"warn");
}
function renderUsbStatus(){
  const state=window.TORITO_USB_GLOBAL?.getStatus?.()||{};
  setStatus("mmUsbStatus",state.connected?"USB/SSD conectado · "+(state.records||0)+" registros indexados.":"USB/SSD no conectado. La nube y Drive siguen disponibles.",state.connected?"ok":"warn");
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
    cloudFiles=snap.docs.map(d=>({id:d.id,...d.data(),source:"cloud"})).sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||"")));
    renderFiles();setStatus("mmListStatus",cloudFiles.length+" archivo(s) indexado(s) en la nube TORITO.", "ok");
  }catch(error){
    cloudFiles=[];renderFiles();setStatus("mmListStatus","No se pudo consultar el índice de multimedia en Firestore. Revisá las reglas y la conexión. "+(error.message||error),"error");
  }
}
async function loadUsb(){
  const api=window.TORITO_USB_GLOBAL;
  if(!api){setStatus("mmListStatus","El gestor USB todavía se está cargando. Volvé a actualizar en unos segundos.","warn");return;}
  try{
    const result=await api.listFiles({askPermission:false,maxFiles:2000,maxDepth:8});
    usbFiles=result.files||[];renderFiles();
    setStatus("mmListStatus",usbFiles.length+" archivo(s) encontrados en el USB/SSD."+(result.truncated?" Se alcanzó el límite de exploración; conectá una carpeta más específica o filtrá el contenido.":""),"ok");
  }catch(error){usbFiles=[];renderFiles();setStatus("mmListStatus",error.message||"No se pudo explorar el USB/SSD.","warn");}
}
async function loadDrive(){
  const api=window.TORITO_DRIVE;
  const state=api?.getStatus?.()||{};
  if(!state.connected){driveFiles=[];renderFiles();setStatus("mmListStatus","Conectá Google Drive para explorar la carpeta TORITO/MULTIMEDIA.","warn");return;}
  try{
    if(!driveFolderStack.length){const folder=await api.ensureFolderPath("MULTIMEDIA");driveFolderStack=[{id:folder.id,name:"MULTIMEDIA"}];}
    const folder=currentDriveFolder(),all=[];let token=null,pages=0,result;
    do{result=await api.listFiles(folder.id,token);all.push(...(result.files||[]));token=result.nextPageToken||null;pages++;}while(token&&pages<5);
    driveFiles=all.map(f=>({...f,source:"drive",isFolder:f.mimeType==="application/vnd.google-apps.folder"}));
    renderFiles();setStatus("mmListStatus",driveFiles.length+" elemento(s) en Google Drive · TORITO/"+driveFolderStack.map(x=>x.name).join("/"),"ok");
  }catch(error){driveFiles=[];renderFiles();setStatus("mmListStatus","No se pudo explorar Google Drive: "+(error.message||error),"error");}
}
function currentItems(){return source==="cloud"?cloudFiles:source==="usb"?usbFiles:driveFiles;}
function renderBreadcrumb(){
  const el=$("mmBreadcrumb");
  if(source!=="drive"){el.textContent=source==="cloud"?"Índice de archivos de TORITO":source==="usb"?"USB / SSD · raíz del dispositivo":"";return;}
  el.innerHTML=driveFolderStack.map((item,index)=>'<span>›</span><button type="button" data-crumb="'+index+'">'+esc(item.name)+'</button>').join("");
  el.querySelectorAll("[data-crumb]").forEach(button=>button.addEventListener("click",()=>{driveFolderStack=driveFolderStack.slice(0,Number(button.dataset.crumb)+1);loadDrive();}));
}
function renderFiles(){
  renderBreadcrumb();
  const queryText=$("mmSearch").value.trim().toLowerCase(),filter=$("mmType").value;
  const items=currentItems().filter(file=>(String(file.name||file.nombre||"").toLowerCase().includes(queryText))&&typeMatches(file,filter));
  const container=$("mmFiles");
  if(!items.length){container.innerHTML='<div class="mm-empty">No hay archivos para mostrar con estos filtros.</div>';return;}
  container.innerHTML=items.map((file,index)=>{
    const name=file.name||file.nombre||"Archivo sin nombre";
    const meta=source==="cloud"?(String(file.categoria||"Sin división")+" · "+String((file.destinos||[]).join(", ")||"Sin destino binario")+" · "+formatDate(file.createdAt)):
      (formatBytes(file.size)+" · "+formatDate(file.modifiedTime||file.lastModified));
    const folder=file.isFolder;
    const action=folder?'<button type="button" data-open-folder="'+index+'">Abrir carpeta</button>':'<button type="button" data-open-file="'+index+'">Previsualizar</button>';
    const external=source==="drive"&&file.webViewLink?'<a href="'+esc(file.webViewLink)+'" target="_blank" rel="noopener noreferrer">Abrir en Drive</a>':"";
    return '<article class="mm-file"><div class="mm-file-top"><div class="mm-file-icon">'+fileIcon(file)+'</div><div class="mm-file-name">'+esc(name)+'</div></div><div class="mm-file-meta">'+esc(meta)+'</div><div class="mm-file-actions">'+action+external+'</div></article>';
  }).join("");
  container.querySelectorAll("[data-open-file]").forEach(button=>button.addEventListener("click",()=>openItem(items[Number(button.dataset.openFile)])));
  container.querySelectorAll("[data-open-folder]").forEach(button=>button.addEventListener("click",()=>{const item=items[Number(button.dataset.openFolder)];if(item){driveFolderStack.push({id:item.id,name:item.name});loadDrive();}}));
}
function closePreview(){
  $("mmPreview").hidden=true;$("mmPreviewBody").innerHTML="";
  if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}
}
async function openItem(file){
  if(source==="drive"&&file.isFolder){driveFolderStack.push({id:file.id,name:file.name});await loadDrive();return;}
  let blob=null;
  try{
    if(source==="drive")blob=await window.TORITO_DRIVE.downloadFile(file.id);
    else if(source==="usb")blob=await window.TORITO_USB_GLOBAL.getFile(file.path);
    else if(file.driveFileId)blob=await window.TORITO_DRIVE.downloadFile(file.driveFileId);
    else if(file.usbPath)blob=await window.TORITO_USB_GLOBAL.getFile(file.usbPath);
    else throw new Error("Este registro solo contiene metadatos y no tiene una copia binaria vinculada.");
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
  const record={nombre:file.name,mimeType:file.type||"application/octet-stream",size:file.size||0,categoria:category,destinos:destinations,createdAt:new Date().toISOString(),estado:"procesando",createdBy:profile?.usuario||profile?.nombre||"usuario"};
  let cloudRef=null,usbPath="",usbCode="",driveFile=null;const errors=[];
  if(destinations.includes("cloud")){
    try{cloudRef=await addDoc(collection(db,COLLECTION),record);}
    catch(error){errors.push("Nube: "+(error.message||error));}
  }
  if(destinations.includes("usb")){
    try{
      const result=await window.TORITO_USB_GLOBAL.addFiles([file],file.name,"multimedia:"+category);
      const stored=result?.files?.[0];usbPath=stored?stored.folder+"/"+stored.storedAs:"";
      usbCode=result?.code||"";
    }catch(error){errors.push("USB: "+(error.message||error));}
  }
  if(destinations.includes("drive")){
    try{driveFile=await window.TORITO_DRIVE.uploadFile(file,"MULTIMEDIA/"+category);}
    catch(error){errors.push("Drive: "+(error.message||error));}
  }
  const successful=[];
  if(destinations.includes("cloud")&&cloudRef)successful.push("cloud");
  if(destinations.includes("usb")&&usbPath)successful.push("usb");
  if(destinations.includes("drive")&&driveFile?.id)successful.push("drive");
  if(cloudRef){
    try{
      await updateDoc(doc(db,COLLECTION,cloudRef.id),{
        estado:errors.length?"parcial":"guardado",
        destinosCompletados:successful,
        usbPath:usbPath||null,usbRecordCode:usbCode||null,
        driveFileId:driveFile?.id||null,driveUrl:driveFile?.webViewLink||null,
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
  if($("mmSaveDrive").checked)destinations.push("drive");
  if(!destinations.length){setStatus("mmUploadStatus","Elegí al menos un destino de almacenamiento.","warn");return;}
  if(destinations.includes("usb")&&!window.TORITO_USB_GLOBAL?.getStatus?.().connected){setStatus("mmUploadStatus","Conectá el USB/SSD antes de guardar en ese destino. Los otros destinos no se iniciaron.","warn");return;}
  if(destinations.includes("drive")&&!window.TORITO_DRIVE?.getStatus?.().connected){setStatus("mmUploadStatus","Conectá Google Drive antes de guardar en ese destino. Los otros destinos no se iniciaron.","warn");return;}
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
    if(source==="drive")await loadDrive();
  }finally{uploading=false;$("mmUploadButton").disabled=false;}
}
function changeSource(next){
  source=next;
  document.querySelectorAll(".mm-tab").forEach(button=>{
    const active=button.dataset.source===source;button.classList.toggle("active",active);button.setAttribute("aria-selected",String(active));
  });
  if(source==="cloud")loadCloud();else if(source==="usb")loadUsb();else{driveFolderStack=[];loadDrive();}
}
$("mmUploadButton").addEventListener("click",()=>uploadSelected().catch(error=>setStatus("mmUploadStatus",error.message||"Falló la carga.","error")));
$("mmClearUpload").addEventListener("click",()=>{$("mmUploadFiles").value="";setStatus("mmUploadStatus","Selección limpiada.");});
$("mmConnectUsb").addEventListener("click",async()=>{try{await window.TORITO_USB_GLOBAL?.connect?.();renderUsbStatus();await loadUsb();}catch(error){setStatus("mmUsbStatus",error.message||"No se pudo conectar el USB.","error");}});
$("mmRefreshUsb").addEventListener("click",async()=>{renderUsbStatus();await loadUsb();});
$("mmConnectDrive").addEventListener("click",async()=>{
  try{window.TORITO_DRIVE.setClientId($("mmDriveClientId").value);setStatus("mmDriveStatus","Solicitando autorización a Google…");await window.TORITO_DRIVE.connect();renderDriveStatus();if(source==="drive")await loadDrive();}
  catch(error){setStatus("mmDriveStatus",error.message||"No se pudo conectar Drive.","error");}
});
$("mmDisconnectDrive").addEventListener("click",()=>{window.TORITO_DRIVE?.disconnect?.();renderDriveStatus();});
$("mmRefresh").addEventListener("click",()=>{if(source==="cloud")loadCloud();else if(source==="usb")loadUsb();else loadDrive();});
$("mmSearch").addEventListener("input",renderFiles);$("mmType").addEventListener("change",renderFiles);
document.querySelectorAll(".mm-tab").forEach(button=>button.addEventListener("click",()=>changeSource(button.dataset.source)));
$("mmPreviewClose").addEventListener("click",closePreview);
$("mmPreview").addEventListener("click",event=>{if(event.target===$("mmPreview"))closePreview();});
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!$("mmPreview").hidden)closePreview();});

async function init(){
  try{
    profile=window.TORITO_PERMISOS||await window.TORITO_PERMISOS_READY;
    if(!profile){document.querySelector(".mm-main").innerHTML='<section class="mm-card"><h2>Acceso restringido</h2><p>No se pudo validar tu perfil de TORITO.</p><a href="TORITO-Pagina Principal.html">Volver al inicio</a></section>';return;}
    if(profile.rol==="jugadora"){document.querySelector(".mm-main").innerHTML='<section class="mm-card"><h2>Acceso restringido</h2><p>Multimedia está disponible para el personal autorizado del club.</p><a href="TORITO-Pagina Principal.html">Volver al inicio</a></section>';return;}
    fillCategories();renderUsbStatus();renderDriveStatus();
    if(profile.puedeEditar===false){
      const uploadCard=$("mmUploadCard");
      if(uploadCard)uploadCard.hidden=true;
      setStatus("mmUploadStatus","Tu perfil tiene permisos de solo lectura para Multimedia.","warn");
    }
    await loadCloud();
  }catch(error){setStatus("mmListStatus","No se pudo inicializar Multimedia: "+(error.message||error),"error");}
}
init();