/* TORITO · Almacenamiento USB/SSD global
 * Un solo gestor compartido por todos los módulos. El USB guarda archivos;
 * Firestore sigue siendo la fuente de verdad para datos y permisos.
 * No exporta automáticamente datos personales o sensibles.
 */
(() => {
  "use strict";
  if (window.TORITO_USB_GLOBAL) return;
  const VERSION = 1;
  const DB = "torito-usb-global-v1";
  const STORE = "handles";
  const ROOTS = ["01_EJERCICIOS","02_RUTINAS","03_MICROCICLOS","04_VIDEOS","05_IMAGENES","06_DOCUMENTOS","07_RESPALDOS","08_PARTIDOS","09_PIZARRAS","10_INFORMES","11_RENDIMIENTOS","12_RECURSOS"];
  const TYPES = {
    ejercicioFisico:["EF","01_EJERCICIOS"], ejercicioTactico:["ET","01_EJERCICIOS"],
    rutina:["RU","02_RUTINAS"], microciclo:["MC","03_MICROCICLOS"], sesion:["SE","03_MICROCICLOS"],
    video:["VI","04_VIDEOS"], imagen:["IM","05_IMAGENES"], documento:["DO","06_DOCUMENTOS"],
    partido:["PA","08_PARTIDOS"], pizarra:["PZ","09_PIZARRAS"], informe:["IN","10_INFORMES"],
    testeo:["TE","11_RENDIMIENTOS"], recurso:["RE","12_RECURSOS"]
  };
  const state = { root:null, manifest:null, busy:false };
  const $ = (id) => document.getElementById(id);
  const clean = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9_-]+/g,"_").replace(/^_+|_+$/g,"").slice(0,48) || "SIN_NOMBRE";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const page = () => {
    const p = (location.pathname.split("/").pop() || "").toLowerCase();
    if (p.includes("biblioteca")) return "biblioteca";
    if (p.includes("gimnasio")) return "gimnasio";
    if (p.includes("planificacion")) return "planificacion";
    if (p.includes("video-analisis")) return "video_analisis";
    if (p.includes("pizarra")) return "pizarra";
    if (p.includes("partidos")) return "partidos";
    if (p.includes("calendario")) return "calendario";
    if (p.includes("informe")) return "informes";
    if (p.includes("estadistica")) return "estadisticas";
    if (p.includes("testeos") || p.includes("tiempos")) return "rendimientos";
    if (p.includes("jugadoras") || p.includes("asistencia")) return "plantel";
    if (p.includes("lesiones") || p.includes("psicologia") || p.includes("encuestas")) return "datos_restringidos";
    return "general";
  };
  const openDB = () => new Promise((resolve,reject) => {
    const r=indexedDB.open(DB,1);
    r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE);};
    r.onsuccess=()=>resolve(r.result); r.onerror=()=>reject(r.error);
  });
  async function saveHandle(handle) {
    const db=await openDB();
    await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).put(handle,"root");tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
    db.close();
  }
  async function loadHandle() {
    try { const db=await openDB(); const value=await new Promise((resolve,reject)=>{const r=db.transaction(STORE).objectStore(STORE).get("root");r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error);});db.close();return value; } catch(_){return null;}
  }
  async function permission(handle,ask=true) {
    if(!handle)return false;
    let p=await handle.queryPermission({mode:"readwrite"});
    if(p!=="granted"&&ask)p=await handle.requestPermission({mode:"readwrite"});
    return p==="granted";
  }
  function notify(msg,kind="info") {
    const el=$("toritoUsbGlobalStatus");
    if(el){el.textContent=msg;el.dataset.kind=kind;}
  }
  async function readManifest() {
    try {
      const h=await state.root.getFileHandle("TORITO_USB_INDEX.json");
      const f=await h.getFile();
      const j=JSON.parse(await f.text());
      if(!j || j.format!=="TORITO_USB_GLOBAL" || !Array.isArray(j.records)) {
        throw new Error("El índice tiene un formato desconocido.");
      }
      return j;
    } catch(error) {
      if(error && error.name==="NotFoundError") {
        return {format:"TORITO_USB_GLOBAL",version:VERSION,createdAt:new Date().toISOString(),records:[]};
      }
      throw new Error("El índice TORITO_USB_INDEX.json existe pero no se pudo leer. No se sobrescribió para proteger el respaldo. Revisá el archivo en 07_RESPALDOS.");
    }
  }
  async function writeManifest() {
    const h=await state.root.getFileHandle("TORITO_USB_INDEX.json",{create:true});
    const w=await h.createWritable();await w.write(JSON.stringify(state.manifest,null,2));await w.close();
  }
  async function connect() {
    if(!window.showDirectoryPicker){notify("Este navegador no permite escribir carpetas USB desde la página. En iPhone/iPad podés elegir archivos, pero para copiarlos al USB usá Archivos.", "warn");return;}
    try {
      const h=await window.showDirectoryPicker({id:"torito-usb-global",mode:"readwrite"});
      if(!await permission(h))throw new Error("No se otorgó permiso de lectura y escritura.");
      state.root=h;await saveHandle(h);
      for(const name of ROOTS)await state.root.getDirectoryHandle(name,{create:true});
      state.manifest=await readManifest();await writeManifest();await render();
      notify("USB/SSD conectado. Las "+ROOTS.length+" carpetas principales se crearon o verificaron automáticamente. Índice "+state.manifest.records.length+" archivos registrados.","ok");
    } catch(e){if(e.name!=="AbortError")notify(e.message||"No se pudo conectar el USB.","error");}
  }
  async function restore() {
    const h=await loadHandle();if(!h)return;
    if(await permission(h,false)){state.root=h;state.manifest=await readManifest();}
    await render();
  }
  async function backupIndex() {
    if(!state.root||!await permission(state.root))throw new Error("Conectá el USB y autorizá escritura.");
    state.manifest=state.manifest||await readManifest();
    const folder=await state.root.getDirectoryHandle("07_RESPALDOS",{create:true});
    const stamp=new Date().toISOString().replace(/[:.]/g,"-");
    const handle=await folder.getFileHandle("TORITO_USB_INDEX_"+stamp+".json",{create:true});
    const writable=await handle.createWritable();
    await writable.write(JSON.stringify(state.manifest,null,2));
    await writable.close();
    notify("Respaldo del índice guardado en 07_RESPALDOS. Los archivos multimedia ya están en sus carpetas.","ok");
  }
  async function prepare() {
    if(!state.root||!await permission(state.root))throw new Error("Conectá el USB y autorizá escritura.");
    for(const name of ROOTS)await state.root.getDirectoryHandle(name,{create:true});
    state.manifest=state.manifest||await readManifest();await writeManifest();
    notify("Estructura global creada. No se movió ni borró ningún archivo.","ok");
  }
  function nextCode(type) {
    const def=TYPES[type]||TYPES.recurso;
    const count=(state.manifest.records||[]).filter(x=>x.type===type).length+1;
    let code=def[0]+"-"+String(count).padStart(3,"0");
    while(state.manifest.records.some(x=>x.code===code)){const n=Number(code.split("-")[1])+1;code=def[0]+"-"+String(n).padStart(3,"0");}
    return code;
  }
  async function addFiles(files,type,recordName) {
    if(!state.root||!await permission(state.root))throw new Error("Conectá el USB y autorizá escritura.");
    await prepare();
    const def=TYPES[type]||TYPES.recurso, code=nextCode(type), label=clean(recordName||files[0]?.name||type);
    const folder=await state.root.getDirectoryHandle(def[1],{create:true});
    const recordFolder=await folder.getDirectoryHandle(code+"_"+label,{create:true});
    const stored=[];
    for(const file of files){
      const name=clean(file.name).slice(0,90)+(file.name.includes(".")?"."+file.name.split(".").pop().toLowerCase():"");
      let storedName=name, suffix=2;
      while(true){try{await recordFolder.getFileHandle(storedName);storedName=name.replace(/(\\.[^.]+)?$/, "_"+suffix+++"$1");}catch(_){break;}}
      const handle=await recordFolder.getFileHandle(storedName,{create:true});
      const writable=await handle.createWritable();await writable.write(file);await writable.close();
      stored.push({name:file.name,storedAs:storedName,size:file.size,mime:file.type||"application/octet-stream",lastModified:file.lastModified||0});
    }
    state.manifest.records.push({code,type,module:page(),folder:def[1]+"/"+code+"_"+label,createdAt:new Date().toISOString(),files:stored});
    await writeManifest();await render();
    notify("Guardado en USB: "+code+" · "+stored.length+" archivo(s).","ok");
  }
  function render() {
    const panel=$("toritoUsbGlobalPanel"),status=$("toritoUsbGlobalStatus");
    if(!panel||!status)return;
    const connected=!!state.root;
    status.textContent=connected?"USB/SSD conectado · "+(state.manifest?.records?.length||0)+" registros":"USB/SSD no conectado";
    status.dataset.kind=connected?"ok":"warn";
    $("toritoUsbGlobalRecords").innerHTML=(state.manifest?.records||[]).slice(-12).reverse().map(r=>'<div class="tug-row"><b>'+esc(r.code)+'</b><span>'+esc(r.type)+' · '+esc(r.module)+'</span><small>'+esc(r.folder)+'</small></div>').join("")||'<p class="tug-muted">Todavía no hay archivos registrados.</p>';
    $("toritoUsbGlobalConnect").textContent=connected?"Cambiar USB/SSD":"Conectar USB/SSD";
  }
  function inject() {
    if(document.getElementById("toritoUsbGlobalLauncher"))return;
    const style=document.createElement("style");
    style.textContent="#toritoUsbGlobalLauncher{position:fixed;right:18px;bottom:18px;z-index:9998;border:0;border-radius:999px;padding:12px 16px;background:#202a35;color:#fff;font-weight:750;box-shadow:0 5px 22px #0003;cursor:pointer}#toritoUsbGlobalPanel{position:fixed;right:18px;bottom:72px;z-index:9999;width:min(390px,calc(100vw - 28px));max-height:78vh;overflow:auto;background:var(--fondo,#fff);color:var(--texto,#202124);border:1px solid var(--borde,#ddd);border-radius:15px;box-shadow:0 12px 40px #0003;padding:16px;font:14px system-ui}#toritoUsbGlobalPanel[hidden]{display:none}.tug-head{display:flex;justify-content:space-between;align-items:center;gap:12px}.tug-actions{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.tug-actions button{border:1px solid var(--borde,#ddd);border-radius:8px;background:var(--superficie,#f7f7f7);color:inherit;padding:9px 11px;cursor:pointer}.tug-row{display:grid;grid-template-columns:80px 1fr;gap:3px 8px;padding:8px 0;border-top:1px solid var(--borde,#eee)}.tug-row small{grid-column:1/-1;color:var(--texto-secundario,#777);overflow-wrap:anywhere}.tug-muted{color:var(--texto-secundario,#777)}#toritoUsbGlobalStatus[data-kind=error]{color:#c0392b}#toritoUsbGlobalStatus[data-kind=ok]{color:#24784a}#toritoUsbGlobalStatus[data-kind=warn]{color:#a56812}";
    document.head.appendChild(style);
    const button=document.createElement("button");button.id="toritoUsbGlobalLauncher";button.type="button";button.textContent="USB / SSD";button.setAttribute("aria-expanded","false");
    const panel=document.createElement("section");panel.id="toritoUsbGlobalPanel";panel.hidden=true;panel.innerHTML='<div class="tug-head"><b>TORITO · Archivos globales</b><button type="button" id="toritoUsbGlobalClose" aria-label="Cerrar">✕</button></div><p id="toritoUsbGlobalStatus" data-kind="warn">Comprobando almacenamiento…</p><div class="tug-actions"><button id="toritoUsbGlobalConnect" type="button">Conectar USB/SSD</button><button id="toritoUsbGlobalAdd" type="button">Guardar archivos</button><button id="toritoUsbGlobalBackup" type="button">Respaldar índice</button></div><label>Tipo de material<select id="toritoUsbGlobalType" style="display:block;width:100%;padding:9px;margin:6px 0 10px"><option value="ejercicioFisico">Ejercicio físico</option><option value="ejercicioTactico">Ejercicio táctico</option><option value="rutina">Rutina</option><option value="microciclo">Microciclo</option><option value="sesion">Sesión</option><option value="video">Video</option><option value="imagen">Imagen</option><option value="documento">Documento</option><option value="partido">Partido</option><option value="pizarra">Pizarra</option><option value="informe">Informe</option><option value="testeo">Testeo / rendimiento</option><option value="recurso">Recurso general</option></select></label><label>Nombre o referencia<input id="toritoUsbGlobalName" type="text" placeholder="Ej.: Movilidad dinámica" style="display:block;width:100%;padding:9px;margin:6px 0 10px"></label><input id="toritoUsbGlobalFiles" type="file" multiple accept="image/*,video/*,application/pdf,.doc,.docx,.xls,.xlsx,.csv" hidden><div id="toritoUsbGlobalRecords"></div><p class="tug-muted" style="font-size:12px">El USB guarda archivos. Los datos y permisos siguen en Firestore. No se exportan automáticamente datos personales o sensibles.</p>';
    document.body.append(button,panel);
    button.addEventListener("click",()=>{panel.hidden=!panel.hidden;button.setAttribute("aria-expanded",String(!panel.hidden));});
    $("toritoUsbGlobalClose").addEventListener("click",()=>{panel.hidden=true;button.setAttribute("aria-expanded","false");});
    $("toritoUsbGlobalConnect").addEventListener("click",connect);
    $("toritoUsbGlobalAdd").addEventListener("click",()=>{if(!state.root){notify("Primero conectá el USB/SSD.","warn");return;}$("toritoUsbGlobalFiles").click();});\n    $("toritoUsbGlobalBackup").addEventListener("click",()=>backupIndex().catch(e=>notify(e.message,"error")));
    $("toritoUsbGlobalFiles").addEventListener("change",async e=>{const files=Array.from(e.target.files||[]);e.target.value="";if(!files.length)return;try{await addFiles(files,$("toritoUsbGlobalType").value,$("toritoUsbGlobalName").value);}catch(err){notify(err.message||"No se pudieron guardar los archivos.","error");}});
    render();restore();
  }
  window.TORITO_USB_GLOBAL={
    version:VERSION,types:Object.keys(TYPES),connect,prepare,backupIndex,backupIndex,
    addFiles:(files,type,recordName)=>addFiles(Array.from(files||[]),type,recordName),
    getManifest:()=>state.manifest?JSON.parse(JSON.stringify(state.manifest)):null,
    getStatus:()=>({connected:!!state.root,records:state.manifest?.records?.length||0,module:page()})
  };
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",inject,{once:true});else inject();
})();