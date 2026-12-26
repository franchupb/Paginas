/* TORITO · Respaldo gratuito de rutinas de gimnasio en USB/SSD.
   La restauración se habilita solo cuando Firestore no contiene rutinas. */
(function(){
 "use strict";
 const $=id=>document.getElementById(id);
 const KEY="gimnasioTORITORutinasV1";
 const DIVISIONES=["Sub 10","Sub 12","Sub 14","Sub 16","Primera"];
 const normalizarDivision=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
 function permisosActuales(){
  const p=window.TORITO_PERMISOS;
  if(!p)throw new Error("TORITO todavía está validando tu perfil.");
  if(p.puedeEditar!==true)throw new Error("Tu perfil no tiene permiso para gestionar respaldos de Gimnasio.");
  const admin=p.rol==="admin";
  const permitidas=new Set((admin?DIVISIONES:(Array.isArray(p.categorias)?p.categorias:[]))
   .map(normalizarDivision).filter(Boolean));
  if(!admin&&!permitidas.size)throw new Error("Tu perfil no tiene categorías habilitadas para respaldar.");
  return {admin,permitidas};
 }
 function categoriaDeClave(key){
  const general=String(key).match(/^GENERAL::(.+)$/i);
  if(general)return DIVISIONES.find(d=>normalizarDivision(d)===normalizarDivision(general[1]))||null;
  const individual=String(key).match(/^INDIVIDUAL::([^:]+)::/i);
  if(individual)return DIVISIONES.find(d=>normalizarDivision(d)===normalizarDivision(individual[1]))||null;
  return null;
 }
 function filtrarDatosPorPermiso(data,label,modoImportacion=false,permitirVacio=false){
  const permisos=permisosActuales(),resultado=Object.create(null);
  if(!data||typeof data!=="object"||Array.isArray(data))throw new Error(label+" no tiene una estructura válida.");
  for(const [key,value] of Object.entries(data)){
   if(["__proto__","prototype","constructor"].includes(key))throw new Error(label+" contiene una clave no permitida.");
   const categoria=categoriaDeClave(key);
   if(!categoria){
    if(permisos.admin){resultado[key]=value;continue;}
    if(modoImportacion)throw new Error(label+" contiene una sección que no se puede asociar a una categoría autorizada. No se importó nada.");
    continue;
   }
   if(!permisos.admin&&!permisos.permitidas.has(normalizarDivision(categoria))){
    if(modoImportacion)throw new Error(label+" contiene datos de "+categoria+", categoría no habilitada para tu perfil. No se importó nada.");
    continue;
   }
   resultado[key]=value;
  }
  if(!Object.keys(resultado).length&&!permitirVacio)throw new Error(label+" no contiene datos de tus categorías habilitadas.");
  return resultado;
 }
 function filtrarCopiaConflicto(conflict,label){
  if(!conflict||typeof conflict!=="object")return null;
  const salida={...conflict};
  if(conflict.local)salida.local=filtrarDatosPorPermiso(conflict.local,label+" (local)",false,true);
  if(conflict.nube)salida.nube=filtrarDatosPorPermiso(conflict.nube,label+" (nube)",false,true);
  if(!salida.local||!Object.keys(salida.local).length||!salida.nube||!Object.keys(salida.nube).length)return null;
  return salida;
 }
 function status(message,kind){const el=$("toritoGymBackupStatus");if(el){el.textContent=message;el.dataset.state=kind||"info";}}
 function download(data,name){const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);}
 function hasData(data){
  if(!data||typeof data!=="object"||Array.isArray(data))return false;
  // Gimnasio conserva estructuras vacías para que la interfaz pueda arrancar.
  // No deben bloquear una restauración si no contienen rutinas con información.
  // Si aparece una estructura desconocida, se bloquea por seguridad.
  for(const [key,rutinas] of Object.entries(data)){
   if(!key||key.length>240||!Array.isArray(rutinas))return true;
   if(rutinas.some(rutina=>{
    if(!rutina||typeof rutina!=="object"||Array.isArray(rutina))return true;
    if(typeof window.rutinaTieneDatos==="function")return window.rutinaTieneDatos(rutina);
    return rutina.guardada===true||rutina.eliminada===true||!!String(rutina.nombre||"").trim();
   }))return true;
  }
  return false;
 }
 function validarDatosRutinas(data,label){
  if(!data||typeof data!=="object"||Array.isArray(data))throw new Error(label+" no tiene una estructura válida.");
  const claves=Object.keys(data);
  if(claves.length>1000)throw new Error(label+" contiene demasiadas categorías o planteles.");
  let total=0;
  for(const [key,rutinas] of Object.entries(data)){
   if(!key||key.length>240||!Array.isArray(rutinas))throw new Error(label+" contiene una sección inválida.");
   total+=rutinas.length;
   if(total>10000)throw new Error(label+" supera el límite de 10.000 rutinas.");
   if(rutinas.some(rutina=>!rutina||typeof rutina!=="object"||Array.isArray(rutina)))throw new Error(label+" contiene una rutina inválida.");
  }
  // Firestore limita cada documento a 1 MiB; dejamos margen para campos de revisión y metadatos.
  let bytes=0;
  try{bytes=new TextEncoder().encode(JSON.stringify(data)).length}catch(_){throw new Error(label+" contiene datos que no se pueden serializar.");}
  if(bytes>850*1024)throw new Error(label+" supera el tamaño seguro de restauración (850 KB). Dividí el respaldo antes de restaurarlo.");
  return true;
 }
 async function waitCloud(){
  if(window.firebaseGimnasioReady)await window.firebaseGimnasioReady;
  if(typeof window.cargarGimnasioNube!=="function")throw new Error("La conexión con Gimnasio todavía no está disponible.");
 }
 async function exportBackup(){
  const permisos=permisosActuales();
  await waitCloud();
  const cloud=await window.cargarGimnasioNube();
  const localOriginal=(()=>{try{return JSON.parse(localStorage.getItem(KEY)||"null")}catch(_){return null}})();
  const cloudOriginal=cloud&&cloud.datos?cloud.datos:null;
  const principalOriginal=cloudOriginal||localOriginal;
  if(!principalOriginal||typeof principalOriginal!=="object")throw new Error("No se encontraron rutinas para exportar.");
  const data=filtrarDatosPorPermiso(principalOriginal,"La copia principal");
  const localFiltrada=localOriginal?filtrarDatosPorPermiso(localOriginal,"La copia local",false,true):null;
  const local=localFiltrada&&Object.keys(localFiltrada).length?localFiltrada:null;
  const conflictOriginal=(()=>{try{return JSON.parse(localStorage.getItem(KEY+"_conflictoPendiente")||"null")}catch(_){return null}})();
  const conflict=conflictOriginal?filtrarCopiaConflicto(conflictOriginal,"El conflicto guardado"):null;
  const backup={format:"TORITO_GYM_BACKUP",version:1,exportedAt:new Date().toISOString(),source:cloudOriginal?"cloud":"local-device",categories:permisos.admin?DIVISIONES.filter(d=>Object.keys(data).some(k=>categoriaDeClave(k)===d)):DIVISIONES.filter(d=>permisos.permitidas.has(normalizarDivision(d))),includesMediaBinary:false,includesLocalCopy:!!local,includesConflictCopies:!!(conflict&&conflict.local&&conflict.nube),note:"Incluye solamente las categorías habilitadas para el perfil que genera el respaldo. Los videos, imágenes y PDF originales siguen en el USB/SSD.",datos:data,copiaLocal:local,conflictoPendiente:conflict};
  download(backup,"TORITO_Gimnasio_Respaldo_"+new Date().toISOString().slice(0,10)+".json");
  status("Respaldo exportado. Fuente: "+backup.source+". Guardá el JSON en TORITO_MULTIMEDIA/07_RESPALDOS del USB/SSD.","ok");
 }
 async function importBackup(file){
  const p=window.TORITO_PERMISOS;
  if(!p)throw new Error("TORITO todavía está validando tu perfil.");
  if(!p.puedeEditar)throw new Error("Tu perfil no tiene permiso para restaurar rutinas.");
  if(!file||typeof file.size!=="number"||file.size<=0)throw new Error("Seleccioná un archivo de respaldo válido.");
  if(file.size>25*1024*1024)throw new Error("El respaldo supera 25 MB.");
  const backup=JSON.parse(await file.text());
  if(!backup||backup.format!=="TORITO_GYM_BACKUP"||backup.version!==1||!backup.datos||typeof backup.datos!=="object"||Array.isArray(backup.datos))throw new Error("El archivo no es un respaldo compatible de Gimnasio TORITO.");
  validarDatosRutinas(backup.datos,"La copia principal");
  backup.datos=filtrarDatosPorPermiso(backup.datos,"La copia principal",true);
  if(backup.copiaLocal!==null&&backup.copiaLocal!==undefined){validarDatosRutinas(backup.copiaLocal,"La copia local");backup.copiaLocal=filtrarDatosPorPermiso(backup.copiaLocal,"La copia local",true);}
  if(backup.conflictoPendiente!==null&&backup.conflictoPendiente!==undefined){
   const c=backup.conflictoPendiente;
   if(!c||typeof c!=="object"||Array.isArray(c)||!c.local||!c.nube)throw new Error("El respaldo contiene un conflicto incompleto.");
   validarDatosRutinas(c.local,"La versión local del conflicto");
   validarDatosRutinas(c.nube,"La versión de nube del conflicto");
   c.local=filtrarDatosPorPermiso(c.local,"La versión local del conflicto",true);
   c.nube=filtrarDatosPorPermiso(c.nube,"La versión de nube del conflicto",true);
  }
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
  let cacheLocalActualizada=true;
  try{
   localStorage.setItem(KEY,JSON.stringify(result.datos));
   localStorage.removeItem(KEY+"_conflictoPendiente");
  }catch(error){
   // La transacción de nube ya confirmó la restauración. Un fallo de caché local
   // no debe presentarse como si la escritura remota hubiera fallado.
   cacheLocalActualizada=false;
   console.warn("La nube restauró las rutinas, pero no se pudo actualizar la caché local:",error);
  }
  status(cacheLocalActualizada
   ?"Rutinas restauradas en la nube. La página se actualizará para volver a cargar la versión sincronizada."
   :"Rutinas restauradas en la nube. No se pudo actualizar la caché local; la página se recargará para recuperar los datos sincronizados.","ok");
  setTimeout(()=>location.reload(),900);
 }
 function init(){
  if(!$("toritoGymBackup"))return;
  $("toritoGymExport")?.addEventListener("click",()=>exportBackup().catch(e=>status(e.message||"No se pudo exportar.","error")));
  $("toritoGymImport")?.addEventListener("click",()=>{if(!window.TORITO_PERMISOS){status("TORITO todavía está validando tu perfil.","warn");return;}if(!window.TORITO_PERMISOS.puedeEditar){status("Tu perfil no tiene permiso para restaurar rutinas.","error");return;}$("toritoGymBackupFile")?.click()});
  $("toritoGymBackupFile")?.addEventListener("change",async e=>{const file=e.target.files&&e.target.files[0];e.target.value="";if(!file)return;try{await importBackup(file)}catch(error){status(error.message||"No se pudo importar el respaldo.","error")}});
  const migrationButton=$("toritoGymMigrateCategories");
  if($("toritoGymImport"))$("toritoGymImport").hidden=!window.TORITO_PERMISOS?.puedeEditar;
  if(migrationButton)migrationButton.hidden=window.TORITO_PERMISOS?.rol!=="admin";
  migrationButton?.addEventListener("click",async()=>{
   if(window.TORITO_PERMISOS?.rol!=="admin")return;
   if(!window.confirm("Se copiarán las rutinas a documentos separados por categoría. Los datos originales no se borrarán ni sobrescribirán. ¿Continuar?"))return;
   migrationButton.disabled=true;status("Migrando rutinas por categoría…","info");
   try{const r=await window.toritoMigrarGimnasioPorCategoria();status("Migración finalizada · categorías copiadas: "+r.migradas+" · ya existentes: "+r.existentes+" · vacías: "+r.vacias+". Los originales se conservaron.","ok");}
   catch(error){console.error("Migración de Gimnasio",error);status(error.message||"No se pudo completar la migración.","error");}
   finally{migrationButton.disabled=false;}
  });
  window.addEventListener("torito-permisos-listos",event=>{if($("toritoGymImport"))$("toritoGymImport").hidden=!event.detail?.puedeEditar;if(migrationButton)migrationButton.hidden=event.detail?.rol!=="admin";});
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
