/* TORITO · Respaldo gratuito de rutinas de gimnasio en USB/SSD.
   La restauración se habilita solo cuando Firestore no contiene rutinas. */
(function(){
 "use strict";
 const $=id=>document.getElementById(id);
 const KEY="gimnasioTORITORutinasV1";
 function status(message,kind){const el=$("toritoGymBackupStatus");if(el){el.textContent=message;el.dataset.state=kind||"info";}}
 function download(data,name){const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);}
 function hasData(data){return !!data&&typeof data==="object"&&Object.keys(data).length>0;}
 async function waitCloud(){
  if(window.firebaseGimnasioReady)await window.firebaseGimnasioReady;
  if(typeof window.cargarGimnasioNube!=="function")throw new Error("La conexión con Gimnasio todavía no está disponible.");
 }
 async function exportBackup(){
  await waitCloud();
  const cloud=await window.cargarGimnasioNube();
  const local=(()=>{try{return JSON.parse(localStorage.getItem(KEY)||"null")}catch(_){return null}})();
  const data=cloud&&cloud.datos?cloud.datos:local;
  if(!data||typeof data!=="object")throw new Error("No se encontraron rutinas para exportar.");
  const conflict=(()=>{try{return JSON.parse(localStorage.getItem(KEY+"_conflictoPendiente")||"null")}catch(_){return null}})();
  const backup={format:"TORITO_GYM_BACKUP",version:1,exportedAt:new Date().toISOString(),source:cloud&&cloud.datos?"cloud":"local-device",includesMediaBinary:false,includesLocalCopy:!!local,includesConflictCopies:!!(conflict&&conflict.local&&conflict.nube),note:"Incluye la copia principal, una copia local adicional y, si existe, las dos versiones de un conflicto. Los videos, imágenes y PDF originales siguen en el USB/SSD.",datos:data,copiaLocal:local,conflictoPendiente:conflict};
  download(backup,"TORITO_Gimnasio_Respaldo_"+new Date().toISOString().slice(0,10)+".json");
  status("Respaldo exportado. Fuente: "+backup.source+". Guardá el JSON en TORITO_MULTIMEDIA/07_RESPALDOS del USB/SSD.","ok");
 }
 async function importBackup(file){
  const p=window.TORITO_PERMISOS;
  if(!p)throw new Error("TORITO todavía está validando tu perfil.");
  if(!p.puedeEditar)throw new Error("Tu perfil no tiene permiso para restaurar rutinas.");
  if(file.size>25*1024*1024)throw new Error("El respaldo supera 25 MB.");
  const backup=JSON.parse(await file.text());
  if(!backup||backup.format!=="TORITO_GYM_BACKUP"||backup.version!==1||!backup.datos||typeof backup.datos!=="object"||Array.isArray(backup.datos))throw new Error("El archivo no es un respaldo compatible de Gimnasio TORITO.");
  await waitCloud();
  const cloud=await window.cargarGimnasioNube();
  if(hasData(cloud&&cloud.datos))throw new Error("La nube ya contiene rutinas. Por seguridad, no se permite sobrescribirlas. Primero se necesita una herramienta de comparación y combinación.");
  let restoreData=backup.datos;
  if(backup.conflictoPendiente&&backup.conflictoPendiente.local&&backup.conflictoPendiente.nube){
   const chooseLocal=window.confirm("El respaldo contiene dos versiones de un conflicto. Aceptar = restaurar la copia local de ese momento. Cancelar = restaurar la copia de la nube de ese momento.");
   restoreData=chooseLocal?backup.conflictoPendiente.local:backup.conflictoPendiente.nube;
  }else if(backup.copiaLocal&&JSON.stringify(backup.copiaLocal)!==JSON.stringify(backup.datos)){
   const chooseLocal=window.confirm("El respaldo también contiene una copia local diferente. Aceptar = restaurar la copia local. Cancelar = restaurar la copia principal.");
   if(chooseLocal)restoreData=backup.copiaLocal;
  }
  const proceed=window.confirm("La nube no contiene rutinas. Se restaurará la versión elegida y se reemplazará la copia local de este navegador. ¿Continuar?");
  if(!proceed)return;
  if(typeof window.resolverGimnasioConflicto!=="function")throw new Error("No está disponible la restauración transaccional.");
  status("Restaurando rutinas…","info");
  const result=await window.resolverGimnasioConflicto("local",restoreData,Number(cloud&&cloud.revision)||0);
  window.establecerRevisionGimnasioNube?.(result.revision);
  localStorage.setItem(KEY,JSON.stringify(result.datos));
  localStorage.removeItem(KEY+"_conflictoPendiente");
  status("Rutinas restauradas. La página se actualizará para volver a cargar la versión de la nube.","ok");
  setTimeout(()=>location.reload(),900);
 }
 function init(){
  if(!$("toritoGymBackup"))return;
  $("toritoGymExport")?.addEventListener("click",()=>exportBackup().catch(e=>status(e.message||"No se pudo exportar.","error")));
  $("toritoGymImport")?.addEventListener("click",()=>{if(!window.TORITO_PERMISOS){status("TORITO todavía está validando tu perfil.","warn");return;}if(!window.TORITO_PERMISOS.puedeEditar){status("Tu perfil no tiene permiso para restaurar rutinas.","error");return;}$("toritoGymBackupFile")?.click()});
  $("toritoGymBackupFile")?.addEventListener("change",async e=>{const file=e.target.files&&e.target.files[0];e.target.value="";if(!file)return;try{await importBackup(file)}catch(error){status(error.message||"No se pudo importar el respaldo.","error")}});
  if($("toritoGymImport"))$("toritoGymImport").hidden=!window.TORITO_PERMISOS?.puedeEditar;
  window.addEventListener("torito-permisos-listos",event=>{if($("toritoGymImport"))$("toritoGymImport").hidden=!event.detail?.puedeEditar;});
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
