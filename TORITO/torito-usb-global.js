/* TORITO · Gestor multimedia global USB/SSD
 * Se carga desde TORITO-layout.js en todos los módulos.
 * Los archivos originales nunca se mueven ni eliminan: se COPIAN al USB.
 * Firestore conserva datos y permisos; el USB conserva multimedia.
 */
(() => {
  "use strict";
  if (window.TORITO_USB_GLOBAL) return;
  const VERSION = 2;
  const DB = "torito-usb-global-v1";
  const STORE = "handles";
  const ROOTS = ["01_EJERCICIOS","02_RUTINAS","03_MICROCICLOS","04_VIDEOS","05_IMAGENES","06_DOCUMENTOS","07_RESPALDOS","08_PARTIDOS","09_PIZARRAS","10_INFORMES","11_RENDIMIENTOS","12_RECURSOS"];
  const MODULES = {
    biblioteca:["01_EJERCICIOS","Ejercicios"], gimnasio:["02_RUTINAS","Gimnasio y rutinas"],
    planificacion:["03_MICROCICLOS","Planificación"], calendario:["03_MICROCICLOS","Calendario"],
    partidos:["08_PARTIDOS","Partidos"], pizarra:["09_PIZARRAS","Pizarra táctica"],
    video_analisis:["08_PARTIDOS","Video análisis"], informes:["10_INFORMES","Informes"],
    estadisticas:["11_RENDIMIENTOS","Estadísticas"], rendimientos:["11_RENDIMIENTOS","Rendimientos"],
    plantel:["12_RECURSOS","Plantel"], general:["12_RECURSOS","Material general"]
  };
  const state = {root:null,manifest:null,busy:false};
  const $ = id => document.getElementById(id);
  const clean = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().replace(/[^A-Z0-9_-]+/g,"_").replace(/^_+|_+$/g,"").slice(0,56) || "SIN_NOMBRE";
  const esc = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const page = () => {
    const p=(location.pathname.split("/").pop()||"").toLowerCase();
    if(p.includes("biblioteca"))return "biblioteca";
    if(p.includes("gimnasio"))return "gimnasio";
    if(p.includes("planificacion"))return "planificacion";
    if(p.includes("calendario"))return "calendario";
    if(p.includes("video-analisis"))return "video_analisis";
    if(p.includes("pizarra"))return "pizarra";
    if(p.includes("partidos"))return "partidos";
    if(p.includes("informe"))return "informes";
    if(p.includes("estadistica"))return "estadisticas";
    if(p.includes("testeos")||p.includes("tiempos"))return "rendimientos";
    if(p.includes("jugadoras")||p.includes("asistencia"))return "plantel";
    return "general";
  };
  const moduleInfo = () => MODULES[page()] || MODULES.general;
  const openDB = () => new Promise((resolve,reject)=>{
    const req=indexedDB.open(DB,1);
    req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE);};
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
  async function saveHandle(handle){
    const db=await openDB();
    await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).put(handle,"root");tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
    db.close();
  }
  async function loadHandle(){
    try{const db=await openDB();const value=await new Promise((resolve,reject)=>{const req=db.transaction(STORE).objectStore(STORE).get("root");req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error);});db.close();return value;}catch(_){return null;}
  }
  async function permission(handle,ask=true,mode="readwrite"){
    if(!handle)return false;
    let p=await handle.queryPermission({mode});
    if(p!=="granted"&&ask)p=await handle.requestPermission({mode});
    return p==="granted";
  }
  function notify(message,kind="info"){
    const el=$("toritoUsbGlobalStatus");
    if(el){el.textContent=message;el.dataset.kind=kind;}
  }
  async function readManifest(){
    try{
      const h=await state.root.getFileHandle("TORITO_USB_INDEX.json");
      const j=JSON.parse(await (await h.getFile()).text());
      if(!j||j.format!=="TORITO_USB_GLOBAL"||!Array.isArray(j.records))throw new Error("Formato de índice no reconocido.");
      return j;
    }catch(error){
      if(error?.name==="NotFoundError")return {format:"TORITO_USB_GLOBAL",version:VERSION,createdAt:new Date().toISOString(),records:[]};
      throw new Error("No se pudo leer TORITO_USB_INDEX.json. No se sobrescribió para proteger el índice existente.");
    }
  }
  async function writeManifest(){
    const h=await state.root.getFileHandle("TORITO_USB_INDEX.json",{create:true});
    const w=await h.createWritable();await w.write(JSON.stringify(state.manifest,null,2));await w.close();
  }
  async function ensureRoots(){for(const name of ROOTS)await state.root.getDirectoryHandle(name,{create:true});}
  async function connect(){
    if(!window.showDirectoryPicker){notify("Este navegador no permite escribir directamente en carpetas USB. En iPhone/iPad usá Archivos para copiar los elementos seleccionados.","warn");return;}
    try{
      const h=await window.showDirectoryPicker({id:"torito-usb-global",mode:"read"});
      if(!await permission(h,true,"read"))throw new Error("No se otorgó permiso de lectura.");
      state.root=h;await saveHandle(h);state.manifest=await readManifest();render();
      notify("USB/SSD conectado en modo lectura. No se crearon carpetas ni se escribió ningún índice.","ok");
    }catch(error){if(error?.name!=="AbortError")notify(error.message||"No se pudo conectar el USB/SSD.","error");}
  }
  async function restore(){
    const h=await loadHandle();
    if(h&&await permission(h,false,"read")){state.root=h;try{state.manifest=await readManifest();}catch(e){notify(e.message,"error");}}
    render();
  }
  function nextCode(){
    const used=new Set((state.manifest?.records||[]).map(r=>r.code));
    let n=(state.manifest?.records||[]).length+1,code;
    do{code="AR-"+String(n++).padStart(4,"0");}while(used.has(code));
    return code;
  }
  function destination(file){
    const type=String(file.type||"").toLowerCase(),name=String(file.name||"").toLowerCase();
    if(type.startsWith("image/")||/\.(png|jpe?g|gif|webp|bmp|heic|svg)$/.test(name))return "05_IMAGENES";
    if(type.startsWith("video/")||/\.(mp4|mov|avi|mkv|webm|m4v|mpeg|mpg)$/.test(name))return "04_VIDEOS";
    return "06_DOCUMENTOS";
  }
  function safeFileName(name){
    const raw=String(name||"archivo"),dot=raw.lastIndexOf(".");
    const ext=dot>0?raw.slice(dot).replace(/[^.a-zA-Z0-9]/g,"").slice(0,12):"";
    const base=clean(dot>0?raw.slice(0,dot):raw).slice(0,72);
    return base+ext.toLowerCase();
  }
  async function writeUnique(folder,file){
    const base=safeFileName(file.name),dot=base.lastIndexOf("."),stem=dot>0?base.slice(0,dot):base,ext=dot>0?base.slice(dot):"";
    let name=base,n=2;
    while(true){try{await folder.getFileHandle(name);name=stem+"_"+n+++ext;}catch(error){if(error?.name==="NotFoundError")break;throw error;}}
    const handle=await folder.getFileHandle(name,{create:true});
    const writable=await handle.createWritable();await writable.write(file);await writable.close();
    return name;
  }
  async function addFiles(files,recordName,reference=""){
    const list=Array.from(files||[]);
    if(!list.length)return null;
    if(state.busy)throw new Error("Ya hay una transferencia en curso.");
    if(!state.root||!await permission(state.root))throw new Error("Primero conectá el USB/SSD y autorizá escritura.");
    state.busy=true;
    try{
      await ensureRoots();state.manifest=state.manifest||await readManifest();
      const info=moduleInfo(),label=clean(recordName||"MATERIAL_"+new Date().toISOString().slice(0,10)),code=nextCode();
      const stored=[],total=list.length;
      for(let i=0;i<total;i++){
        const file=list[i],rootName=destination(file),root=await state.root.getDirectoryHandle(rootName,{create:true});
        const folder=await root.getDirectoryHandle(code+"_"+label,{create:true});
        const storedAs=await writeUnique(folder,file);
        stored.push({name:file.name,storedAs,folder:rootName+"/"+code+"_"+label,size:file.size,mime:file.type||"application/octet-stream",lastModified:file.lastModified||0});
        notify("Copiando al USB/SSD: "+(i+1)+" de "+total+" · "+file.name,"info");
      }
      const record={code,type:"adjuntos",module:page(),moduleLabel:info[1],reference:String(reference||""),label:String(recordName||label),createdAt:new Date().toISOString(),files:stored};
      state.manifest.records.push(record);state.manifest.version=VERSION;await writeManifest();render();
      notify("Transferencia completada: "+stored.length+" archivo(s) copiados. Los originales siguen en su ubicación.","ok");
      return record;
    }finally{state.busy=false;}
  }
  async function backupIndex(){
    if(!state.root||!await permission(state.root))throw new Error("Conectá el USB/SSD y autorizá escritura.");
    state.manifest=state.manifest||await readManifest();
    const folder=await state.root.getDirectoryHandle("07_RESPALDOS",{create:true});
    const stamp=new Date().toISOString().replace(/[:.]/g,"-");
    const h=await folder.getFileHandle("TORITO_USB_INDEX_"+stamp+".json",{create:true});
    const w=await h.createWritable();await w.write(JSON.stringify(state.manifest,null,2));await w.close();
    notify("Índice respaldado en 07_RESPALDOS.","ok");
  }
  async function prepare(){
    if(!state.root||!await permission(state.root))throw new Error("Conectá el USB/SSD y autorizá escritura.");
    await ensureRoots();state.manifest=state.manifest||await readManifest();await writeManifest();
    notify("Estructura USB/SSD verificada. No se movió ni borró ningún archivo.","ok");
  }
  async function listFiles(options={}){
    if(!state.root)throw new Error("Primero conectá el USB/SSD.");
    if(!await permission(state.root,options.askPermission!==false,"read"))throw new Error("El permiso de lectura del USB/SSD no está disponible. Volvé a conectarlo.");
    const maxDepth=Math.min(12,Math.max(1,Number(options.maxDepth)||8));
    const maxFiles=Math.min(5000,Math.max(50,Number(options.maxFiles)||2000));
    const files=[];
    async function walk(dir,prefix,depth){
      if(depth>maxDepth||files.length>=maxFiles)return;
      for await(const [name,handle] of dir.entries()){
        if(files.length>=maxFiles)break;
        const path=prefix?prefix+"/"+name:name;
        if(handle.kind==="directory"){await walk(handle,path,depth+1);continue;}
        if(name==="TORITO_USB_INDEX.json")continue;
        try{
          const file=await handle.getFile();
          files.push({path,name,type:file.type||"application/octet-stream",size:file.size,lastModified:file.lastModified||0,source:"usb"});
        }catch(error){console.warn("TORITO USB: no se pudo leer "+path,error);}
      }
    }
    await walk(state.root,"",0);
    return {files,truncated:files.length>=maxFiles,count:files.length};
  }
  function safeRelativePath(path){
    const parts=String(path||"").replace(/\\/g,"/").split("/").filter(Boolean);
    if(!parts.length||parts.some(part=>part==="."||part===".."||part.includes(":")))throw new Error("La ruta del archivo no es válida.");
    return parts;
  }
  async function writeTextFile(path,content){
    if(!state.root||!await permission(state.root,true))throw new Error("Conectá el USB/SSD y autorizá escritura.");
    if(state.busy)throw new Error("Ya hay una transferencia en curso.");state.busy=true;
    try{
      const parts=safeRelativePath(path),fileName=parts.pop();let dir=state.root;
      for(const part of parts)dir=await dir.getDirectoryHandle(part,{create:true});
      const dot=fileName.lastIndexOf("."),stem=dot>0?fileName.slice(0,dot):fileName,ext=dot>0?fileName.slice(dot):"";
      let unique=fileName,n=2;
      while(true){try{await dir.getFileHandle(unique);unique=stem+"_"+n+++ext;}catch(error){if(error?.name==="NotFoundError")break;throw error;}}
      const handle=await dir.getFileHandle(unique,{create:true}),writable=await handle.createWritable();
      await writable.write(String(content??""));await writable.close();render();
      notify("Respaldo guardado en el USB/SSD: "+parts.concat(unique).join("/"),"ok");
      return {path:parts.concat(unique).join("/"),name:unique};
    }finally{state.busy=false;}
  }
  async function readTextFile(path){
    const parts=safeRelativePath(path);
    if(!state.root||!await permission(state.root,true))throw new Error("Conectá el USB/SSD y autorizá lectura.");
    let dir=state.root;for(const part of parts.slice(0,-1))dir=await dir.getDirectoryHandle(part);
    const file=await (await dir.getFileHandle(parts[parts.length-1])).getFile();
    if(file.size>30*1024*1024)throw new Error("El respaldo supera el límite de lectura de 30 MB.");
    return await file.text();
  }
  async function getFile(path){
    if(!state.root)throw new Error("Primero conectá el USB/SSD.");
    if(!await permission(state.root,true,"read"))throw new Error("No se concedió permiso para leer el USB/SSD.");
    const parts=String(path||"").split("/").filter(Boolean);
    if(!parts.length||parts.some(part=>part==="."||part===".."))throw new Error("La ruta del archivo no es válida.");
    let dir=state.root;
    for(const part of parts.slice(0,-1))dir=await dir.getDirectoryHandle(part);
    return (await dir.getFileHandle(parts[parts.length-1])).getFile();
  }
  function render(){
    const panel=$("toritoUsbGlobalPanel"),status=$("toritoUsbGlobalStatus");
    if(!panel||!status)return;
    const records=state.manifest?.records||[];
    status.textContent=state.root?"USB/SSD conectado · "+records.length+" registros":"USB/SSD no conectado";
    status.dataset.kind=state.root?"ok":"warn";
    $("toritoUsbGlobalRecords").innerHTML=records.slice(-10).reverse().map(r=>'<div class="tug-row"><b>'+esc(r.code)+'</b><span>'+esc(r.label||r.type)+' · '+esc(r.moduleLabel||r.module)+'</span><small>'+esc((r.files||[]).length)+' archivo(s) · '+esc(r.reference||"Sin referencia")+'</small></div>').join("")||'<p class="tug-muted">Todavía no hay archivos registrados.</p>';
    $("toritoUsbGlobalConnect").textContent=state.root?"Cambiar USB/SSD":"Conectar USB/SSD";
  }
  function inject(){
    if($("toritoUsbGlobalLauncher"))return;
    const style=document.createElement("style");
    style.textContent=`
      #toritoUsbGlobalLauncher{position:fixed;right:18px;bottom:18px;z-index:9998;border:0;border-radius:999px;padding:12px 16px;background:#202a35;color:#fff;font-weight:750;box-shadow:0 5px 22px #0003;cursor:pointer}
      #toritoUsbGlobalPanel{position:fixed;right:18px;bottom:72px;z-index:9999;width:min(410px,calc(100vw - 28px));max-height:82vh;overflow:auto;background:var(--fondo,#fff);color:var(--texto,#202124);border:1px solid var(--borde,#ddd);border-radius:15px;box-shadow:0 12px 40px #0003;padding:16px;font:14px system-ui}
      #toritoUsbGlobalPanel[hidden]{display:none}.tug-head{display:flex;justify-content:space-between;align-items:center;gap:12px}
      .tug-actions{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.tug-actions button{border:1px solid var(--borde,#ddd);border-radius:8px;background:var(--superficie,#f7f7f7);color:inherit;padding:9px 11px;cursor:pointer}
      .tug-field{display:block;margin:10px 0;color:var(--texto-secundario,#666);font-size:12px;font-weight:700}.tug-field input{display:block;width:100%;box-sizing:border-box;margin-top:5px;padding:10px;border:1px solid var(--borde,#ddd);border-radius:8px;background:var(--superficie,#fff);color:inherit}
      .tug-row{display:grid;grid-template-columns:80px 1fr;gap:3px 8px;padding:8px 0;border-top:1px solid var(--borde,#eee)}.tug-row small{grid-column:1/-1;color:var(--texto-secundario,#777);overflow-wrap:anywhere}
      .tug-muted{color:var(--texto-secundario,#777)}#toritoUsbGlobalStatus[data-kind=error]{color:#c0392b}#toritoUsbGlobalStatus[data-kind=ok]{color:#24784a}#toritoUsbGlobalStatus[data-kind=warn]{color:#a56812}
    `;
    document.head.appendChild(style);
    const button=document.createElement("button");button.id="toritoUsbGlobalLauncher";button.type="button";button.textContent="USB / Adjuntos";button.setAttribute("aria-expanded","false");
    const panel=document.createElement("section");panel.id="toritoUsbGlobalPanel";panel.hidden=true;
    panel.innerHTML='<div class="tug-head"><b>TORITO · Adjuntar archivos</b><button type="button" id="toritoUsbGlobalClose" aria-label="Cerrar">✕</button></div><p id="toritoUsbGlobalStatus" data-kind="warn">Comprobando USB/SSD…</p><div class="tug-actions"><button id="toritoUsbGlobalConnect" type="button">Conectar USB/SSD</button><button id="toritoUsbGlobalChoose" type="button">Seleccionar adjuntos</button><button id="toritoUsbGlobalBackup" type="button">Respaldar índice</button></div><label class="tug-field">Nombre del elemento o actividad<input id="toritoUsbGlobalName" type="text" placeholder="Ej.: Ejercicio de definición"></label><label class="tug-field">Referencia opcional (ID o nombre del registro)<input id="toritoUsbGlobalReference" type="text" placeholder="Ej.: ID del ejercicio o de la rutina"></label><input id="toritoUsbGlobalFiles" type="file" multiple accept="image/*,video/*,application/json,.json,.pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.txt" hidden><p class="tug-muted" style="font-size:12px">Este selector es solo para adjuntar/copiar archivos. Para buscar y abrir las fichas JSON del catálogo maestro, entrá en Biblioteca de ejercicios → Ejercicios guardados → Catálogo maestro del USB/SSD. Los originales no se mueven ni se borran.</p><div id="toritoUsbGlobalRecords"></div>';
    document.body.append(button,panel);
    button.addEventListener("click",()=>{panel.hidden=!panel.hidden;button.setAttribute("aria-expanded",String(!panel.hidden));});
    $("toritoUsbGlobalClose").addEventListener("click",()=>{panel.hidden=true;button.setAttribute("aria-expanded","false");});
    $("toritoUsbGlobalConnect").addEventListener("click",connect);
    $("toritoUsbGlobalChoose").addEventListener("click",()=>{if(!state.root){notify("Primero conectá el USB/SSD.","warn");return;}$("toritoUsbGlobalFiles").click();});
    $("toritoUsbGlobalBackup").addEventListener("click",()=>backupIndex().catch(e=>notify(e.message,"error")));
    $("toritoUsbGlobalFiles").addEventListener("change",async e=>{
      const files=Array.from(e.target.files||[]);e.target.value="";if(!files.length)return;
      try{await addFiles(files,$("toritoUsbGlobalName").value,$("toritoUsbGlobalReference").value);}
      catch(error){notify(error.message||"No se pudieron copiar los archivos.","error");}
    });
    render();restore();
  }
  window.TORITO_USB_GLOBAL={
    version:VERSION,connect,prepare,backupIndex,
    addFiles:(files,name,reference)=>addFiles(files,name,reference),
    writeTextFile,readTextFile,
    listFiles, getFile,
    getManifest:()=>state.manifest?JSON.parse(JSON.stringify(state.manifest)):null,
    getStatus:()=>({connected:!!state.root,busy:state.busy,records:state.manifest?.records?.length||0,module:page()}),
    open:()=>{const panel=$("toritoUsbGlobalPanel"),button=$("toritoUsbGlobalLauncher");if(panel){panel.hidden=false;button?.setAttribute("aria-expanded","true");}},
    attachToRecord:({files,name,reference}={})=>addFiles(files,name,reference)
  };
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",inject,{once:true});else inject();
})();