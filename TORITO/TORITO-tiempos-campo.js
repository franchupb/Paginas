"use strict";
const $=id=>document.getElementById(id),wait=ms=>new Promise(r=>setTimeout(r,ms));
const uid=()=>crypto.randomUUID?crypto.randomUUID():"campo-"+Date.now()+"-"+Math.random().toString(36).slice(2);
const sessionCode=()=>{const a=[...Array.from({length:3},()=>String(crypto.getRandomValues(new Uint8Array(1))[0]%10)),...Array.from({length:3},()=>String.fromCharCode(65+crypto.getRandomValues(new Uint8Array(1))[0]%26))];for(let i=a.length-1;i>0;i--){const j=crypto.getRandomValues(new Uint8Array(1))[0]%(i+1);[a[i],a[j]]=[a[j],a[i]];}return a.join("");};
const fmt=ms=>{ms=Math.max(0,ms||0);return String(Math.floor(ms/60000)).padStart(2,"0")+":"+String(Math.floor(ms/1000)%60).padStart(2,"0")+"."+String(Math.floor(ms%1000)).padStart(3,"0");};
const num=(id,min,max,d)=>Math.max(min,Math.min(max,Number.isFinite(Number($(id).value))?Math.round(Number($(id).value)):d));
const ps=()=>Array.from($("addJugadora")?.options||[]).filter(o=>o.value).map(o=>({id:o.value,name:o.textContent.trim()})).filter(p=>p.name&&!/seleccion/i.test(p.name));
const cat=()=>$("selectorCategoriaGlobal")?.value||"";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const set=(b,t,d)=>{b.textContent=t;b.disabled=!!d;};
function playerPayload(players){return players.map(p=>{const meta=window.TORITO_TIEMPOS_REPORT_API?.getPlayerMeta?.(p.id,p.name)||{};return{id:p.id,name:p.name,position:meta.posicion||meta.puesto||""};});}
async function publishLive(payload){for(let i=0;i<80&&typeof window.TORITO_LIVE_TIMING_API?.update!=="function";i++)await wait(100);if(typeof window.TORITO_LIVE_TIMING_API?.update!=="function")throw Error("No está disponible la sincronización en vivo. Recargá la página.");return window.TORITO_LIVE_TIMING_API.update(payload);}
async function startLive(payload){for(let i=0;i<80&&typeof window.TORITO_LIVE_TIMING_API?.start!=="function";i++)await wait(100);if(typeof window.TORITO_LIVE_TIMING_API?.start!=="function")throw Error("No está disponible la sincronización en vivo. Recargá la página.");return window.TORITO_LIVE_TIMING_API.start(payload);}
function showPlayerLink(mode,sessionId){const suffix=mode==="individual"?"Individual":"Grupal",box=$("campoEnlaceJugadoras"+suffix),link=$("campoUrlJugadoras"+suffix),code=$("campoCodigoJugadoras"+suffix);if(!box||!link||!code)return;const url=new URL("TORITO-tiempos.html",location.href);url.searchParams.set("sesion",sessionId);link.href=url.href;code.textContent=sessionId;const copy=$("campoCopiarEnlace"+suffix);if(copy)copy.onclick=async()=>{try{await navigator.clipboard.writeText(url.href);copy.textContent="Enlace copiado";}catch(_){copy.textContent="Copiá el enlace desde Abrir Modo Jugadora";}};box.hidden=false;}
function tabs(){
 const items=[
  {tab:$("tabCampoIndividual"),panel:$("campoIndividual"),key:"individual"},
  {tab:$("tabCampoGrupal"),panel:$("campoGrupal"),key:"grupal"},
  {tab:$("tabCampoEnVivo"),panel:$("campoEnVivo"),key:"live"}
 ];
 const player=window.TORITO_PERMISOS?.rol==="jugadora";
 const requestedLive=new URLSearchParams(location.search).get("vista")==="en-vivo"||location.hash.toLowerCase()==="#en-vivo";
 const show=key=>items.forEach(item=>{
  const active=item.key===key;
  if(item.tab){item.tab.classList.toggle("activo",active);item.tab.hidden=player&&item.key!=="live";item.tab.setAttribute("aria-selected",String(active));}
  if(item.panel){item.panel.hidden=!active;item.panel.classList.toggle("oculto",!active);}
 });
 const setAddress=key=>{
  const url=new URL(location.href);
  url.searchParams.delete("vista");
  url.hash=key==="live"?"en-vivo":"";
  history.replaceState(null,"",url.pathname+url.search+url.hash);
 };
 items.forEach(item=>item.tab?.addEventListener("click",()=>{if(!player){show(item.key);setAddress(item.key);}}));
 window.addEventListener("hashchange",()=>show(player?"live":(location.hash.toLowerCase()==="#en-vivo"?"live":"individual")));
 show(player||requestedLive?"live":"individual");
 if(requestedLive)setAddress("live");
}
function fill(){const all=ps(),a=$("campoJugadoraIndividual"),b=$("campoJugadorasGrupal"),old=a.value,sel=new Set(Array.from(b.selectedOptions).map(o=>o.value)),opts=all.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join("");a.innerHTML='<option value="">Seleccioná una jugadora</option>'+opts;if(all.some(p=>p.id===old))a.value=old;b.innerHTML=opts;Array.from(b.options).forEach(o=>o.selected=sel.has(o.value));renderGroupSelector(all,sel);}function renderGroupSelector(all=ps(),selected=new Set(Array.from($("campoJugadorasGrupal").selectedOptions).map(o=>o.value))){const list=$("campoGrupoLista"),search=$("campoGrupoBuscar"),count=$("campoGrupoSeleccionadas");if(!list)return;const term=(search?.value||"").trim().toLocaleLowerCase("es");const visible=all.filter(p=>p.name.toLocaleLowerCase("es").includes(term));count.textContent=selected.size+" seleccionada"+(selected.size===1?"":"s");list.innerHTML=visible.length?visible.map(p=>'<label class="campo-selector-opcion"><input type="checkbox" data-player-id="'+esc(p.id)+'" '+(selected.has(p.id)?"checked":"")+'><span>'+esc(p.name)+'</span></label>').join(""):'<div class="campo-selector-vacio">'+(all.length?"No hay coincidencias con esa búsqueda.":"No hay jugadoras cargadas en esta categoría.")+'</div>';list.querySelectorAll("input[data-player-id]").forEach(input=>input.addEventListener("change",()=>{const option=Array.from($("campoJugadorasGrupal").options).find(o=>o.value===input.dataset.playerId);if(option)option.selected=input.checked;renderGroupSelector(all,new Set(Array.from($("campoJugadorasGrupal").selectedOptions).map(o=>o.value)));}));}
function normalizarCategoriaCampo(value){return String(value||"").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");}
function auth(category=cat()){
 const p=window.TORITO_PERMISOS,role=String(p?.rol||"").toLowerCase();
 if(!p||role==="jugadora")throw Error("Tu perfil no tiene permiso para registrar mediciones.");
 if(!category)throw Error("Seleccioná primero la categoría del plantel.");
 const normalized=normalizarCategoriaCampo(category);
 const allowed=(p.categorias||[]).some(value=>normalizarCategoriaCampo(value)===normalized);
 const staffRole=["admin","coordinadora","cuerpo_tecnico"].includes(role);
 if(!staffRole&&p.puedeEditar!==true)throw Error("Tu perfil no tiene permiso para registrar mediciones.");
 if(role!=="admin"&&!allowed)throw Error("Tu perfil no tiene permiso para registrar mediciones en "+category+".");
 if(role==="coordinadora"&&normalized!=="primera")throw Error("La coordinación solo puede gestionar Primera.");
}
async function save(mode,players,blocks,dist,rest,start,end,track=[],area="VELOCIDAD",category=cat(),planificacion=null){
 auth(category);for(let i=0;i<80&&typeof window.guardarRegistroTiemposNube!=="function";i++)await wait(150);
 if(typeof window.guardarRegistroTiemposNube!=="function")throw Error("La conexión con la nube todavía no está lista.");
 const saved=[],errors=[];
 for(const p of players){
  const times=blocks.map(b=>b.times[p.id]).filter(Number.isFinite);if(!times.length)continue;
  const r={id:uid(),jugadoraId:p.id,jugadora:p.name,categoria:category,division:category,fecha:new Date(start).toLocaleDateString("en-CA"),areaFuncional:area||"VELOCIDAD",exigenciaMetros:dist,pasadas:times,fc10Pasadas:times.map(()=>null),observaciones:"Captura "+mode+" · descanso "+rest+" s.",creadoEn:new Date(start).toISOString(),actualizadoEn:new Date().toISOString(),updatedAt:new Date().toISOString(),_syncRevision:0,modoCaptura:"campo_"+mode,sesionId:window.__campoSession,distanciaMetros:dist,descansoSegundos:rest,inicioSesion:new Date(start).toISOString(),finSesion:new Date(end).toISOString(),bloques:blocks.map((b,i)=>({numero:i+1,tiempo:b.times[p.id]??null,inicio:b.start||null,fin:b.fin[p.id]||null})),...(planificacion?{planificacion}:{ }),...(track.length?{gpsTrack:track.slice(0,120)}:{})};
  try{await window.guardarRegistroTiemposNube(r);saved.push(r);}catch(error){try{if(typeof window.guardarRegistroTiemposLocalPendiente==="function")window.guardarRegistroTiemposLocalPendiente(r);}catch(localError){console.error("No se pudo conservar la captura local:",localError);}errors.push({jugadora:p.name,message:error?.message||String(error)});}
 }
 saved.errors=errors;return saved;
}
function gps(status){let id=null,track=[];const pauseHidden=()=>{if(document.hidden&&id!==null){navigator.geolocation.clearWatch(id);id=null;status("GPS pausado porque la página pasó a segundo plano. Volvé a iniciar la medición si corresponde.");}};document.addEventListener("visibilitychange",pauseHidden);return{start(){if(!navigator.geolocation||!isSecureContext){status("GPS requiere navegador compatible y HTTPS.");return;}status("Solicitando permiso GPS…");id=navigator.geolocation.watchPosition(p=>{const c=p.coords;if(c.accuracy>80)return;track.push({lat:c.latitude,lon:c.longitude,t:p.timestamp||Date.now(),accuracy:c.accuracy});if(track.length>120)track=track.filter((_,i)=>i%2===0);status("GPS activo · precisión informada ±"+Math.round(c.accuracy)+" m · "+track.length+" puntos");},e=>status(e.code===1?"Permiso GPS denegado.":"Ubicación no disponible o sin respuesta."),{enableHighAccuracy:true,maximumAge:0,timeout:20000});},stop(){if(id!==null)navigator.geolocation.clearWatch(id);id=null;document.removeEventListener("visibilitychange",pauseHidden);},get:()=>track.slice()};}
function render(out,players,blocks){out.innerHTML=players.map(p=>{const t=blocks.map(b=>b.times[p.id]).filter(Number.isFinite);return '<div class="campo-resultado"><span>'+esc(p.name)+' · '+t.length+'/'+blocks.length+' bloques</span><strong>'+(t.length?fmt(Math.min(...t)*1000):"—")+'</strong></div>';}).join("");}
function individual(){
 const start=$("campoIniciarIndividual"),finish=$("campoFinalizarBloqueIndividual"),pause=$("campoPausarIndividual"),end=$("campoFinalizarSesionIndividual"),clock=$("campoRelojIndividual"),status=$("campoEstadoIndividual"),progress=$("campoProgresoIndividual"),out=$("campoResultadosIndividual"),tracker=gps(s=>status.textContent=s);
 let running=false,paused=false,ended=false,perf=0,accumulated=0,index=0,count=0,rest=0,dist=0,wall=0,sessionId="",liveStartedAt=null,players=[],blocks=[],raf=0,timer=null,restEnd=0,sessionCategory="";
 const elapsed=()=>accumulated+(running?performance.now()-perf:0);
 const payload=(state,ms=0,closedAt=null)=>({sessionId,categoria:sessionCategory,state,blockIndex:Math.min(count,Math.max(1,index+1)),totalBlocks:count,players:playerPayload(players),blocks,elapsedMs:ms,blockStartedAt:state==="running"?liveStartedAt:null,startedAt:new Date(wall).toISOString(),closedAt,gpsTrack:tracker.get()});
 const paint=()=>{if(running){clock.textContent=fmt(elapsed());raf=requestAnimationFrame(paint);}};
 const sync=async(state,ms=0,closedAt=null)=>{try{await publishLive(payload(state,ms,closedAt));}catch(e){status.textContent="Aviso: "+e.message;}};
 const begin=()=>{if(ended||index>=count)return;running=true;paused=false;accumulated=0;perf=performance.now();liveStartedAt=new Date().toISOString();blocks[index].start=liveStartedAt;status.textContent="Bloque "+(index+1)+" en curso";set(finish,"Finalizar bloque",false);set(pause,"Pausar",false);set(start,"Sesión en curso",true);sync("running",0);paint();};
 start.onclick=async()=>{try{if(index>0){begin();return;}auth();sessionCategory=cat();const p=ps().find(x=>x.id===$("campoJugadoraIndividual").value);if(!p)throw Error("Seleccioná una jugadora.");count=num("campoBloquesIndividual",1,30,5);rest=num("campoDescansoIndividual",0,1800,60);dist=num("campoDistanciaIndividual",1,10000,500);players=[p];blocks=Array.from({length:count},()=>({times:{},fin:{},start:null}));index=0;ended=false;paused=false;wall=Date.now();sessionId=sessionCode();window.__campoSession=sessionId;tracker.stop();if($("campoGpsIndividual").checked)tracker.start();await startLive({sessionId,mode:"individual",categoria:cat(),totalBlocks:count,distance:dist,rest,startedAt:new Date(wall).toISOString(),blockStartedAt:new Date().toISOString(),players:playerPayload(players)});$("campoEnlaceJugadorasIndividual").hidden=true;set(end,"Finalizar sesión",false);begin();}catch(e){status.textContent=e.message;window.mostrarToastTiempos?.(e.message,true);}};
 pause.onclick=()=>{if(running){accumulated=elapsed();running=false;paused=true;cancelAnimationFrame(raf);raf=0;set(pause,"Reanudar",false);set(finish,"Finalizar bloque",false);status.textContent="Cronómetro pausado";sync("paused",accumulated);}else if(paused&&!ended){paused=false;running=true;perf=performance.now();liveStartedAt=new Date().toISOString();set(pause,"Pausar",false);status.textContent="Bloque "+(index+1)+" en curso";sync("running",accumulated);paint();}};
 finish.onclick=()=>{if(!running)return;const ms=elapsed();running=false;paused=false;cancelAnimationFrame(raf);raf=0;blocks[index].times[players[0].id]=ms/1000;blocks[index].fin[players[0].id]=new Date().toISOString();index++;clock.textContent=fmt(ms);set(finish,"Bloque finalizado",true);set(pause,"Pausar",true);render(out,players,blocks);progress.textContent="Bloques completados: "+index+"/"+count;if(index===count){status.textContent="Todos los bloques listos. Finalizá la sesión para guardar.";set(start,"Bloques completos",true);sync("ready",0);return;}restEnd=Date.now()+rest*1000;set(start,"Descanso en curso",true);sync("rest",0);if(!rest){set(start,"Iniciar bloque "+(index+1),false);status.textContent="Descanso finalizado. Iniciá el próximo bloque.";return;}clearInterval(timer);timer=setInterval(()=>{const left=Math.max(0,Math.ceil((restEnd-Date.now())/1000));status.textContent="Descanso · "+left+" s";if(!left){clearInterval(timer);set(start,"Iniciar bloque "+(index+1),false);status.textContent="Descanso finalizado. Iniciá el próximo bloque."; }},200);};
 end.onclick=async()=>{if(ended)return;if(running)finish.click();ended=true;running=false;paused=false;cancelAnimationFrame(raf);raf=0;clearInterval(timer);tracker.stop();end.disabled=true;start.disabled=true;finish.disabled=true;pause.disabled=true;try{const saved=await save("individual",players,blocks,dist,rest,wall,Date.now(),tracker.get(),"VELOCIDAD",sessionCategory);await publishLive(payload("closed",0,new Date().toISOString()));status.textContent="Sesión guardada · "+saved.length+" registro(s) · "+(saved.errors?.length||0)+" error(es) de sincronización."+(saved.errors?.length?" "+saved.errors.map(x=>x.message).join(" · "):"");window.mostrarToastTiempos?.(saved.errors?.length?"Sesión guardada parcialmente. Revisá los errores informados.":"Sesión individual guardada en la nube.",!!saved.errors?.length);}catch(e){ended=false;end.disabled=false;status.textContent=e.message;window.mostrarToastTiempos?.(e.message,true);}};
}
function group(){
 const create=$("campoCrearSesionGrupal"),start=$("campoIniciarGrupal"),end=$("campoFinalizarGrupal"),
       status=$("campoEstadoGrupal"),progress=$("campoProgresoGrupal"),cards=$("campoJugadorasActivas"),
       out=$("campoResultadosGrupal"),area=$("campoAreaGrupal"),plan=$("campoCargarPlanGrupal"),
       planStatus=$("campoPlanEstado"),codeBox=$("campoEnVivoCodigo"),codeValue=$("campoEnVivoCodigoValor"),
       copyCode=$("campoEnVivoCopiarCodigo");
 let players=[],states=[],count=1,rest=60,dist=500,areaName="VELOCIDAD",sessionCategory="",wall=0,sessionId="",planReference=null,created=false,
     firstPassStarted=false,ended=false,tickTimer=null,syncQueue=Promise.resolve(),lastError="",sessionRevision=0,playerRevisions={};
 const storageKey="torito_tiempos_grupal_activa_v2";
 const dateNow=()=>Date.now();
 const iso=t=>new Date(t).toISOString();
 const elapsedFor=s=>s.startedAt?Math.max(0,dateNow()-Date.parse(s.startedAt)):0;
 const remainingFor=s=>s.restUntil?Math.max(0,Date.parse(s.restUntil)-dateNow()):0;
 const seriesDone=s=>s.series.filter(x=>Number.isFinite(x.timeSeconds)).length;
 const fmtRemaining=ms=>fmt(Math.max(0,ms));
 function legacyBlocks(){
  return Array.from({length:count},(_,i)=>{
   const block={times:{},fin:{},start:null};
   states.forEach(s=>{
    const item=s.series[i];
    if(item&&Number.isFinite(item.timeSeconds)){block.times[s.id]=item.timeSeconds;block.fin[s.id]=item.finishedAt||null;}
    if(item?.startedAt&&(!block.start||Date.parse(item.startedAt)<Date.parse(block.start)))block.start=item.startedAt;
   });
   return block;
  });
 }
 function payload(state="running",closedAt=null){
  return {sessionId,categoria:sessionCategory,state,_syncRevision:sessionRevision,playerRevisions:{...playerRevisions},
   blockIndex:Math.max(1,Math.min(count,Math.max(...states.map(s=>s.currentSeries||1)))),
   totalBlocks:count,players:playerPayload(players),playerStates:states.map(s=>({
    id:s.id,name:s.name,position:s.position,state:s.state,currentSeries:s.currentSeries,
    series:s.series.map(x=>({...x})),startedAt:s.series[s.currentSeries-1]?.startedAt||null,
    restUntil:s.restUntil||null,finishedAt:s.finishedAt||null
   })),blocks:legacyBlocks(),elapsedMs:0,blockStartedAt:null,startedAt:iso(wall),
   closedAt,areaFuncional:areaName,distance:dist,rest,seriesTotal:count,planificacion:planReference};
 }
 function persistLocal(){
  try{localStorage.setItem(storageKey,JSON.stringify({sessionId,category:sessionCategory,playerIds:players.map(p=>p.id),planificacion:planReference,sessionRevision,playerRevisions}));}catch(_){}
 }
 function showCode(){
  showPlayerLink("grupal",sessionId);
  if(codeBox)codeBox.hidden=false;
  if(codeValue)codeValue.textContent=sessionId;
  
  if(copyCode)copyCode.onclick=async()=>{try{await navigator.clipboard.writeText(sessionId);copyCode.textContent="Código copiado";}catch(_){copyCode.textContent="No se pudo copiar";}};
 }
 function sync(state="running",closedAt=null){
  if(!window.TORITO_LIVE_TIMING_API?.update){status.textContent="Sin servicio de sincronización en vivo.";return Promise.reject(new Error("Servicio de sincronización no disponible."));}
  // Construir el payload dentro de la cola evita reutilizar revisiones antiguas
  // cuando se producen varios eventos seguidos en el mismo dispositivo.
  syncQueue=syncQueue.catch(()=>{}).then(async()=>{
   const result=await window.TORITO_LIVE_TIMING_API.update(payload(state,closedAt));
   sessionRevision=Number(result?.sessionRevision)||sessionRevision;
   playerRevisions=result?.playerRevisions||playerRevisions;
   persistLocal();
   return result;
  });
  return syncQueue.then(()=>{lastError="";status.dataset.sync="ok";},error=>{
   lastError=error?.message||"Error desconocido";
   status.dataset.sync="error";
   status.textContent="No se pudo sincronizar: "+lastError;
   window.mostrarToastTiempos?.("No se pudo sincronizar la sesión en la nube: "+lastError,true);
   throw error;
  });
 }
 function cardMarkup(s){
  const done=seriesDone(s),current=s.series[s.currentSeries-1],name=esc(s.name);
  let label="",clock="",action="",disabled="";
  if(s.state==="running"&&current){
   label="Serie "+s.currentSeries+"/"+count+" · En curso";
   clock=fmt(elapsedFor(current));
   action='<button type="button" class="btn btn-primary btn-small" data-action="finish" data-player="'+esc(s.id)+'">Pausa (llegada)</button>';
  }else if(s.state==="rest"){
   const left=remainingFor(s);
   label="Descanso · Serie "+s.currentSeries+"/"+count;
   clock=fmtRemaining(left);
   action='<button type="button" class="btn btn-secondary btn-small" disabled>Descansando</button>';
  }else if(s.state==="ready"&&s.currentSeries>0){
   label="Descanso finalizado · Preparada para serie "+(s.currentSeries+1);
   clock="00:00.000";
   action='<button type="button" class="btn btn-primary btn-small" data-action="next" data-player="'+esc(s.id)+'">Iniciar serie '+(s.currentSeries+1)+'</button>';
  }else if(s.state==="finished"){
   label="Finalizado · "+done+"/"+count+" series";
   clock="✓";
   action='<span class="badge badge-verde">Finalizado</span>';
  }else{
   label="Esperando inicio de la pasada";
   clock="—";
   action='<button type="button" class="btn btn-secondary btn-small" disabled>Esperando</button>';
  }
  const summary=s.series.filter(x=>Number.isFinite(x.timeSeconds)).map(x=>'<span class="campo-privacidad">S'+x.number+': <b>'+fmt(x.timeSeconds*1000)+'</b></span>').join("");
  return '<article class="campo-jugadora-card" data-player-card="'+esc(s.id)+'"><div class="campo-jugadora-card-info"><strong>'+name+'</strong><small>'+label+'</small><b class="campo-jugadora-tiempo">'+clock+'</b><div class="campo-jugadora-series">'+summary+'</div></div><div class="campo-jugadora-acciones">'+action+'</div></article>';
 }
 function render(){
  if(!cards)return;
  cards.innerHTML=states.map(cardMarkup).join("");
  const done=states.filter(s=>s.state==="finished").length;
  const completed=states.reduce((n,s)=>n+seriesDone(s),0);
  progress.textContent=done+"/"+states.length+" jugadoras finalizaron · "+completed+"/"+(states.length*count)+" pasadas registradas.";
  if(created&&!ended){
   const anyRunning=states.some(s=>s.state==="running");
   const allFinished=states.length>0&&states.every(s=>s.state==="finished");
   start.disabled=firstPassStarted||anyRunning||allFinished;
   end.disabled=false;
  }
 }
 function updateClocks(){
  if(!cards)return;
  const nodes=Array.from(cards.querySelectorAll("[data-player-card]"));
  states.forEach(s=>{
   const card=nodes.find(node=>node.dataset.playerCard===String(s.id));
   const clock=card?.querySelector(".campo-jugadora-tiempo");
   if(!clock)return;
   const current=s.series[s.currentSeries-1];
   clock.textContent=s.state==="running"&&current?fmt(elapsedFor(current)):s.state==="rest"?fmtRemaining(remainingFor(s)):s.state==="finished"?"✓":s.state==="ready"?"00:00.000":"—";
  });
 }
 async function tick(){
  let changed=false;
  states.forEach(s=>{
   if(s.state==="rest"&&remainingFor(s)<=0){s.state="ready";s.restUntil=null;changed=true;}
  });
  if(changed){render();if(created&&!ended){try{await sync("running");}catch(_){}}}
  else updateClocks();
 }
 function addFirstPass(){
  if(!created||firstPassStarted||ended)return;
  const started=iso(dateNow());
  states.forEach(s=>{
   s.currentSeries=1;s.state="running";s.restUntil=null;
   s.series=[{number:1,startedAt:started,finishedAt:null,timeSeconds:null}];
  });
  firstPassStarted=true;start.disabled=true;
  sync("running").catch(()=>{});
  status.textContent="Primera pasada iniciada simultáneamente para todas.";
  render();
 }
 function registerFinish(id){
  const s=states.find(x=>x.id===id);if(!s||s.state!=="running")return;
  const current=s.series[s.currentSeries-1];if(!current?.startedAt)return;
  const finishedAt=dateNow(),ms=Math.max(0,finishedAt-Date.parse(current.startedAt));
  current.finishedAt=iso(finishedAt);current.timeSeconds=ms/1000;
  if(s.currentSeries>=count){s.state="finished";s.restUntil=null;s.finishedAt=iso(finishedAt);}
  else if(rest>0){s.state="rest";s.restUntil=iso(finishedAt+rest*1000);}
  else{s.state="ready";s.restUntil=null;}
  render();
  sync("running").catch(()=>{});
  if(states.every(x=>x.state==="finished"))finalize(false);
 }
 function startNext(id){
  const s=states.find(x=>x.id===id);if(!s||s.state!=="ready"||s.currentSeries>=count)return;
  if(remainingFor(s)>0)return;
  const now=iso(dateNow());s.currentSeries+=1;s.state="running";s.restUntil=null;
  s.series.push({number:s.currentSeries,startedAt:now,finishedAt:null,timeSeconds:null});
  render();sync("running").catch(()=>{});
 }
 async function createSession(){
  try{
   auth();
   if(created&&!ended)throw new Error("Ya hay una sesión grupal abierta. Finalizala antes de crear otra.");
   const ids=Array.from($("campoJugadorasGrupal").selectedOptions).map(o=>o.value);
   players=ids.map(id=>ps().find(p=>p.id===id)).filter(Boolean);
   if(!players.length)throw new Error("Seleccioná al menos una jugadora.");
   sessionCategory=cat();count=num("campoBloquesGrupal",1,30,1);rest=num("campoDescansoGrupal",0,1800,60);
   dist=num("campoDistanciaGrupal",1,10000,500);areaName=area?.value||"VELOCIDAD";
   if(planReference?.categoria&&planReference.categoria!==String(cat()).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,""))planReference=null;
   wall=dateNow();sessionId=sessionCode();ended=false;created=false;firstPassStarted=false;
   states=players.map(p=>({id:p.id,name:p.name,position:(window.TORITO_TIEMPOS_REPORT_API?.getPlayerMeta?.(p.id,p.name)||{}).posicion||"",state:"waiting",currentSeries:0,series:[],restUntil:null,finishedAt:null}));
   const started=await startLive({sessionId,mode:"grupal",categoria:cat(),totalBlocks:count,distance:dist,rest,areaFuncional:areaName,startedAt:iso(wall),initialState:"ready",planificacion:planReference,players:playerPayload(players)});sessionRevision=Number(started?.sessionRevision)||1;playerRevisions=started?.playerRevisions||Object.fromEntries(players.map(p=>[String(p.id),1]));
   created=true;window.__campoSession=sessionId;persistLocal();showCode();
   start.disabled=false;end.disabled=false;create.disabled=true;
   status.textContent="Nueva sesión creada · "+players.length+" jugadoras · "+count+" pasadas · "+dist+" m · "+areaName+".";
   render();
   if(tickTimer)clearInterval(tickTimer);tickTimer=setInterval(()=>{tick().catch(()=>{});},200);
  }catch(e){status.textContent=e.message;window.mostrarToastTiempos?.(e.message,true);}
 }
 async function finalize(ask=true){
  if(!created||ended)return;
  if(ask&&!confirm("¿Finalizar la sesión y guardar los tiempos registrados hasta ahora?"))return;
  ended=true;if(tickTimer){clearInterval(tickTimer);tickTimer=null;}
  start.disabled=true;end.disabled=true;create.disabled=false;
  try{
   const blocks=legacyBlocks();
   const saved=await save("grupal",players,blocks,dist,rest,wall,dateNow(),[],areaName,sessionCategory,planReference);
   await sync("closed",iso(dateNow()));
   const missing=states.filter(s=>!s.series.some(x=>Number.isFinite(x.timeSeconds))).length;
   const incomplete=states.filter(s=>seriesDone(s)<count).length;
   const errors=saved.errors||[];
   status.textContent="Sesión grupal finalizada · "+saved.length+"/"+players.length+" registros guardados · "+missing+" sin tiempos · "+incomplete+" con series incompletas · "+errors.length+" error(es) de sincronización.";
   if(out)out.innerHTML='<div class="campo-resultado"><span>Registros guardados</span><strong>'+saved.length+'/'+players.length+'</strong></div><div class="campo-resultado"><span>Jugadoras sin tiempos</span><strong>'+missing+'</strong></div><div class="campo-resultado"><span>Jugadoras con series incompletas</span><strong>'+incomplete+'</strong></div><div class="campo-resultado"><span>Errores de sincronización</span><strong>'+errors.length+'</strong></div>'+(errors.length?'<p class="aviso-formulario">'+errors.map(e=>esc(e.jugadora)+': '+esc(e.message)).join('<br>')+'</p>':'');
   window.mostrarToastTiempos?.("Se guardaron "+saved.length+" registros individuales.");
   try{localStorage.removeItem(storageKey);}catch(_){}
   states.forEach(s=>{if(s.state!=="finished")s.state="finished";});
   render();created=false;
  }catch(e){
   ended=false;end.disabled=false;create.disabled=true;
   status.textContent="No se pudo finalizar/guardar: "+e.message;if(out)out.textContent="No se pudo cerrar la sesión en la nube. Error: "+e.message;
   window.mostrarToastTiempos?.("No se pudo finalizar la sesión: "+e.message,true);
  }
 }
 cards?.addEventListener("click",event=>{
  const button=event.target.closest("button[data-action]");if(!button||button.disabled)return;
  const id=button.dataset.player;
  if(button.dataset.action==="finish")registerFinish(id);
  if(button.dataset.action==="next")startNext(id);
 });
 create?.addEventListener("click",createSession);
 start?.addEventListener("click",addFirstPass);
 end?.addEventListener("click",()=>finalize(true));
 plan?.addEventListener("click",async()=>{
  if(typeof window.TORITO_LIVE_TIMING_API?.loadActivePlan!=="function"){planStatus.textContent="La carga automática del plan todavía no está disponible.";return;}
  plan.disabled=true;planStatus.textContent="Buscando la sesión activa de hoy…";
  try{
   const p=await window.TORITO_LIVE_TIMING_API.loadActivePlan(cat());
   if(!p){planStatus.textContent="No hay una sesión activa publicada para hoy en esta categoría. Podés configurar los valores manualmente.";return;}
   if(p.area&&area)area.value=p.area;
   if(Number(p.distance)>0)$("campoDistanciaGrupal").value=p.distance;
   if(Number(p.series)>0)$("campoBloquesGrupal").value=p.series;
   if(Number.isFinite(Number(p.rest))) $("campoDescansoGrupal").value=p.rest;
   planReference=p.planificacion||{fecha:p.sessionDate||"",categoria:cat(),area:p.area||"",distancia:Number(p.distance)||0,series:Number(p.series)||null,descanso:Number(p.rest)||0};
   planStatus.textContent="Se cargó la sesión planificada de hoy. El vínculo quedará asociado a los registros cuando finalices la toma. Revisá los valores antes de crear la sesión.";
  }catch(e){planStatus.textContent="No se pudo cargar el plan: "+e.message;}
  finally{plan.disabled=false;}
 });
 async function restore(){
  try{
   const saved=JSON.parse(localStorage.getItem(storageKey)||"null")||{};
   const targetCategory=saved.category||cat();
   if(!targetCategory)return;
   const allowed=window.TORITO_PERMISOS?.rol==="admin"||(window.TORITO_PERMISOS?.categorias||[]).includes(targetCategory);
   if(!allowed)return;
   if(cat()!==targetCategory){
    const selector=$("selectorCategoriaGlobal");
    if(selector&&Array.from(selector.options).some(o=>o.value===targetCategory)){
     selector.value=targetCategory;selector.dispatchEvent(new Event("change",{bubbles:true}));
    }
   }
   if(cat()!==targetCategory)return;
   if(!window.TORITO_LIVE_TIMING_API?.loadSession)return;
   let targetSession=saved.sessionId||"";
   if(!targetSession&&window.TORITO_LIVE_TIMING_API.listActiveSessions){
    const active=await window.TORITO_LIVE_TIMING_API.listActiveSessions(targetCategory);
    targetSession=active[0]?.sessionId||"";
   }
   if(!targetSession)return;
   const data=await window.TORITO_LIVE_TIMING_API.loadSession(targetSession,Array.isArray(saved.playerIds)?saved.playerIds:null);
   if(!data?.parent||data.parent.estado==="closed")return;
   const parent=data.parent;
   sessionId=targetSession;sessionCategory=parent.categoria||targetCategory;planReference=parent.planificacion||saved.planificacion||null;
   sessionRevision=Number(parent._syncRevision)||0;
   playerRevisions=Object.fromEntries(data.players.map(x=>[String(x.jugadoraId),Number(x._syncRevision)||0]));
   window.__campoSession=sessionId;wall=Date.parse(parent.inicioSesion)||dateNow();
   count=Number(parent.seriesTotal||parent.totalBloques)||1;rest=Number(parent.descansoSegundos)||0;
   dist=Number(parent.metrosPorPasada||parent.distanciaMetros)||0;areaName=parent.areaFuncional||"VELOCIDAD";
   if(area)area.value=areaName;
   $("campoBloquesGrupal").value=count;$("campoDescansoGrupal").value=rest;$("campoDistanciaGrupal").value=dist;
   players=data.players.map(x=>({id:x.jugadoraId,name:x.nombre,position:x.posicion||""}));
   states=data.players.map(x=>({id:x.jugadoraId,name:x.nombre,position:x.posicion||"",state:x.estadoIndividual||"waiting",currentSeries:Number(x.serieActual)||0,series:Array.isArray(x.series)?x.series:[],restUntil:x.restUntil||null,finishedAt:x.finishedAt||null}));
   created=true;ended=false;firstPassStarted=states.some(x=>x.currentSeries>0);
   create.disabled=true;start.disabled=firstPassStarted;end.disabled=false;showCode();render();persistLocal();
   status.textContent="Sesión grupal recuperada desde Firestore · "+players.length+" jugadoras · sincronización protegida por revisiones.";
   if(tickTimer)clearInterval(tickTimer);tickTimer=setInterval(()=>{tick().catch(()=>{});},200);
  }catch(e){status.textContent="No se pudo recuperar la sesión anterior: "+e.message;}
 }
 restore();
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)tick().catch(()=>{});});
 window.addEventListener("online",()=>{if(created&&!ended)sync("running").catch(()=>{});});
}

