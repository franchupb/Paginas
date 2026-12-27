/* TORITO · Google Drive API v3.
 * OAuth 2.0 con Google Identity Services; alcance drive.file.
 * El token de acceso permanece solo en memoria. Cargas reanudables.
 */
(() => {
  "use strict";
  if (window.TORITO_DRIVE) return;
  const CLIENT_KEY="toritoDriveClientId", ROOT_KEY="toritoDriveRootFolderId";
  const ROOT_NAME="TORITO", FOLDER_MIME="application/vnd.google-apps.folder";
  const SCOPE="https://www.googleapis.com/auth/drive.file";
  let clientId="", accessToken="", tokenExpiresAt=0, tokenClient=null, gisPromise=null, rootFolderId="", busy=false;
  const statusText=message=>{const el=document.getElementById("toritoDriveGlobalStatus");if(el)el.textContent=message;};
  function readConfig(){try{clientId=String(localStorage.getItem(CLIENT_KEY)||window.TORITO_DRIVE_CLIENT_ID||"").trim();rootFolderId=String(localStorage.getItem(ROOT_KEY)||"").trim();}catch(_){clientId=String(window.TORITO_DRIVE_CLIENT_ID||"").trim();}}
  function setClientId(value){
    const clean=String(value||"").trim();
    if(clean&&!/^[0-9]+-[a-z0-9-]+\.apps\.googleusercontent\.com$/i.test(clean))throw new Error("El Client ID no tiene el formato esperado de Google OAuth para aplicaciones web.");
    clientId=clean;
    try{if(clean)localStorage.setItem(CLIENT_KEY,clean);else localStorage.removeItem(CLIENT_KEY);}catch(_){throw new Error("El navegador no permitió guardar la configuración local de Google Drive.");}
    return getStatus();
  }
  function loadGIS(){
    if(window.google?.accounts?.oauth2)return Promise.resolve();
    if(gisPromise)return gisPromise;
    gisPromise=new Promise((resolve,reject)=>{
      const existing=document.querySelector('script[data-torito-google-identity]');
      const script=existing||document.createElement("script");
      const fail=()=>{gisPromise=null;reject(new Error("No se pudo cargar Google Identity Services. Revisá la conexión y los bloqueadores del navegador."));};
      script.src="https://accounts.google.com/gsi/client";script.async=true;script.defer=true;script.dataset.toritoGoogleIdentity="1";
      script.onload=()=>window.google?.accounts?.oauth2?resolve():fail();script.onerror=fail;
      if(!existing)document.head.appendChild(script);
    });
    return gisPromise;
  }
  async function connect(){
    readConfig();if(!clientId)throw new Error("Primero configurá el Client ID OAuth de Google en Multimedia.");
    await loadGIS();
    return new Promise((resolve,reject)=>{
      try{
        tokenClient=window.google.accounts.oauth2.initTokenClient({
          client_id:clientId,scope:SCOPE,
          callback:response=>{
            if(response?.error||!response?.access_token){reject(new Error(response?.error_description||response?.error||"Google no autorizó el acceso a Drive."));return;}
            accessToken=response.access_token;tokenExpiresAt=Date.now()+Math.max(60,Number(response.expires_in||3600)-90)*1000;
            ensureStructure().then(structure=>{
              const folder=structure.root;
              rootFolderId=folder.id;try{localStorage.setItem(ROOT_KEY,rootFolderId);}catch(_){}
              statusText("Google Drive conectado. Estructura de carpetas TORITO verificada.");
              resolve({connected:true,rootFolderId,name:folder.name});
            }).catch(reject);
          },
          error_callback:error=>reject(new Error(error?.message||"No se pudo completar la autorización de Google.")),
          ux_mode:"popup"
        });
        tokenClient.requestAccessToken({prompt:"consent"});
      }catch(error){reject(error);}
    });
  }
  function requireToken(){if(!accessToken||Date.now()>=tokenExpiresAt){accessToken="";tokenExpiresAt=0;throw new Error("La autorización de Google Drive venció. Volvé a conectar Drive.");}return accessToken;}
  async function api(path,options={}){
    const response=await fetch("https://www.googleapis.com/drive/v3/"+path,{...options,headers:{Authorization:"Bearer "+requireToken(),...(options.headers||{})}});
    if(response.status===401){accessToken="";tokenExpiresAt=0;throw new Error("Google Drive venció la autorización. Volvé a conectar la cuenta.");}
    if(!response.ok){let detail="";try{detail=(await response.json())?.error?.message||"";}catch(_){}throw new Error("Google Drive respondió "+response.status+(detail?": "+detail:"."));}
    return response.status===204?null:response.json();
  }
  function escapeQuery(value){return String(value).replace(/\\/g,"\\\\").replace(/'/g,"\\'");}
  async function findFolder(name,parentId){
    const parentClause=parentId?"'"+escapeQuery(parentId)+"' in parents and ":"";
    const q=parentClause+"name = '"+escapeQuery(name)+"' and mimeType = '"+FOLDER_MIME+"' and trashed = false";
    const result=await api("files?q="+encodeURIComponent(q)+"&pageSize=100&orderBy=name&fields="+encodeURIComponent("files(id,name,mimeType,parents,webViewLink)"));
    return result.files?.[0]||null;
  }
  async function createFolder(name,parentId){
    const metadata={name,mimeType:FOLDER_MIME};if(parentId)metadata.parents=[parentId];
    return api("files?fields="+encodeURIComponent("id,name,mimeType,parents,webViewLink"),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(metadata)});
  }
  async function ensureFolder(name,parentId){return (await findFolder(name,parentId))||createFolder(name,parentId);}
  async function ensureRootFolder(){
    if(rootFolderId){
      try{const known=await api("files/"+encodeURIComponent(rootFolderId)+"?fields=id,name,mimeType,trashed");if(known&&known.mimeType===FOLDER_MIME&&!known.trashed)return known;}
      catch(_){rootFolderId="";try{localStorage.removeItem(ROOT_KEY);}catch(__){}}
    }
    return (await findFolder(ROOT_NAME,null))||createFolder(ROOT_NAME,null);
  }
  async function ensureFolderPath(path){
    let folder=await ensureRootFolder();
    for(const part of String(path||"").split("/").map(x=>x.trim()).filter(Boolean))folder=await ensureFolder(part,folder.id);
    return folder;
  }
  async function ensureStructure(){
    const root=await ensureRootFolder(),folders=[];
    const season=await ensureFolder("TEMPORADA 2027",root.id);
    for(const division of ["SUB 10","SUB 12","SUB 14","SUB 16","PRIMERA"])folders.push(await ensureFolder(division,season.id));
    const library=await ensureFolder("BIBLIOTECA DE EJERCICIOS",root.id);
    for(const area of ["Físicos","Tácticos","Gimnasio"])folders.push(await ensureFolder(area,library.id));
    await ensureFolder("PLANIFICACIÓN",root.id);
    const performance=await ensureFolder("RENDIMIENTOS",root.id);
    for(const area of ["Evaluaciones","Tiempos","Informes PDF"])folders.push(await ensureFolder(area,performance.id));
    const multimedia=await ensureFolder("MULTIMEDIA",root.id);
    for(const area of ["Imágenes","Videos","Documentos"])folders.push(await ensureFolder(area,multimedia.id));
    folders.push(await ensureFolder("RESPALDOS",root.id));
    return {root,folders};
  }
  async function listFiles(parentId,pageToken){
    const parent=parentId||(await ensureRootFolder()).id,q="'"+escapeQuery(parent)+"' in parents and trashed = false";
    const params=new URLSearchParams({q,pageSize:"1000",orderBy:"folder,name",fields:"nextPageToken,files(id,name,mimeType,size,modifiedTime,webViewLink,thumbnailLink,parents)"});
    if(pageToken)params.set("pageToken",pageToken);
    return api("files?"+params.toString());
  }
  function uploadResumable(file,folderId,onProgress){
    const token=requireToken(),mime=file.type||"application/octet-stream",metadata={name:file.name,mimeType:mime,parents:[folderId]};
    return new Promise((resolve,reject)=>{
      const init=new XMLHttpRequest();
      init.open("POST","https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size,modifiedTime,webViewLink,parents");
      init.setRequestHeader("Authorization","Bearer "+token);init.setRequestHeader("Content-Type","application/json; charset=UTF-8");
      init.setRequestHeader("X-Upload-Content-Type",mime);init.setRequestHeader("X-Upload-Content-Length",String(file.size));
      init.onload=()=>{
        if(init.status<200||init.status>=300){reject(new Error("No se pudo iniciar la carga a Drive ("+init.status+")."));return;}
        const location=init.getResponseHeader("Location");if(!location){reject(new Error("Google Drive no devolvió la dirección de carga reanudable."));return;}
        const upload=new XMLHttpRequest();upload.open("PUT",location);upload.setRequestHeader("Content-Type",mime);
        upload.upload.onprogress=event=>{if(event.lengthComputable&&typeof onProgress==="function")onProgress(Math.round(event.loaded/event.total*100));};
        upload.onload=()=>{if(upload.status<200||upload.status>=300){reject(new Error("La carga a Drive no terminó correctamente ("+upload.status+")."));return;}try{resolve(JSON.parse(upload.responseText));}catch(_){reject(new Error("Drive recibió el archivo, pero no devolvió confirmación."));}};
        upload.onerror=()=>reject(new Error("Se interrumpió la conexión durante la carga a Drive."));
        upload.onabort=()=>reject(new Error("La carga a Drive fue cancelada."));upload.send(file);
      };
      init.onerror=()=>reject(new Error("No se pudo iniciar la transferencia a Drive."));init.send(JSON.stringify(metadata));
    });
  }
  async function uploadFile(file,path="MULTIMEDIA",onProgress){
    if(!file||typeof file.size!=="number")throw new Error("No se recibió un archivo válido.");
    if(busy)throw new Error("Ya hay una transferencia a Google Drive en curso.");
    busy=true;try{const folder=await ensureFolderPath(path);return await uploadResumable(file,folder.id,onProgress);}finally{busy=false;}
  }
  async function downloadFile(fileId){
    const response=await fetch("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(fileId)+"?alt=media",{headers:{Authorization:"Bearer "+requireToken()}});
    if(response.status===401){accessToken="";tokenExpiresAt=0;throw new Error("La autorización de Drive venció. Volvé a conectar la cuenta.");}
    if(!response.ok)throw new Error("No se pudo descargar el archivo de Drive ("+response.status+").");
    return response.blob();
  }
  function disconnect(){accessToken="";tokenExpiresAt=0;tokenClient=null;statusText("Google Drive desconectado en esta pestaña. La configuración y los archivos no se eliminaron.");return getStatus();}
  function getStatus(){readConfig();return {configured:!!clientId,connected:!!accessToken&&Date.now()<tokenExpiresAt,busy,clientId,rootFolderId};}
  function injectPanel(){
    if(document.getElementById("toritoDriveLauncher"))return;
    const style=document.createElement("style");
    style.textContent="#toritoDriveLauncher{position:fixed;right:18px;bottom:76px;z-index:9996;border:1px solid #3a4352;border-radius:999px;padding:11px 15px;background:#1e242d;color:#fff;font-weight:800;box-shadow:0 5px 22px #0003;cursor:pointer}"+
      "#toritoDrivePanel{position:fixed;right:18px;bottom:126px;z-index:9997;width:min(390px,calc(100vw - 28px));padding:16px;border:1px solid var(--torito-borde,#dce1e8);border-radius:15px;background:var(--torito-superficie,#fff);color:var(--torito-texto,#202733);box-shadow:0 12px 40px #0003;font:14px system-ui;box-sizing:border-box}"+
      "#toritoDrivePanel[hidden]{display:none}.td-head{display:flex;justify-content:space-between;align-items:center;gap:10px}.td-actions{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}"+
      "#toritoDrivePanel button{border:1px solid var(--torito-borde,#dce1e8);border-radius:8px;padding:9px 11px;background:var(--torito-superficie-2,#f3f5f7);color:var(--torito-texto,#202733);font-weight:750;cursor:pointer}"+
      "#toritoDrivePanel button.primary{background:#f47721;border-color:#f47721;color:#fff}"+
      "#toritoDriveClientId{width:100%;box-sizing:border-box;margin-top:6px;padding:10px;border:1px solid var(--torito-borde,#dce1e8);border-radius:8px;background:var(--torito-control,#fff);color:var(--torito-texto,#202733)}"+
      "#toritoDriveGlobalStatus{font-size:12px;line-height:1.45;min-height:30px;color:var(--torito-texto-suave,#687386)}"+
      "@media(max-width:600px){#toritoDriveLauncher{right:12px;bottom:72px}#toritoDrivePanel{right:12px;bottom:120px}}";
    document.head.appendChild(style);
    const button=document.createElement("button");button.id="toritoDriveLauncher";button.type="button";button.textContent="Drive";button.setAttribute("aria-expanded","false");
    const panel=document.createElement("section");panel.id="toritoDrivePanel";panel.hidden=true;
    panel.innerHTML='<div class="td-head"><b>TORITO · Google Drive</b><button id="toritoDriveClose" type="button" aria-label="Cerrar">✕</button></div>'+
      '<label style="display:block;margin-top:12px;font-size:12px;font-weight:750">Client ID OAuth de Google<input id="toritoDriveClientId" type="text" autocomplete="off" spellcheck="false" placeholder="123456789-....apps.googleusercontent.com" style="display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:10px"></label>'+
      '<div class="td-actions"><button id="toritoDriveSaveClient" type="button">Guardar configuración</button><button class="primary" id="toritoDriveConnect" type="button">Conectar Drive</button><button id="toritoDriveDisconnect" type="button">Desconectar</button></div>'+
      '<p id="toritoDriveGlobalStatus" aria-live="polite">Drive todavía no está configurado.</p><small>El Client ID es público. Google solicita autorización y el token no se guarda en el dispositivo.</small>';
    document.body.append(button,panel);const $=id=>document.getElementById(id);$("toritoDriveClientId").value=clientId;
    button.addEventListener("click",()=>{panel.hidden=!panel.hidden;button.setAttribute("aria-expanded",String(!panel.hidden));});
    $("toritoDriveClose").addEventListener("click",()=>{panel.hidden=true;button.setAttribute("aria-expanded","false");});
    $("toritoDriveSaveClient").addEventListener("click",()=>{try{setClientId($("toritoDriveClientId").value);statusText(clientId?"Configuración de Google Drive guardada en este navegador.":"Se quitó el Client ID de este navegador.");}catch(error){statusText(error.message);}});
    $("toritoDriveConnect").addEventListener("click",async()=>{try{setClientId($("toritoDriveClientId").value);statusText("Conectando con Google…");await connect();}catch(error){statusText(error.message||"No se pudo conectar con Google Drive.");}});
    $("toritoDriveDisconnect").addEventListener("click",disconnect);
  }
  readConfig();
  window.TORITO_DRIVE=Object.freeze({version:1,connect,disconnect,setClientId,getStatus,ensureFolderPath,ensureStructure,listFiles,uploadFile,downloadFile});
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",injectPanel,{once:true});else injectPanel();
  function applyRoleVisibility(profile){
    if(profile?.rol!=="jugadora")return;
    const launcher=document.getElementById("toritoDriveLauncher"),panel=document.getElementById("toritoDrivePanel");
    if(launcher)launcher.hidden=true;
    if(panel)panel.hidden=true;
  }
  if(window.TORITO_PERMISOS)applyRoleVisibility(window.TORITO_PERMISOS);
  window.addEventListener("torito-permisos-listos",event=>applyRoleVisibility(event.detail));
  window.dispatchEvent(new Event("torito-drive-ready"));
})();