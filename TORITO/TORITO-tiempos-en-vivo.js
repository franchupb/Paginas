"use strict";
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, doc, getDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $=id=>document.getElementById(id);
const config={
 apiKey:"AIzaSyCsOaJVo8P5reZvfp7vjBkhkP79C_mEO94",
 authDomain:"torito-56078.firebaseapp.com",
 projectId:"torito-56078",
 storageBucket:"torito-56078.firebasestorage.app",
 messagingSenderId:"497702302753",
 appId:"1:497702302753:web:04d419e13ded4b59371f60",
 measurementId:"G-32VFQHWP5Y"
};
const app=getApps().find(x=>x.name==="torito-auth")||initializeApp(config,"torito-auth");
const db=getFirestore(app);
const fmt=ms=>{ms=Math.max(0,Number(ms)||0);return String(Math.floor(ms/60000)).padStart(2,"0")+":"+String(Math.floor(ms/1000)%60).padStart(2,"0")+"."+String(Math.floor(ms%1000)).padStart(3,"0");};
const sec=v=>Number.isFinite(Number(v))&&Number(v)>=0?fmt(Number(v)*1000):"—";
const dateText=v=>{if(!v)return"—";const d=new Date(v);return Number.isNaN(d.getTime())?"—":d.toLocaleTimeString("es-AR",{hour:"2-digit",minute:"2-digit",second:"2-digit"});};
const cleanCode=v=>String(v||"").trim().replace(/[^a-zA-Z0-9_-]/g,"").slice(0,80);
let profile=null,parent=null,own=null,unsubscribeParent=null,unsubscribeOwn=null,frame=0,sessionId="",clockBase=0,clockStartedAt=0;
function message(text,error=false){$("accessMessage").textContent=text;$("accessMessage").style.color=error?"#b42318":"#5d6672";}
function connection(text,online){$("connectionText").textContent=text;$("connectionDot").classList.toggle("off",!online);}
function renderBlocks(target,blocks){
 target.replaceChildren();
 (Array.isArray(blocks)?blocks:[]).forEach((b,i)=>{
  const row=document.createElement("div");row.className="block";
  const label=document.createElement("span");label.textContent="Bloque "+String(b.numero||i+1);
  const value=document.createElement("b");value.textContent=sec(b.tiempoSegundos??b.tiempo);
  row.append(label,value);target.appendChild(row);
 });
}
function renderEvolution(blocks){
 const host=$("playerEvolution");host.replaceChildren();
 const values=(Array.isArray(blocks)?blocks:[]).map((b,i)=>({block:Number(b.numero)||i+1,time:Number(b.tiempoSegundos??b.tiempo)})).filter(x=>Number.isFinite(x.time)&&x.time>=0);
 if(!values.length){host.textContent="Todavía no hay bloques finalizados.";return;}
 const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 320 130");svg.setAttribute("role","img");svg.setAttribute("aria-label","Evolución de tus propios tiempos por bloque");
 const min=Math.min(...values.map(x=>x.time)),max=Math.max(...values.map(x=>x.time)),range=max-min||1;
 const pts=values.map((x,i)=>({x:values.length===1?160:25+i*270/(values.length-1),y:95-(x.time-min)/range*65,label:"B"+x.block,value:x.time}));
 const line=document.createElementNS("http://www.w3.org/2000/svg","polyline");line.setAttribute("points",pts.map(p=>p.x+","+p.y).join(" "));line.setAttribute("fill","none");line.setAttribute("stroke","#f47721");line.setAttribute("stroke-width","4");line.setAttribute("stroke-linecap","round");line.setAttribute("stroke-linejoin","round");svg.appendChild(line);
 pts.forEach(p=>{const dot=document.createElementNS("http://www.w3.org/2000/svg","circle");dot.setAttribute("cx",p.x);dot.setAttribute("cy",p.y);dot.setAttribute("r","5");dot.setAttribute("fill","#f47721");svg.appendChild(dot);const label=document.createElementNS("http://www.w3.org/2000/svg","text");label.setAttribute("x",p.x);label.setAttribute("y","119");label.setAttribute("text-anchor","middle");label.setAttribute("font-size","10");label.setAttribute("fill","#5d6672");label.textContent=p.label;svg.appendChild(label);});
 host.appendChild(svg);
}
function renderRoute(points){
 const host=$("liveNotice");host.querySelector(".relative-route")?.remove();
 if(!Array.isArray(points)||points.length<2)return;
 const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
 svg.setAttribute("viewBox","0 0 320 130");svg.setAttribute("role","img");svg.setAttribute("aria-label","Esquema GPS relativo de tu recorrido");svg.setAttribute("class","relative-route");
 const poly=document.createElementNS("http://www.w3.org/2000/svg","polyline");
 poly.setAttribute("points",points.map(p=>((20+Math.max(0,Math.min(1,Number(p.x)||0))*280)+","+(110-Math.max(0,Math.min(1,Number(p.y)||0))*90))).join(" "));
 poly.setAttribute("fill","none");poly.setAttribute("stroke","#f47721");poly.setAttribute("stroke-width","4");poly.setAttribute("stroke-linecap","round");poly.setAttribute("stroke-linejoin","round");
 svg.appendChild(poly);host.appendChild(svg);
}
function currentElapsed(){
 if(!own)return 0;
 const state=String(own.estadoIndividual||own.estado||parent?.estado||"waiting");
 if(state==="rest"&&own.restUntil){const until=Date.parse(own.restUntil);return Number.isFinite(until)?Math.max(0,until-Date.now()):0;}
 const startedAt=own.startedAt||own.blockStartedAt;
 if(state==="running"&&!own.bloqueFinalizado&&startedAt){const started=Date.parse(startedAt);return Number.isFinite(started)?Math.max(0,Date.now()-started):Math.max(0,Number(own.elapsedMs)||0);}
 return Math.max(0,Number(own.elapsedMs)||0);
}
function paintClock(){
 if(!parent||!own)return;
 $("liveClock").textContent=fmt(currentElapsed());
 frame=requestAnimationFrame(paintClock);
}
function render(){
 if(!parent||!own)return;
 $("liveCard").classList.remove("hidden");
 $("playerName").textContent=String(own.nombre||profile?.nombre||"Tu seguimiento");
 $("playerPosition").textContent=String(own.posicion||"Seguimiento individual");
 const blocks=Array.isArray(own.bloques)?own.bloques:[];
 const done=blocks.filter(b=>Number.isFinite(Number(b.tiempoSegundos??b.tiempo))).length;
 $("currentBlock").textContent=(parent.bloqueActual||own.bloqueActual||"—")+(parent.totalBloques?"/"+parent.totalBloques:"");
 $("completedCount").textContent=done;
 $("liveStart").textContent=dateText(own.inicioSesion||parent.inicioSesion);
 $("liveRest").textContent=(Number(parent.descansoSegundos)||0)+" s";
 renderBlocks($("blockList"),blocks);
 renderEvolution(blocks);
 const state=String(own.estadoIndividual||own.estado||parent.estado||"waiting");
 const phase={
  running:"Serie "+(own.serieActual||own.bloqueActual||parent.bloqueActual||1)+" en curso",
  paused:"Cronómetro pausado",
  rest:"Descanso individual · "+Math.ceil(currentElapsed()/1000)+" s restantes",
  ready:"Descanso finalizado · esperando la próxima serie",
  finished:"Sesión completada",
  waiting:"Esperando el inicio del preparador físico",
  closed:"Sesión finalizada"
 }[state]||"Esperando al preparador físico";
 $("livePhase").textContent=phase;
 $("liveNotice").textContent=state==="closed"||state==="finished"?"La sesión terminó. Tu resumen individual está listo.":state==="running"?"El cronómetro se calcula con la hora de inicio guardada y se actualiza automáticamente.":state==="paused"?"El cronómetro está pausado; tu tiempo permanece detenido.":state==="rest"?"Tu descanso se calcula con la hora de finalización de la pasada.":"Sin actividad de cronómetro.";
 renderRoute(own.gpsRelativo);
 if(state==="closed"||state==="finished")showSummary(blocks);
 else $("summaryCard").classList.add("hidden");
 if((state==="running"||state==="rest")&&!own.bloqueFinalizado){if(!frame)paintClock();}
 else{cancelAnimationFrame(frame);frame=0;$("liveClock").textContent=fmt(currentElapsed());}
}
function showSummary(blocks){
 cancelAnimationFrame(frame);frame=0;
 $("summaryCard").classList.remove("hidden");
 $("summaryIntro").textContent="Resumen de "+String(own.nombre||profile?.nombre||"tu sesión")+".";
 renderBlocks($("summaryBlocks"),blocks);
 const times=blocks.map(b=>Number(b.tiempoSegundos??b.tiempo)).filter(v=>Number.isFinite(v)&&v>=0);
 $("summaryCompleted").textContent=String(times.length);
 $("summaryBest").textContent=times.length?sec(Math.min(...times)):"—";
 $("summaryEnd").textContent=dateText(own.finSesion||parent.finSesion);
}
function disconnect(){unsubscribeParent?.();unsubscribeOwn?.();unsubscribeParent=unsubscribeOwn=null;cancelAnimationFrame(frame);frame=0;}
async function connect(code){
 disconnect();sessionId=cleanCode(code);
 if(!/^(?=(?:.*[A-Z]){3})(?=(?:.*[0-9]){3})[A-Z0-9]{6}$/.test(sessionId)){message("El código debe contener 3 números y 3 letras.",true);return;}
 if(!profile||profile.rol!=="jugadora"){message("Esta vista es exclusiva para cuentas de jugadora.",true);return;}
 const playerId=cleanCode(profile.jugadoraId);
 if(!playerId){message("Tu cuenta todavía no está vinculada al ID de jugadora. Pedile al administrador que complete jugadoraId en tu perfil de TORITO.",true);return;}
 $("connectBtn").disabled=true;message("Verificando sesión…");
 const parentRef=doc(db,"torito_tiempos_live",sessionId);
 try{
  const first=await getDoc(parentRef);
  if(!first.exists())throw new Error("No encontramos esa sesión. Revisá el código que te compartió el PF.");
  const parentData=first.data()||{};
  const allowed=(profile.categorias||[]).some(c=>String(c).toLowerCase().replace(/\s/g,"")===String(parentData.categoria||"").toLowerCase().replace(/\s/g,""));
  if(!allowed)throw new Error("La sesión no pertenece a una categoría habilitada para tu cuenta.");
  const ownRef=doc(db,"torito_tiempos_live",sessionId,"jugadoras",playerId);
  const ownFirst=await getDoc(ownRef);
  if(!ownFirst.exists())throw new Error("El PF todavía no habilitó tu documento individual para esta sesión.");
  parent=parentData;own=ownFirst.data()||{};
  $("accessCard").classList.add("hidden");$("liveCard").classList.remove("hidden");
  unsubscribeParent=onSnapshot(parentRef,snap=>{
   if(!snap.exists()){connection("Sesión no disponible",false);return;}
   parent=snap.data()||{};
   connection(snap.metadata.fromCache?"Sin conexión · mostrando último estado recibido":"En vivo · sincronización activa",!snap.metadata.fromCache);
   render();
  },error=>{connection("Reconectando…",false);$("liveNotice").textContent=error.code==="permission-denied"?"No tenés permiso para esta sesión.":"Se perdió la conexión. TORITO intentará reconectar automáticamente.";});
  unsubscribeOwn=onSnapshot(ownRef,snap=>{
   if(!snap.exists()){connection("Esperando datos individuales…",false);return;}
   own=snap.data()||{};
   if(snap.metadata.fromCache)connection("Sin conexión · mostrando tus últimos datos",false);
   render();
  },error=>{connection("No se pudo sincronizar tu documento",false);$("liveNotice").textContent=error.code==="permission-denied"?"Acceso individual denegado. Verificá la vinculación de tu ID.":"Se perdió la conexión. Intentando reconectar…";});
 }catch(error){message(error.message||"No se pudo abrir la sesión.",true);}
 finally{$("connectBtn").disabled=false;}
}
async function init(){
 profile=window.TORITO_PERMISOS||await window.TORITO_PERMISOS_READY;
 if(!profile){message("No se pudo validar tu sesión de TORITO.",true);$("connectBtn").disabled=true;return;}
 if(profile.rol!=="jugadora"){
  $("accessCard").classList.add("hidden");
  $("liveCard").classList.add("hidden");
  $("summaryCard").classList.add("hidden");
  const ayuda=$("campoEnVivoAyuda");
  if(ayuda)ayuda.textContent="La vista personal es exclusiva de cada jugadora. Para iniciar una medición y compartir su acceso, utilizá los modos Individual o Grupal.";
  return;
 }
 $("sessionCode").value=(new URLSearchParams(location.search).get("sesion")||"").toUpperCase();
 $("connectBtn").addEventListener("click",()=>connect($("sessionCode").value));
 $("sessionCode").addEventListener("keydown",e=>{if(e.key==="Enter")connect($("sessionCode").value);});
 if($("sessionCode").value)connect($("sessionCode").value);
 window.addEventListener("online",()=>connection("Conexión recuperada · sincronizando",true));
 window.addEventListener("offline",()=>connection("Sin conexión · esperando reconexión",false));
}
init().catch(e=>message(e.message||"Error al iniciar la vista.",true));