function gpsStats(track){
 const R=6371000,rad=x=>x*Math.PI/180,segments=[];let distance=0,elapsed=0;
 for(let i=1;i<track.length;i++){const a=track[i-1],b=track[i],dt=(b.t-a.t)/1000;if(dt<=0||dt>60)continue;const dlat=rad(b.lat-a.lat),dlon=rad(b.lon-a.lon),q=Math.sin(dlat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dlon/2)**2,d=2*R*Math.atan2(Math.sqrt(q),Math.sqrt(1-q));if(!Number.isFinite(d)||d>120)continue;const v=d/dt;if(v>12)continue;distance+=d;elapsed+=dt;segments.push(v);}
 const sorted=segments.slice().sort((a,b)=>a-b),avg=elapsed?distance/elapsed:0;
 return {distance:Math.round(distance),avg,max:sorted.length?sorted[sorted.length-1]:0,min:sorted.length?sorted[0]:0,pace:avg?1000/avg/60:0,accuracy:track.reduce((s,p)=>s+(Number(p.accuracy)||0),0)/Math.max(track.length,1)};
}
let leafletPromise=null;
function loadLeaflet(){
 if(window.L)return Promise.resolve();
 if(leafletPromise)return leafletPromise;
 leafletPromise=new Promise((resolve,reject)=>{
  if(!document.querySelector('link[data-torito-leaflet]')){const css=document.createElement("link");css.rel="stylesheet";css.href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";css.dataset.toritoLeaflet="1";document.head.appendChild(css);}
  const script=document.createElement("script");script.src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";script.onload=resolve;script.onerror=()=>reject(new Error("No se pudo cargar el mapa."));document.head.appendChild(script);
 });
 return leafletPromise;
}
async function renderGpsDetail(record){
 const body=$("modalBody"),track=record?.gpsTrack||[];if(!body||track.length<2)return;
 const stats=gpsStats(track),section=document.createElement("section");section.className="campo-gps-detalle";
 section.innerHTML='<h4>Recorrido GPS · '+esc(record.jugadora)+'</h4><div class="campo-gps-metricas"><span><b>'+stats.distance+' m</b>Distancia estimada</span><span><b>'+(stats.max*3.6).toFixed(1)+' km/h</b>Velocidad máxima</span><span><b>'+(stats.avg*3.6).toFixed(1)+' km/h</b>Velocidad promedio</span><span><b>'+(stats.min*3.6).toFixed(1)+' km/h</b>Velocidad mínima</span><span><b>'+(stats.pace?stats.pace.toFixed(2):"—")+'</b>Ritmo min/km</span><span><b>±'+Math.round(stats.accuracy)+' m</b>Precisión media informada</span></div><div id="campoMapaGPS" class="campo-mapa-gps" role="img" aria-label="Mapa del recorrido GPS de '+esc(record.jugadora)+'"></div><p class="ayuda-campo">Recorrido estimado a partir de los puntos que entregó el dispositivo. La precisión y la distancia pueden variar según el teléfono, la señal y las condiciones del lugar.</p>';
 body.appendChild(section);
 try{await loadLeaflet();const mapEl=$("campoMapaGPS");if(!mapEl||!window.L)return;const map=L.map(mapEl,{scrollWheelZoom:false});L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(map);const latlngs=track.map(p=>[p.lat,p.lon]);L.polyline(latlngs,{color:"#f47721",weight:5,opacity:.85}).addTo(map);L.marker(latlngs[0]).addTo(map).bindPopup("Inicio");L.marker(latlngs[latlngs.length-1]).addTo(map).bindPopup("Fin");map.fitBounds(latlngs,{padding:[20,20]});setTimeout(()=>map.invalidateSize(),120);}catch(e){const el=$("campoMapaGPS");if(el)el.textContent="El mapa no pudo cargarse. Los datos GPS siguen guardados.";}
}
function integrarDetalleGPS(){
 if(typeof window.mostrarDetalle!=="function"||window.__campoDetalleGPS)return;
 const original=window.mostrarDetalle;
 window.mostrarDetalle=function(id){original(id);const r=(window.obtenerRegistrosTiemposLocales?.()||[]).find(x=>String(x.id)===String(id));if(r?.gpsTrack?.length)setTimeout(()=>renderGpsDetail(r),80);};
 window.__campoDetalleGPS=true;
}

async function init(){for(let i=0;i<100&&(!window.TORITO_PERMISOS||!$("addJugadora"));i++)await wait(150);tabs();if(window.TORITO_PERMISOS?.rol==="jugadora")return;fill();new MutationObserver(fill).observe($("addJugadora"),{childList:true,subtree:true});$("selectorCategoriaGlobal")?.addEventListener("change",fill);window.addEventListener("torito-permisos-listos",fill);$("campoGrupoBuscar")?.addEventListener("input",()=>renderGroupSelector());$("campoGrupoTodas")?.addEventListener("click",()=>{Array.from($("campoJugadorasGrupal").options).forEach(o=>o.selected=true);renderGroupSelector();});$("campoGrupoNinguna")?.addEventListener("click",()=>{Array.from($("campoJugadorasGrupal").options).forEach(o=>o.selected=false);renderGroupSelector();});individual();group();integrarDetalleGPS();console.info("TORITO: captura individual, grupal y En vivo lista.");}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();