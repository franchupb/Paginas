/* Helpers compartidos de TIEMPOS: captura, historial, comparación y grupos. */
(function(){
"use strict";
const normalizarCategoria=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
function puedeGestionar(perfil,categoria){
 if(!perfil||String(perfil.rol||"").toLowerCase()==="jugadora")return false;
 const rol=String(perfil.rol||"").toLowerCase(),cat=normalizarCategoria(categoria);
 if(rol==="admin")return true;
 if(!cat)return false;
 if(rol==="coordinadora"&&cat!=="primera")return false;
 const categorias=(perfil.categorias||[]).map(normalizarCategoria);
 return ["coordinadora","cuerpo_tecnico"].includes(rol)&&categorias.includes(cat) ||
  perfil.puedeEditar===true&&categorias.includes(cat);
}
function pasadas(registro){
 const fuente=Array.isArray(registro?.bloques)&&registro.bloques.length
  ?registro.bloques.map(b=>b?.tiempoSegundos??b?.tiempo):registro?.pasadas||[];
 return fuente.map(Number).filter(v=>Number.isFinite(v)&&v>0);
}
function crearPasada(numero,tiempo,inicio=null,fin=null){
 const valor=Number.isFinite(Number(tiempo))&&Number(tiempo)>0?Number(tiempo):null;return {numero:Number(numero)||1,tiempo:valor,tiempoSegundos:valor,inicio:inicio||null,fin:fin||null};
}
function crearEvaluacion(data){
 const tiempos=Array.isArray(data.pasadas)?data.pasadas.map(Number).filter(v=>Number.isFinite(v)&&v>0):[];
 const bloques=Array.isArray(data.bloques)?data.bloques.map((b,i)=>crearPasada(b.numero||i+1,b.tiempoSegundos??b.tiempo,b.inicio,b.fin)):[];
 return {
  ...data,
  id:String(data.id||crypto.randomUUID?.()||("tiempo-"+Date.now())),
  jugadoraId:String(data.jugadoraId||""),jugadora:String(data.jugadora||""),
  categoria:String(data.categoria||data.division||""),division:String(data.division||data.categoria||""),
  fecha:String(data.fecha||""),areaFuncional:String(data.areaFuncional||"VELOCIDAD"),
  exigenciaMetros:Number(data.exigenciaMetros)||0,pasadas:tiempos.length?tiempos:bloques.map(b=>b.tiempoSegundos).filter(Number.isFinite),
  fc10Pasadas:Array.isArray(data.fc10Pasadas)?data.fc10Pasadas:[],
  observaciones:String(data.observaciones||""),creadoEn:data.creadoEn||new Date().toISOString(),
  actualizadoEn:data.actualizadoEn||new Date().toISOString(),updatedAt:data.updatedAt||new Date().toISOString(),
  _syncRevision:Number.isInteger(data._syncRevision)?data._syncRevision:0,
  modoCaptura:String(data.modoCaptura||"campo_individual"),sesionId:String(data.sesionId||""),
  distanciaMetros:Number(data.distanciaMetros??data.exigenciaMetros)||0,
  descansoSegundos:Number(data.descansoSegundos)||0,inicioSesion:data.inicioSesion||null,
  finSesion:data.finSesion||null,bloques
 };
}
function agruparPorSesion(registros){
 const grupos=new Map();
 (Array.isArray(registros)?registros:[]).forEach(r=>{
  const key=String(r.sesionId||("legacy-"+r.id));
  if(!grupos.has(key))grupos.set(key,[]);
  grupos.get(key).push(r);
 });
 return [...grupos.entries()].map(([key,rows])=>({
  key,rows:rows.slice().sort((a,b)=>String(a.jugadora||"").localeCompare(String(b.jugadora||""),"es")),
  date:rows[0]?.creadoEn||rows[0]?.fecha||"",category:rows[0]?.categoria||rows[0]?.division||"",
  mode:rows[0]?.modoCaptura,dist:Number(rows[0]?.distanciaMetros||rows[0]?.exigenciaMetros)||0
 })).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
}
function comparar(registros,metric){
 const valid=(Array.isArray(registros)?registros:[]).map(r=>{const raw=metric(r);return{registro:r,valor:raw===null||raw===undefined||raw===""?NaN:Number(raw)};}).filter(x=>Number.isFinite(x.valor));
 if(!valid.length)return {cantidad:0,promedio:null,menor:null,mayor:null,mediana:null};
 const valores=valid.map(x=>x.valor).sort((a,b)=>a-b),n=valores.length;
 return {cantidad:n,promedio:valores.reduce((s,x)=>s+x,0)/n,menor:valid.reduce((a,b)=>a.valor<=b.valor?a:b),mayor:valid.reduce((a,b)=>a.valor>=b.valor?a:b),mediana:n%2?valores[(n-1)/2]:(valores[n/2-1]+valores[n/2])/2};
}
function historial(registros,jugadoraId){
 return (Array.isArray(registros)?registros:[]).filter(r=>String(r.jugadoraId)===String(jugadoraId))
  .sort((a,b)=>String(b.fecha||b.creadoEn||"").localeCompare(String(a.fecha||a.creadoEn||"")));
}
window.TORITO_TIEMPOS_SHARED=Object.freeze({normalizarCategoria,puedeGestionar,pasadas,crearPasada,crearEvaluacion,agruparPorSesion,comparar,historial});
})();