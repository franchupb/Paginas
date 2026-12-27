import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, collection, getDocs, doc, getDoc, writeBatch, deleteDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCsOaJVo8P5reZvfp7vjBkhkP79C_mEO94",
  authDomain: "torito-56078.firebaseapp.com",
  projectId: "torito-56078",
  storageBucket: "torito-56078.firebasestorage.app",
  messagingSenderId: "497702302753",
  appId: "1:497702302753:web:04d419e13ded4b59371f60",
  measurementId: "G-32VFQHWP5Y"
};

const $ = id => document.getElementById(id);
const fmt = n => new Intl.NumberFormat("es-AR").format(n || 0);
const bytes = n => {
  if (!Number.isFinite(n) || n <= 0) return "0 B";
  const u=["B","KB","MB","GB","TB"];let i=0,v=n;
  while(v>=1024&&i<u.length-1){v/=1024;i++;}
  return v.toFixed(i?1:0)+" "+u[i];
};
const esc = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const CATALOG = [
  {id:"torito_jugadoras",name:"Jugadoras",area:"Plantel",reset:"jugadoras"},
  {id:"torito_asistenciaTORITO",name:"Asistencias",area:"Plantel",reset:"asistencia"},
  {id:"torito_configuracionAsistenciaTORITO",name:"Configuración de asistencia",area:"Plantel",reset:"asistencia"},
  {id:"torito_lesiones",name:"Lesiones",area:"Plantel",reset:"lesiones"},
  {id:"torito_partidos",name:"Partidos",area:"Competencia",reset:"partidos"},
  {id:"informes_partidos",name:"Informes de partidos",area:"Competencia",reset:"informes"},
  {id:"torito_informes_partidos",name:"Informes (histórico)",area:"Competencia",reset:"informes"},
  {id:"torito_video_analisis",name:"Video análisis",area:"Competencia",reset:"video"},
  {id:"torito_planificacion_categoriasTORITO",name:"Planificación por categoría",area:"Entrenamiento",reset:"planificacion"},
  {id:"torito_gimnasio_categoriasTORITO",name:"Gimnasio por categoría",area:"Entrenamiento",reset:"gimnasio"},
  {id:"torito_calculadora_categoriasTORITO",name:"Calculadora por categoría",area:"Entrenamiento",reset:"calculadora"},
  {id:"torito_configuracion_temporadaTORITO",name:"Configuración de temporada",area:"Entrenamiento",reset:"temporada"},
  {id:"torito_tiemposRendimiento",name:"Tiempos de rendimiento",area:"Rendimientos",reset:"tiempos"},
  {id:"torito_psicologia",name:"Psicología deportiva",area:"Rendimientos",reset:"psicologia"},
  {id:"torito_testeos_torito",name:"Testeos",area:"Rendimientos",reset:"testeos",protected:true},
  {id:"torito_biblioteca_ejercicios",name:"Biblioteca de ejercicios",area:"Entrenamiento",reset:"biblioteca",protected:true},
  {id:"torito_multimedia_archivos",name:"Índice multimedia",area:"Gestión",protected:true}
];
const LEGACY = [
  {path:["torito_plantel","jugadoras"],name:"Plantel histórico",reset:"jugadoras"},
  {path:["torito_planificacionTORITO","principal"],name:"Planificación histórica",reset:"planificacion"},
  {path:["torito_gimnasioTORITO","principal"],name:"Gimnasio histórico",reset:"gimnasio"},
  {path:["torito_calculadoraTORITO","principal"],name:"Calculadora histórica",reset:"calculadora"}
];
const RESET_GROUPS = [
  {id:"jugadoras",title:"Jugadoras",description:"Registros del plantel y su ficha."},
  {id:"asistencia",title:"Asistencia",description:"Asistencias y configuración de días."},
  {id:"lesiones",title:"Lesiones",description:"Registros de lesiones."},
  {id:"planificacion",title:"Planificación y calendario",description:"Planificaciones por categoría y documento histórico."},
  {id:"gimnasio",title:"Gimnasio",description:"Rutinas y planificación de gimnasio."},
  {id:"calculadora",title:"Calculadora",description:"Datos guardados de la calculadora."},
  {id:"temporada",title:"Configuración de temporada",description:"Configuración general de temporada."},
  {id:"partidos",title:"Partidos",description:"Partidos y sus registros."},
  {id:"informes",title:"Informes",description:"Informes de partidos e históricos."},
  {id:"video",title:"Video análisis",description:"Registros y análisis de video."},
  {id:"tiempos",title:"Tiempos",description:"Registros de tiempos de rendimiento."},
  {id:"psicologia",title:"Psicología",description:"Registros de psicología deportiva."},
  {id:"testeos",title:"Testeos",description:"Planillas y registros de testeos. Se conserva si no lo seleccionás."},
  {id:"biblioteca",title:"Biblioteca de ejercicios",description:"Biblioteca compartida. Se conserva si no la seleccionás."}
];

