/* TORITO · Respaldo gratuito de planificación para USB/SSD.
   Exporta JSON; importa únicamente semanas ausentes y nunca elimina ni reemplaza semanas existentes. */
(function(){
 "use strict";
 const $=id=>document.getElementById(id);
 const CATEGORIES=["Sub 10","Sub 12","Sub 14","Sub 16","Primera"];
 const norm=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
 function allowedCategories(){
  const p=window.TORITO_PERMISOS;
  if(!p)throw new Error("Esperá a que TORITO termine de validar tu perfil antes de respaldar.");
  if(norm(p.rol)==="admin"||p.esAdmin===true)return CATEGORIES.slice();
  const raw=Array.isArray(p.categorias)?p.categorias:[];
  return CATEGORIES.filter(c=>raw.some(x=>norm(x)===norm(c)));
 }
 function status(message,kind){
  const el=$("toritoPlanBackupStatus");if(!el)return;
  el.textContent=message;el.dataset.state=kind||"info";
 }
 function download(data,name){
  const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json;charset=utf-8"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
 }
 async function exportBackup(){
  if(typeof window.cargarPlanificacionNube!=="function")throw new Error("La conexión con la planificación todavía no está disponible.");
  const permissions=window.TORITO_PERMISOS;
  if(!permissions)throw new Error("TORITO todavía está validando tu perfil.");
  status("Leyendo planificación sincronizada…","info");
  const all=await window.cargarPlanificacionNube();
  const allowed=allowedCategories();
  if(!allowed.length)throw new Error("Tu perfil no tiene categorías habilitadas para respaldar.");
  const datos={};
  allowed.forEach(category=>{
   const weeks=all&&all[category];
   if(weeks&&typeof weeks==="object"&&!Array.isArray(weeks))datos[category]=weeks;
  });
  const config=typeof window.cargarConfiguracionTemporadaNube==="function"?await window.cargarConfiguracionTemporadaNube():null;
  const count=Object.values(datos).reduce((n,weeks)=>n+Object.keys(weeks).length,0);
  const backup={format:"TORITO_PLANNING_BACKUP",version:1,exportedAt:new Date().toISOString(),categories:allowed,weekCount:count,includesMediaBinary:false,note:"Incluye datos de microciclos y configuración de temporada. Los videos, imágenes y PDF originales permanecen en el USB/SSD.",datos,configuracionTemporada:config};
  download(backup,"TORITO_Planificacion_Respaldo_"+new Date().toISOString().slice(0,10)+".json");
  status("Respaldo exportado: "+count+" microciclos de "+Object.keys(datos).length+" categorías. Guardá el JSON en TORITO_MULTIMEDIA/07_RESPALDOS del USB/SSD.","ok");
 }
 async function importBackup(file){
  if(!file||typeof file.size!=="number"||file.size<=0)throw new Error("Seleccioná un archivo de respaldo válido.");
  if(file.size>25*1024*1024)throw new Error("El archivo supera 25 MB.");
  const p=window.TORITO_PERMISOS;
  if(!p)throw new Error("TORITO todavía está validando tu perfil.");
  if(!p.puedeEditar)throw new Error("Tu perfil no tiene permiso para importar planificación.");
  if(typeof window.cargarPlanificacionNube!=="function"||typeof window.importarMicrocicloSiAusenteNube!=="function")throw new Error("La conexión con la planificación todavía no está disponible.");
  if(!file||file.size>25*1024*1024)throw new Error("El respaldo supera el límite de 25 MB.");
  const backup=JSON.parse(await file.text());
  if(!backup||backup.format!=="TORITO_PLANNING_BACKUP"||backup.version!==1||!backup.datos||typeof backup.datos!=="object"||Array.isArray(backup.datos))throw new Error("El archivo no es un respaldo compatible de TORITO.");
  const totalWeeks=Object.values(backup.datos).reduce((total,weeks)=>total+(weeks&&typeof weeks==="object"&&!Array.isArray(weeks)?Object.keys(weeks).length:0),0);
  if(totalWeeks>5000)throw new Error("El respaldo supera el límite de 5.000 microciclos.");
  const allowed=allowedCategories(),remote=await window.cargarPlanificacionNube();
  const result={imported:0,existing:0,forbidden:0,failed:0,configurationImported:false};
  const tasks=[];
  for(const [category,weeks] of Object.entries(backup.datos)){
   if(!CATEGORIES.some(c=>norm(c)===norm(category))||!allowed.some(c=>norm(c)===norm(category))){result.forbidden+=weeks&&typeof weeks==="object"?Object.keys(weeks).length:0;continue;}
   if(!weeks||typeof weeks!=="object"||Array.isArray(weeks))continue;
   for(const [weekKey,record] of Object.entries(weeks)){
    if(!weekKey||weekKey.length>160||["__proto__","prototype","constructor"].includes(weekKey)||!record||typeof record!=="object"||Array.isArray(record)){result.failed++;continue;}
    const canonicalCategory=CATEGORIES.find(item=>norm(item)===norm(category));
    const remoteCategory=remote&&remote[canonicalCategory]&&typeof remote[canonicalCategory]==="object"?remote[canonicalCategory]:{};
    if(Object.prototype.hasOwnProperty.call(remoteCategory,weekKey)){result.existing++;continue;}
    tasks.push({category:canonicalCategory,weekKey,record});
   }
  }
  const ok=window.confirm("El respaldo contiene "+tasks.length+" microciclos que faltan en la nube. Se agregarán solamente esos microciclos; los existentes no se reemplazarán ni eliminarán. ¿Continuar?");
  if(!ok)return;
  status("Importando "+tasks.length+" microciclos…","info");
  for(const task of tasks){
   try{const inserted=await window.importarMicrocicloSiAusenteNube(task.category,task.weekKey,task.record);if(inserted)result.imported++;else result.existing++;}
   catch(error){console.error("No se pudo importar el microciclo",task.category,task.weekKey,error);result.failed++;}
  }
  if(backup.configuracionTemporada&&typeof backup.configuracionTemporada==="object"&&!Array.isArray(backup.configuracionTemporada)){
   if(p.rol!=="admin"){result.forbidden++;}
   else try{
    if(typeof window.toritoImportarConfiguracionTemporadaSiAusenteNube!=="function")throw new Error("No está disponible la restauración transaccional de temporada.");
    const inserted=await window.toritoImportarConfiguracionTemporadaSiAusenteNube(backup.configuracionTemporada);
    if(inserted)result.configurationImported=true;else result.existing++;
   }catch(error){console.warn("No se pudo recuperar la configuración de temporada",error);result.failed++;}
  }else if(backup.configuracionTemporada!==null&&backup.configuracionTemporada!==undefined){
   result.failed++;
  }
  status("Importación terminada · agregados: "+result.imported+" · ya existentes: "+result.existing+" · configuración recuperada: "+(result.configurationImported?"sí":"no")+" · sin permiso: "+result.forbidden+" · errores: "+result.failed+". No se reemplazaron semanas ni configuraciones existentes.",result.failed||result.forbidden?"warn":"ok");
 }
 function init(){
  const panel=$("toritoPlanBackup");if(!panel)return;
  const importButton=$("toritoPlanImport"),fileInput=$("toritoPlanBackupFile"),migrationButton=$("toritoPlanMigrateCategories");
  if(importButton)importButton.hidden=!window.TORITO_PERMISOS?.puedeEditar;
  if(migrationButton)migrationButton.hidden=window.TORITO_PERMISOS?.rol!=="admin";
  migrationButton?.addEventListener("click",async()=>{
   if(window.TORITO_PERMISOS?.rol!=="admin")return;
   if(!window.confirm("Se copiarán los microciclos y la configuración de temporada a documentos separados por categoría. Los documentos originales no se borrarán ni sobrescribirán. ¿Continuar?"))return;
   migrationButton.disabled=true;status("Migrando planificación por categoría…","info");
   try{
    const semanas=await window.toritoMigrarPlanificacionPorCategoria();
    const configuracion=await window.toritoMigrarConfiguracionTemporadaNube();
    status("Migración finalizada · categorías con datos copiadas: "+semanas.migradas+" · ya existentes: "+semanas.existentes+" · vacías: "+semanas.vacias+" · configuración: "+(configuracion.migrada?"copiada":configuracion.existente?"ya existía":"sin datos")+". Los originales se conservaron.","ok");
   }catch(error){console.error("Migración de planificación",error);status(error.message||"No se pudo completar la migración.","error");}
   finally{migrationButton.disabled=false;}
  });
  window.addEventListener("torito-permisos-listos",event=>{if(importButton)importButton.hidden=!event.detail?.puedeEditar;if(migrationButton)migrationButton.hidden=event.detail?.rol!=="admin";});
  $("toritoPlanExport")?.addEventListener("click",()=>exportBackup().catch(e=>status(e.message||"No se pudo exportar el respaldo.","error")));
  importButton?.addEventListener("click",()=>fileInput?.click());
  fileInput?.addEventListener("change",async e=>{
   const file=e.target.files&&e.target.files[0];e.target.value="";if(!file)return;
   try{await importBackup(file)}catch(error){status(error.message||"No se pudo importar el respaldo.","error");}
  });
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
