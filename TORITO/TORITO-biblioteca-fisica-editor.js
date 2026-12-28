(() => {
"use strict";
const $p = id => document.getElementById(id);
const cv = $p("board-fisica");
if (!cv || !$p("physEditor")) return;
const W = 900, H = 520;
let active = "select", dragState = null, clipboard = [], zoom = 1, guides = [];
let lastSavedFingerprint = "";
const selected = () => selectedObjects.fisica;
const snapOn = () => $p("physSnap")?.checked !== false;
const snapPoint = p => {
  if (!snapOn()) return p;
  const gx = W / 100, gy = H / 100;
  return {x:Math.round(p.x/gx)*gx,y:Math.round(p.y/gy)*gy};
};
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const clone = o => JSON.parse(JSON.stringify(o));
const selectedBounds = o => {
  if(Array.isArray(o.points)&&o.points.length>1){const xs=o.points.map(p=>p.x),ys=o.points.map(p=>p.y);return{x:Math.min(...xs),y:Math.min(...ys),w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys)}}
  if (Number.isFinite(o.x2)) return {x:Math.min(o.x,o.x2),y:Math.min(o.y,o.y2),w:Math.abs(o.x2-o.x),h:Math.abs(o.y2-o.y)};
  const w=o.w||o.size||42,h=o.h||o.size||42;
  return {x:o.x-w/2,y:o.y-h/2,w,h};
};
function setSelection(objects) {
  selectedObjects.fisica = objects;
  const count = $p("physSelectionCount");
  if (count) count.textContent = objects.length+" objeto"+(objects.length===1?"":"s");
  const first=objects[0];
  if(first){
    $p("physColor").value=first.color||"#f47721";
    $p("physFill").value=first.fill||"#fff0e6";
    $p("physWidth").value=first.strokeWidth||3;
    $p("physSize").value=Math.round(first.w||first.size||42);
    $p("physRotation").value=first.rotation||0;
  }
}
function drawArrow(ctx,a,b,color,width,ends) {
  const angle=Math.atan2(b.y-a.y,b.x-a.x),len=Math.max(9,width*4);
  ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=width;
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
  const head=(p,ang)=>{ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-len*Math.cos(ang-.48),p.y-len*Math.sin(ang-.48));ctx.lineTo(p.x-len*Math.cos(ang+.48),p.y-len*Math.sin(ang+.48));ctx.closePath();ctx.fill()};
  if(ends==="end"||ends==="both")head(b,angle);
  if(ends==="both")head(a,angle+Math.PI);
}
function drawObject(ctx,o) {
  const x=o.x||0,y=o.y||0,w=o.w||o.size||42,h=o.h||o.size||42;
  const color=o.color||"#f47721",fill=o.fill||color;
  ctx.save();ctx.translate(x,y);ctx.rotate((o.rotation||0)*Math.PI/180);
  ctx.lineWidth=o.strokeWidth||3;ctx.strokeStyle=color;ctx.fillStyle=fill;ctx.lineCap="round";ctx.lineJoin="round";
  ctx.setLineDash(o.stroke==="dashed"?[9,6]:o.stroke==="dotted"?[2,6]:[]);
  const box=(cx,cy,bw,bh)=>{ctx.beginPath();ctx.rect(cx,cy,bw,bh);ctx.fill();ctx.stroke()};
  if(o.type==="arrow"||o.type==="line"||o.type==="doublearrow"||o.type==="zone"||o.type==="freehand"){
    const pts=Array.isArray(o.points)&&o.points.length?o.points:[{x:o.x,y:o.y},{x:o.x2??o.x,y:o.y2??o.y}];
    const a=pts[0],b=pts[pts.length-1];
    if(o.type==="zone"){ctx.globalAlpha=.25;box(Math.min(a.x,b.x)-x,Math.min(a.y,b.y)-y,Math.abs(b.x-a.x),Math.abs(b.y-a.y));ctx.globalAlpha=1;ctx.strokeRect(Math.min(a.x,b.x)-x,Math.min(a.y,b.y)-y,Math.abs(b.x-a.x),Math.abs(b.y-a.y))}
    else if(o.type==="freehand"){ctx.beginPath();ctx.moveTo(a.x-x,a.y-y);pts.slice(1).forEach(p=>ctx.lineTo(p.x-x,p.y-y));ctx.stroke()}
    else drawArrow(ctx,{x:a.x-x,y:a.y-y},{x:b.x-x,y:b.y-y},color,o.strokeWidth||3,o.arrow||((o.type==="arrow"||o.type==="doublearrow")?"end":"none"));
  } else if(o.type==="rect"){box(-w/2,-h/2,w,h)}
  else if(o.type==="ellipse"){ctx.beginPath();ctx.ellipse(0,0,w/2,h/2,0,0,Math.PI*2);ctx.fill();ctx.stroke()}
  else if(o.type==="triangle"||o.type==="diamond"){
    ctx.beginPath();if(o.type==="triangle"){ctx.moveTo(0,-h/2);ctx.lineTo(w/2,h/2);ctx.lineTo(-w/2,h/2)}else{ctx.moveTo(0,-h/2);ctx.lineTo(w/2,0);ctx.lineTo(0,h/2);ctx.lineTo(-w/2,0)}ctx.closePath();ctx.fill();ctx.stroke();
  } else if(o.type==="text"){ctx.setLineDash([]);ctx.font="700 "+Math.max(12,o.size||22)+"px Arial";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle=color;ctx.fillText(o.label||"Texto",0,0)}
  else if(o.type==="cone"){ctx.beginPath();ctx.moveTo(0,-h/2);ctx.lineTo(-w/2,h/2);ctx.lineTo(w/2,h/2);ctx.closePath();ctx.fillStyle=fill==="#fff0e6"?"#ff7a1a":fill;ctx.fill();ctx.stroke();ctx.fillStyle="#ffffffaa";ctx.fillRect(-w*.09,-h*.3,w*.18,h*.52)}
  else if(o.type==="turtle"){ctx.beginPath();ctx.ellipse(0,0,w/2,h*.28,0,0,Math.PI*2);ctx.fillStyle=fill==="#fff0e6"?"#12a889":fill;ctx.fill();ctx.stroke();ctx.beginPath();ctx.ellipse(0,0,w*.28,h*.13,0,0,Math.PI*2);ctx.stroke()}
  else if(o.type==="hurdle"){ctx.lineWidth=Math.max(4,o.strokeWidth||5);ctx.beginPath();ctx.moveTo(-w/2,-h/2);ctx.lineTo(-w/2,h/2);ctx.moveTo(w/2,-h/2);ctx.lineTo(w/2,h/2);ctx.moveTo(-w/2,-h/2);ctx.lineTo(w/2,-h/2);ctx.stroke()}
  else if(o.type==="boxjump"){box(-w/2,-h/2,w,h);ctx.setLineDash([]);ctx.fillStyle=color;ctx.font="bold 11px Arial";ctx.textAlign="center";ctx.fillText("CAJÓN",0,4)}
  else if(o.type==="barbell"){ctx.lineWidth=Math.max(5,o.strokeWidth||7);ctx.beginPath();ctx.moveTo(-w/2,0);ctx.lineTo(w/2,0);ctx.stroke();ctx.fillStyle=fill;for(const side of [-1,1]){ctx.fillRect(side*w*.28-5,-h*.42,10,h*.84);ctx.fillRect(side*w*.39-4,-h*.3,8,h*.6)}}
  else if(o.type==="rubberplate"||o.type==="metalplate"){ctx.beginPath();ctx.arc(0,0,Math.min(w,h)/2,0,Math.PI*2);ctx.fillStyle=o.type==="rubberplate"?(fill==="#fff0e6"?"#222":fill):(fill==="#fff0e6"?"#aeb7c2":fill);ctx.fill();ctx.stroke();ctx.beginPath();ctx.arc(0,0,Math.min(w,h)*.16,0,Math.PI*2);ctx.fillStyle="#fff";ctx.fill();ctx.stroke();ctx.setLineDash([]);ctx.font="bold 9px Arial";ctx.textAlign="center";ctx.fillStyle=o.type==="rubberplate"?"#fff":"#303944";ctx.fillText(o.type==="rubberplate"?"GOMA":"METAL",0,Math.min(w,h)*.39)}
  else if(o.type==="player"){ctx.beginPath();ctx.arc(0,0,w/2,0,Math.PI*2);ctx.fill();ctx.stroke()}
  else if(o.type==="ball"){ctx.beginPath();ctx.arc(0,0,w/2,0,Math.PI*2);ctx.fillStyle="#fff";ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(-w*.25,-h*.1);ctx.lineTo(0,-h*.28);ctx.lineTo(w*.24,-h*.08);ctx.lineTo(w*.12,h*.22);ctx.lineTo(-w*.17,h*.2);ctx.closePath();ctx.stroke()}
  ctx.restore();
}
function renderPhysicalBoard(target,backgroundOverride,objectsOverride,paperMode=false) {
  const canvas=target||cv,ctx=canvas.getContext("2d");
  if(canvas.width!==W)canvas.width=W;if(canvas.height!==H)canvas.height=H;
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);
  if(typeof drawBoardBackground==="function"&&drawBoardBackground(ctx,"fisica",backgroundOverride)){/* Se conserva íntegramente la imagen de fondo del usuario. */}else{ctx.fillStyle=canvas===cv&&!paperMode?"#111a25":"#ffffff";ctx.fillRect(0,0,W,H)}
  if(canvas===cv&&!paperMode){
    // Cuadrícula fina de 100 × 100 unidades y líneas principales cada 10.
    ctx.save();ctx.lineWidth=1;
    for(let i=0;i<=100;i++){const x=i*W/100,y=i*H/100;ctx.strokeStyle=i%10===0?"#40536a":"#26364a";ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke()}
    ctx.restore();
  }
  (objectsOverride||boards.fisica||[]).forEach(o=>drawObject(ctx,o));
  if(canvas===cv&&!paperMode){
    selected().forEach(o=>{const b=selectedBounds(o);ctx.save();ctx.strokeStyle="#f47721";ctx.lineWidth=2;ctx.setLineDash([5,4]);ctx.strokeRect(b.x-5,b.y-5,b.w+10,b.h+10);ctx.setLineDash([]);ctx.fillStyle="#fff";ctx.strokeStyle="#f47721";ctx.fillRect(b.x+b.w-5,b.y+b.h-5,10,10);ctx.strokeRect(b.x+b.w-5,b.y+b.h-5,10,10);ctx.restore()});
    if(guides.length){ctx.save();ctx.strokeStyle="#0ea5e9";ctx.lineWidth=1;ctx.setLineDash([5,5]);guides.forEach(g=>{ctx.beginPath();if(g.axis==="x"){ctx.moveTo(g.value,0);ctx.lineTo(g.value,H)}else{ctx.moveTo(0,g.value);ctx.lineTo(W,g.value)}ctx.stroke()});ctx.restore()}
  }
}
const originalBoardDraw = boardDraw;
boardDraw = function(kind,target,backgroundOverride,objectsOverride){
  if(kind==="fisica") return renderPhysicalBoard(target,backgroundOverride,objectsOverride);
  // Técnico-Táctico conserva el renderizado completo de la cancha original:
  // perímetro, mitad, círculo central y áreas. Evita que el editor físico
  // reemplace accidentalmente esas líneas por una versión simplificada.
  return originalBoardDraw(kind,target);
};
function canvasPoint(e){const r=cv.getBoundingClientRect();return{x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height}}
function findHit(p){for(let i=boards.fisica.length-1;i>=0;i--){const o=boards.fisica[i],b=selectedBounds(o);if(p.x>=b.x-8&&p.x<=b.x+b.w+8&&p.y>=b.y-8&&p.y<=b.y+b.h+8)return o}return null}
function snapWithGuides(p,o){
  guides=[];if(!$p("physGuides").checked)return p;
  const threshold=8;let x=p.x,y=p.y;
  const others=boards.fisica.filter(q=>q!==o);
  const targetsX=[W/2,...others.flatMap(q=>{const b=selectedBounds(q);return[b.x,b.x+b.w/2,b.x+b.w]})];
  const targetsY=[H/2,...others.flatMap(q=>{const b=selectedBounds(q);return[b.y,b.y+b.h/2,b.y+b.h]})];
  for(const t of targetsX)if(Math.abs(x-t)<threshold){x=t;guides.push({axis:"x",value:t});break}
  for(const t of targetsY)if(Math.abs(y-t)<threshold){y=t;guides.push({axis:"y",value:t});break}
  return{x,y};
}
function createObject(type,p){
  const color=$p("physColor").value,fill=$p("physFill").value,size=Number($p("physSize").value)||42;
  return {type,x:p.x,y:p.y,w:size,h:Math.max(18,size*.72),size,color,fill,strokeWidth:Number($p("physWidth").value)||3,stroke:$p("physStroke").value,rotation:Number($p("physRotation").value)||0,arrow:$p("physArrow").value};
}
function applyProps(){
  const objs=selected();if(!objs.length)return;
  checkpoint("fisica");
  objs.forEach(o=>{o.color=$p("physColor").value;o.fill=$p("physFill").value;o.stroke=$p("physStroke").value;o.strokeWidth=Number($p("physWidth").value);o.rotation=Number($p("physRotation").value)||0;const z=Number($p("physSize").value),old=o.w||o.size||42,ratio=z/old;if(Number.isFinite(o.x2)){const cx=(o.x+o.x2)/2,cy=(o.y+o.y2)/2;o.x=cx+(o.x-cx)*ratio;o.y=cy+(o.y-cy)*ratio;o.x2=cx+(o.x2-cx)*ratio;o.y2=cy+(o.y2-cy)*ratio;if(Array.isArray(o.points))o.points=o.points.map(p=>({x:cx+(p.x-cx)*ratio,y:cy+(p.y-cy)*ratio}))}o.w=z;o.h=Math.max(18,z*.72);o.size=z;if(["line","arrow","doublearrow","zone","freehand"].includes(o.type))o.arrow=$p("physArrow").value});
  renderPhysicalBoard();
}
function addAction(action){
 const objs=selected(),first=objs[0];
 if(action==="undo"){undo("fisica");setSelection([]);return}
 if(action==="redo"){redo("fisica");setSelection([]);return}
 if(action==="copy"){clipboard=objs.map(clone);aviso(clipboard.length+" elemento(s) copiado(s).");return}
 if(action==="paste"){if(!clipboard.length)return;checkpoint("fisica");const a=clipboard.map(o=>({...clone(o),x:o.x+18,y:o.y+18,...(Number.isFinite(o.x2)?{x2:o.x2+18,y2:o.y2+18}:{})}));boards.fisica.push(...a);setSelection(a);renderPhysicalBoard();return}
 if(action==="duplicate"){if(!objs.length)return;checkpoint("fisica");const a=objs.map(o=>({...clone(o),x:o.x+20,y:o.y+20}));boards.fisica.push(...a);setSelection(a);renderPhysicalBoard();return}
 if(action==="delete"){if(!objs.length)return;checkpoint("fisica");boards.fisica=boards.fisica.filter(o=>!objs.includes(o));setSelection([]);renderPhysicalBoard();return}
 if(action==="front"||action==="back"){if(!objs.length)return;checkpoint("fisica");boards.fisica=boards.fisica.filter(o=>!objs.includes(o));if(action==="front")boards.fisica.push(...objs);else boards.fisica.unshift(...objs);renderPhysicalBoard();return}
 if(["centerX","centerY","left","right","top","bottom","distributeX","distributeY"].includes(action)){
   if(!objs.length)return;checkpoint("fisica");
   const bounds=objs.map(selectedBounds),minX=Math.min(...bounds.map(b=>b.x)),maxX=Math.max(...bounds.map(b=>b.x+b.w)),minY=Math.min(...bounds.map(b=>b.y)),maxY=Math.max(...bounds.map(b=>b.y+b.h));
   const groupCenterX=(minX+maxX)/2,groupCenterY=(minY+maxY)/2;
   if(action==="distributeX"&&objs.length>2){const order=objs.map((o,i)=>({o,b:bounds[i]})).sort((a,b)=>a.b.x-b.b.x),total=order.reduce((n,v)=>n+v.b.w,0),gap=(maxX-minX-total)/(order.length-1);let cursor=minX;order.forEach(v=>{v.o.x+=cursor-v.b.x;cursor+=v.b.w+gap})}
   else if(action==="distributeY"&&objs.length>2){const order=objs.map((o,i)=>({o,b:bounds[i]})).sort((a,b)=>a.b.y-b.b.y),total=order.reduce((n,v)=>n+v.b.h,0),gap=(maxY-minY-total)/(order.length-1);let cursor=minY;order.forEach(v=>{v.o.y+=cursor-v.b.y;cursor+=v.b.h+gap})}
   else objs.forEach((o,i)=>{const b=bounds[i];if(action==="centerX")o.x+=groupCenterX-(b.x+b.w/2);if(action==="centerY")o.y+=groupCenterY-(b.y+b.h/2);if(action==="left")o.x+=minX-b.x;if(action==="right")o.x+=maxX-(b.x+b.w);if(action==="top")o.y+=minY-b.y;if(action==="bottom")o.y+=maxY-(b.y+b.h)});
   renderPhysicalBoard();return;
 }
 if(action==="zoomIn"||action==="zoomOut"||action==="zoomReset"){zoom=action==="zoomReset"?1:clamp(zoom+(action==="zoomIn"?.1:-.1),.6,1.8);cv.style.width=(zoom*100)+"%";cv.style.maxWidth="none";return}
 if(action==="grid"){const c=$p("physSnap");c.checked=!c.checked;aviso("Ajuste a cuadrícula "+(c.checked?"activado":"desactivado"));return}
}
function chooseTool(tool){active=tool;tools.fisica=tool;document.querySelectorAll("[data-phys-tool]").forEach(b=>b.classList.toggle("active",b.dataset.physTool===tool));cv.style.cursor=tool==="select"?"default":"crosshair"}
document.querySelectorAll("[data-phys-tool]").forEach(b=>b.addEventListener("click",()=>chooseTool(b.dataset.physTool)));
document.querySelectorAll("[data-phys-action]").forEach(b=>b.addEventListener("click",()=>addAction(b.dataset.physAction)));
["physColor","physFill","physStroke","physWidth","physSize","physRotation"].forEach(id=>$p(id).addEventListener("change",applyProps));
$p("physArrow").addEventListener("change",applyProps);
$p("physSize").addEventListener("input",()=>{if(selected().length)applyProps()});
cv.addEventListener("pointerdown",e=>{
 e.preventDefault();e.stopImmediatePropagation();if(!canEdit())return;
 const p=snapPoint(canvasPoint(e));
 if(cv.setPointerCapture)try{cv.setPointerCapture(e.pointerId)}catch(_){}
 if(active==="select"){
   const hit=findHit(p);
   if(!hit){if(!e.shiftKey)setSelection([]);renderPhysicalBoard();dragState=null;return}
   let next=selected().slice();
   if(e.shiftKey){const i=next.indexOf(hit);if(i>=0)next.splice(i,1);else next.push(hit);setSelection(next);renderPhysicalBoard();return}
   if(!next.includes(hit))setSelection([hit]);
   checkpoint("fisica");const b=selectedBounds(hit),resize=Math.hypot(p.x-(b.x+b.w),p.y-(b.y+b.h))<15;
   dragState={mode:resize?"resize":"move",obj:hit,last:p,objects:selected().slice(),origin:clone(hit)};
   return;
 }
 checkpoint("fisica");
 if(["line","arrow","doublearrow","zone","rect","ellipse","triangle","diamond","freehand"].includes(active)){
   const type=active==="arrow"||active==="doublearrow"?"line":active;
   const o=createObject(type,p);o.x2=p.x;o.y2=p.y;
   if(type==="line")o.arrow=active==="doublearrow"?"both":(active==="arrow"&&$p("physArrow").value==="none"?"end":$p("physArrow").value);
   if(type==="freehand")o.points=[p];
   boards.fisica.push(o);setSelection([o]);dragState={mode:"draw",obj:o,start:p,last:p};
 } else if(active==="text"){
   const label=prompt("Texto para el ejercicio:","");if(label===null){history.fisica.pop();return}
   const o=createObject("text",p);o.label=label.trim().slice(0,70)||"Texto";boards.fisica.push(o);setSelection([o]);renderPhysicalBoard();
 } else {
   const o=createObject(active,p);boards.fisica.push(o);setSelection([o]);renderPhysicalBoard();
 }
},{capture:true});
cv.addEventListener("pointermove",e=>{
 if(!dragState)return;e.preventDefault();e.stopImmediatePropagation();
 const p=snapPoint(canvasPoint(e)),d=dragState,o=d.obj;
 if(d.mode==="move"){
   let target=snapWithGuides(p,o);const dx=target.x-d.last.x,dy=target.y-d.last.y;
   d.objects.forEach(q=>{q.x+=dx;q.y+=dy;if(Number.isFinite(q.x2)){q.x2+=dx;q.y2+=dy}if(Array.isArray(q.points))q.points=q.points.map(pt=>({x:pt.x+dx,y:pt.y+dy}))});
   d.last=target;
 }else if(d.mode==="resize"){
   if(Number.isFinite(o.x2)){
     const old=d.origin;
     o.x2=p.x;o.y2=p.y;
     if(o.type==="freehand"&&Array.isArray(old.points)){const sx=(p.x-old.x)/(old.x2-old.x||1),sy=(p.y-old.y)/(old.y2-old.y||1);o.points=old.points.map(pt=>({x:old.x+(pt.x-old.x)*sx,y:old.y+(pt.y-old.y)*sy}))}
   }else{o.w=Math.max(12,Math.abs(p.x-o.x)*2);o.h=Math.max(12,Math.abs(p.y-o.y)*2)}
 }else if(d.mode==="draw"){
   o.x2=p.x;o.y2=p.y;
   if(o.type==="freehand"){const last=o.points[o.points.length-1];if(Math.hypot(p.x-last.x,p.y-last.y)>2)o.points.push(p)}
 }
 $p("physCoordinates").textContent="X "+Math.round(p.x/W*100)+" · Y "+Math.round(p.y/H*100);
 renderPhysicalBoard();
},{capture:true});
const endPointer=e=>{if(dragState){e.stopImmediatePropagation();if(dragState.mode==="draw"&&["rect","ellipse","triangle","diamond"].includes(dragState.obj.type)){delete dragState.obj.x2;delete dragState.obj.y2}dragState=null;guides=[];renderPhysicalBoard()}};
cv.addEventListener("pointerup",endPointer,{capture:true});cv.addEventListener("pointercancel",endPointer,{capture:true});
cv.addEventListener("click",e=>{e.stopImmediatePropagation()},{capture:true});
window.addEventListener("keydown",e=>{
 if($p("view-fisica")?.hidden)return;
 const tag=document.activeElement?.tagName;if(["INPUT","TEXTAREA","SELECT"].includes(tag))return;
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"){e.preventDefault();undo("fisica");setSelection([]);renderPhysicalBoard()}
 else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="y"){e.preventDefault();redo("fisica");renderPhysicalBoard()}
 else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="d"){e.preventDefault();addAction("duplicate")}
 else if(e.key==="Delete"||e.key==="Backspace"){e.preventDefault();addAction("delete")}
});
window.TORITO_RENDER_FISICA=renderPhysicalBoard;
const originalSetTab=window.setTab;
if(typeof originalSetTab==="function")window.setTab=function(name){originalSetTab(name);if(name==="fisica")requestAnimationFrame(()=>{renderPhysicalBoard();cv.dispatchEvent(new Event("torito-board-visible"))})};
const boardHost=cv.parentElement;
if("ResizeObserver" in window&&boardHost){const boardObserver=new ResizeObserver(()=>{if(!$p("view-fisica")?.hidden)renderPhysicalBoard()});boardObserver.observe(boardHost)}
const oldReset=window.resetForm;if(typeof oldReset==="function")window.resetForm=function(k){oldReset(k);if(k==="fisica"){setSelection([]);renderPhysicalBoard()}};
const oldEdit=window.editRecord;if(typeof oldEdit==="function")window.editRecord=function(r){oldEdit(r);if(r?.areaKey==="fisica"){setSelection([]);renderPhysicalBoard()}};
chooseTool("select");
renderPhysicalBoard();
// La interfaz trabaja sobre fondo oscuro; la impresión física conserva papel blanco.
window.addEventListener("beforeprint",()=>renderPhysicalBoard(cv,undefined,undefined,true));
window.addEventListener("afterprint",()=>renderPhysicalBoard());
})();