let db=null, inventory=[], usbManifest=null, resetSnapshot=null, busy=false;
const status=(id,msg)=>{const el=$(id);if(el)el.textContent=msg;};

function applyTheme(){
  const dark=localStorage.getItem("toritoTema")==="oscuro";
  document.documentElement.dataset.toritoTema=dark?"oscuro":"claro";
  document.documentElement.style.colorScheme=dark?"dark":"light";
  $("themeToggle").textContent=dark?"☀ Usar tema claro":"◐ Usar tema oscuro";
  window.dispatchEvent(new Event("torito-tema-cambio"));
}
$("themeToggle").addEventListener("click",()=>{
  localStorage.setItem("toritoTema",localStorage.getItem("toritoTema")==="oscuro"?"claro":"oscuro");
  applyTheme();
});
window.addEventListener("storage",event=>{if(event.key==="toritoTema")applyTheme();});
applyTheme();

function buildResetChoices(){
  $("resetChoices").innerHTML=RESET_GROUPS.map(g=>{
    const checked="";
    return '<label class="cfg-check"><input type="checkbox" data-reset="'+g.id+'" '+checked+'><span><b>'+esc(g.title)+'</b><small>'+esc(g.description)+'</small></span></label>';
  }).join("");
}
buildResetChoices();

function readUsb(){
  const api=window.TORITO_USB_GLOBAL;
  if(!api){status("usbStatus","El gestor USB todavía no se cargó. Recargá la página o abrilo desde el botón USB / Adjuntos.");return;}
  const state=api.getStatus?.()||{};
  usbManifest=api.getManifest?.()||null;
  const files=(usbManifest?.records||[]).flatMap(r=>r.files||[]);
  const size=files.reduce((sum,f)=>sum+(Number(f.size)||0),0);
  $("metricFiles").textContent=fmt(files.length);
  $("metricSize").textContent=bytes(size);
  const images=files.filter(f=>/^image\//i.test(f.mime||"")).length, videos=files.filter(f=>/^video\//i.test(f.mime||"")).length, pdf=files.filter(f=>/pdf/i.test(f.mime||f.name||"")).length;
  status("usbStatus",state.connected?"USB/SSD conectado · "+fmt(state.records)+" elementos indexados · "+fmt(files.length)+" archivos · "+bytes(size)+"\n"+fmt(images)+" imágenes · "+fmt(videos)+" videos · "+fmt(pdf)+" PDF":"USB/SSD no conectado. La nube sigue disponible; conectá el dispositivo desde el gestor para consultar su índice.");
}
$("openUsb").addEventListener("click",()=>window.TORITO_USB_GLOBAL?.open?.());
$("refreshUsb").addEventListener("click",readUsb);
window.addEventListener("load",()=>setTimeout(readUsb,700));
function readDrive(){
  const state=window.TORITO_DRIVE?.getStatus?.()||{};
  status("driveStatus",!state.configured?"Google Drive todavía no está configurado.":state.connected?"Google Drive conectado en esta pestaña.":"Client ID configurado; falta autorizar la cuenta.");
}
$("openDrive").addEventListener("click",()=>{
  const launcher=document.getElementById("toritoDriveLauncher");
  if(launcher)launcher.click();
  else status("driveStatus","La integración Drive todavía se está cargando. Esperá unos segundos y volvé a intentar.");
});
$("refreshDrive").addEventListener("click",readDrive);
window.addEventListener("torito-drive-ready",readDrive);
window.addEventListener("load",()=>setTimeout(readDrive,900));
readDrive();


async function loadInventory(){
  if(!db){status("inventoryStatus","Firebase no está disponible.");return;}
  $("refreshInventory").disabled=true;
  status("inventoryStatus","Leyendo colecciones auditadas…");
  const results=[];
  let total=0;
  for(const item of CATALOG){
    try{
      const snap=await getDocs(collection(db,item.id));
      total+=snap.size;
      results.push({...item,count:snap.size,docs:snap.docs});
    }catch(error){
      results.push({...item,count:null,docs:[],error:error.code||error.message});
    }
  }
  inventory=results;
  $("metricDocs").textContent=fmt(total);
  const exercise=results.find(x=>x.id==="torito_biblioteca_ejercicios");
  $("metricExercises").textContent=exercise?.count==null?"—":fmt(exercise.count);
  renderInventory();
  status("inventoryStatus","Actualización terminada · "+fmt(total)+" documentos leídos en "+results.filter(x=>x.count!==null).length+" colecciones. Las colecciones sin permiso o sin lectura aparecen como no disponibles.");
  $("refreshInventory").disabled=false;
  readUsb();
}
function renderInventory(){
  const q=$("searchInventory").value.trim().toLowerCase();
  const sort=$("sortInventory").value;
  const records=usbManifest?.records||[];
  const moduleMap={
    torito_biblioteca_ejercicios:["biblioteca"],
    torito_planificacion_categoriasTORITO:["planificacion","calendario"],
    torito_gimnasio_categoriasTORITO:["gimnasio"],
    torito_calculadora_categoriasTORITO:["calculadora"],
    torito_partidos:["partidos","video_analisis"],
    informes_partidos:["informes"],torito_informes_partidos:["informes"],
    torito_video_analisis:["video_analisis"],
    torito_jugadoras:["plantel"],torito_asistenciaTORITO:["plantel"],
    torito_configuracionAsistenciaTORITO:["plantel"],torito_lesiones:["plantel"],
    torito_testeos_torito:["rendimientos"],torito_tiemposRendimiento:["rendimientos"],
    torito_psicologia:["rendimientos"],torito_multimedia_archivos:["general"]
  };
  const statsFor=item=>{
    const modules=moduleMap[item.id]||[];
    const files=records.filter(r=>modules.includes(r.module)).flatMap(r=>r.files||[]);
    const total=files.reduce((n,f)=>n+(Number(f.size)||0),0);
    const pdf=files.filter(f=>/pdf/i.test(f.mime||f.name||"")).length;
    const images=files.filter(f=>/^image\//i.test(f.mime||"")||/\.(png|jpe?g|gif|webp|heic)$/i.test(f.name||"")).length;
    const videos=files.filter(f=>/^video\//i.test(f.mime||"")||/\.(mp4|mov|avi|mkv|webm|m4v)$/i.test(f.name||"")).length;
    return {files:files.length,total,pdf,images,videos};
  };
  const list=inventory.map(item=>({...item,usb:statsFor(item)}))
    .filter(x=>(x.name+" "+x.id+" "+x.area).toLowerCase().includes(q));
  list.sort((a,b)=>sort==="count"?(b.count??-1)-(a.count??-1):sort==="size"?b.usb.total-a.usb.total:a.name.localeCompare(b.name,"es"));
  $("inventoryBody").innerHTML=list.map(x=>{
    let typeDetail="";
    if(x.id==="torito_biblioteca_ejercicios"&&Array.isArray(x.docs)){
      const counts={};
      x.docs.forEach(d=>{
        const data=d.data()||{};
        const area=String(data.areaKey||data.area||data.tipo||"Sin clasificar");
        const label=/fisica|f[ií]sica/i.test(area)?"Preparación física":/tact|táct/i.test(area)?"Técnico-táctico":area;
        counts[label]=(counts[label]||0)+1;
      });
      typeDetail=Object.entries(counts).map(([k,v])=>k+": "+fmt(v)).join(" · ");
    }
    return '<tr><td><b>'+esc(x.name)+'</b><br><small>'+esc(x.id)+'</small></td><td>'+(x.count==null?"No disponible":fmt(x.count))+'</td><td><span class="cfg-tag">'+esc(x.area)+'</span>'+(typeDetail?'<br><small>'+esc(typeDetail)+'</small>':"")+'</td><td>'+fmt(x.usb.files)+'<br><small>'+fmt(x.usb.images)+' img · '+fmt(x.usb.videos)+' video · '+fmt(x.usb.pdf)+' PDF</small></td><td>'+bytes(x.usb.total)+'</td><td>'+(x.error?'<span title="'+esc(x.error)+'">Sin acceso</span>':"Consultado")+'</td></tr>';
  }).join("")||'<tr><td colspan="6" class="cfg-empty">No hay resultados para ese filtro.</td></tr>';
}
$("searchInventory").addEventListener("input",renderInventory);
$("sortInventory").addEventListener("change",renderInventory);
$("refreshInventory").addEventListener("click",loadInventory);

function selectedResetIds(){
  return [...document.querySelectorAll("[data-reset]:checked")].map(x=>x.dataset.reset);
}
function selectedCollections(ids){
  return CATALOG.filter(x=>ids.includes(x.reset));
}
function downloadJSON(data,name){
  const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}
async function prepareReset(){
  if(busy)return;
  const ids=selectedResetIds();
  if(!ids.length){status("resetStatus","Seleccioná al menos un módulo.");return;}
  $("previewReset").disabled=true;
  status("resetStatus","Leyendo y preparando una copia de seguridad. No se borró nada.");
  try{
    const collections=selectedCollections(ids),payload={format:"TORITO_SEASON_RESET_BACKUP",createdAt:new Date().toISOString(),projectId:"torito-56078",selectedModules:ids,collections:{},legacyDocuments:{}};
    let count=0;
    for(const item of collections){
      const snap=await getDocs(collection(db,item.id));
      payload.collections[item.id]=snap.docs.map(d=>({id:d.id,data:d.data()}));
      count+=snap.size;
    }
    for(const item of LEGACY.filter(x=>ids.includes(x.reset))){
      const ref=doc(db,...item.path),snap=await getDoc(ref);
      if(snap.exists()){payload.legacyDocuments[item.path.join("/")]=snap.data();count++;}
    }
    resetSnapshot={ids,payload,count,collections};
    downloadJSON(payload,"TORITO_Respaldo_Pre_Reinicio_"+new Date().toISOString().slice(0,10)+".json");
    $("runReset").disabled=true;
    $("resetPhrase").disabled=false;
    status("resetStatus","Respaldo descargado. Se encontraron "+fmt(count)+" documentos en los módulos elegidos. Revisá el archivo antes de continuar. Para habilitar el reinicio escribí exactamente REINICIAR TEMPORADA.");
  }catch(error){
    resetSnapshot=null;$("runReset").disabled=true;
    status("resetStatus","No se pudo preparar el respaldo; no se borró ningún dato. "+(error.message||error));
  }finally{$("previewReset").disabled=false;}
}
$("previewReset").addEventListener("click",prepareReset);
$("resetChoices").addEventListener("change",()=>{
  resetSnapshot=null;$("runReset").disabled=true;$("resetPhrase").disabled=true;$("resetPhrase").value="";
  status("resetStatus","Cambió la selección. Volvé a analizar y descargar un respaldo antes de reiniciar.");
});

async function executeReset(){
  if(busy||!resetSnapshot)return;
  if(window.TORITO_PERMISOS?.rol!=="admin"){status("resetStatus","Acción reservada al administrador.");return;}
  if($("resetPhrase").value.trim()!=="REINICIAR TEMPORADA"){status("resetStatus","La frase de confirmación no coincide.");return;}
  const ids=selectedResetIds();
  if(ids.join("|")!==resetSnapshot.ids.join("|")){status("resetStatus","Cambió la selección. Volvé a preparar el respaldo.");$("runReset").disabled=true;return;}
  const summary=ids.map(id=>RESET_GROUPS.find(g=>g.id===id)?.title).join(", ");
  if(!confirm("Vas a eliminar los documentos de: "+summary+". El respaldo JSON ya se descargó. Los archivos del USB no se borran. ¿Continuar?"))return;
  if(!confirm("Última confirmación: esta eliminación no se puede deshacer desde TORITO. ¿Ejecutar el reinicio de temporada?"))return;
  busy=true;$("runReset").disabled=true;$("previewReset").disabled=true;
  try{
    const total=resetSnapshot.count;let done=0;
    for(const item of resetSnapshot.collections){
      const backedUp=resetSnapshot.payload.collections[item.id]||[];
      for(let i=0;i<backedUp.length;i+=400){
        const batch=writeBatch(db);
        backedUp.slice(i,i+400).forEach(entry=>batch.delete(doc(db,item.id,entry.id)));
        await batch.commit();done+=Math.min(400,backedUp.length-i);
        $("resetProgress").style.width=(total?Math.min(100,done/total*100):100)+"%";
        status("resetStatus","Reinicio en curso · "+fmt(done)+" / "+fmt(total)+" documentos del respaldo.");
      }
    }
    for(const path of Object.keys(resetSnapshot.payload.legacyDocuments)){
      await deleteDoc(doc(db,...path.split("/")));done++;
    }
    status("resetStatus","Reinicio completado para los módulos seleccionados. Se conservaron Biblioteca, Testeos o cualquier módulo que no hayas marcado. Los archivos del USB permanecen intactos. Revisá el estado y el respaldo descargado.");
    $("resetPhrase").value="";
    resetSnapshot=null;
    await loadInventory();
  }catch(error){
    status("resetStatus","El reinicio se interrumpió. Algunos lotes podrían haberse completado; no repitas sin revisar el estado. Error: "+(error.message||error));
  }finally{
    busy=false;$("previewReset").disabled=false;$("runReset").disabled=true;
  }
}
$("runReset").addEventListener("click",executeReset);
$("resetPhrase").addEventListener("input",()=>{$("runReset").disabled=!resetSnapshot||$("resetPhrase").value.trim()!=="REINICIAR TEMPORADA";});

async function init(){
  const profile=window.TORITO_PERMISOS||await window.TORITO_PERMISOS_READY;
  if(!profile||profile.rol!=="admin"){
    document.querySelector(".cfg-main").innerHTML='<section class="cfg-card"><h2>Acceso restringido</h2><p>La página Configuración está disponible únicamente para administradores de TORITO.</p><a href="TORITO-Pagina Principal.html">Volver al inicio</a></section>';
    return;
  }
  try{
    const app=getApps().find(x=>x.name==="torito-auth")||initializeApp(firebaseConfig,"torito-auth");
    db=getFirestore(app);
    await loadInventory();
  }catch(error){
    status("inventoryStatus","No se pudo conectar con Firebase: "+(error.message||error));
  }
}
init();
