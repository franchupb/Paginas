/* Tests de contrato del catálogo USB TORITO. Ejecutar: npm run test:usb-catalog */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const sandbox = { module: { exports: {} }, exports: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../torito-usb-catalog.js"), "utf8"), sandbox);
const api = sandbox.module.exports;
function fixture() {
  return { CatalogName:"TORITO Exercise Master Catalog", CatalogVersion:"1.0.0", TotalRecords:2, Exercises:[
    {RecordID:"movekit:press",Source:"MoveKit",Slug:"press",NameOriginal:"Press",NameSpanish:"Press de hombros",SpanishAliases:["press militar"],Muscles:{Primary:["Deltoids"],Secondary:["Triceps"]},MovementPatterns:["Push"],Equipment:["Dumbbell"]},
    {RecordID:"workout-free:squat",Source:"Workout Free",Slug:"squat",NameOriginal:"Squat",NameSpanish:"Sentadilla",SpanishAliases:["sentadilla libre"],Muscles:{Primary:["Quadriceps"]},MovementPatterns:["Squat"],Equipment:["Barbell"]}
  ]};
}
test("parser valida los 2 registros de fixture y conserva campos",()=>{
 const parsed=api.parseCatalog(fixture()); assert.equal(parsed.count,2); assert.equal(parsed.records[0].RecordID,"movekit:press");
});
test("parser rechaza TotalRecords incorrecto y RecordID duplicado",()=>{
 const bad=fixture();bad.TotalRecords=3;assert.throws(()=>api.parseCatalog(bad),/TotalRecords/);
 const dup=fixture();dup.Exercises[1].RecordID=dup.Exercises[0].RecordID;assert.throws(()=>api.parseCatalog(dup),/duplicado/);
});
test("búsqueda cubre nombre, alias, músculo, patrón y equipamiento",()=>{
 const c=api.parseCatalog(fixture());
 for(const q of ["sentadilla","sentadilla libre","quadriceps","squat","barbell"]) assert.equal(api.searchCatalog(c,q).length,1,q);
});
test("reconoce el nombre exacto de fuente Workout Free Videos del catálogo maestro",()=>{
 const record={RecordID:"workout:c01",Source:"Workout Free Videos",Slug:"dumbbell-bench-press"};
 const p=api.exercisePaths(record);
 assert.equal(p.ficha,"EJERCICIOS/EJERCICIOS-INDIVIDUALES/WORKOUT-FREE/dumbbell-bench-press/ficha.json");
 assert.equal(p.video,"EJERCICIOS/EJERCICIOS-INDIVIDUALES/WORKOUT-FREE/dumbbell-bench-press/video.mp4");
});
test("rutas apuntan a fichas existentes y no trasladan medios",()=>{
 const p=api.exercisePaths(fixture().Exercises[1]);assert.equal(p.ficha,"EJERCICIOS/EJERCICIOS-INDIVIDUALES/WORKOUT-FREE/squat/ficha.json");assert.equal(p.video,"EJERCICIOS/EJERCICIOS-INDIVIDUALES/WORKOUT-FREE/squat/video.mp4");
 assert.equal(api.exercisePaths(fixture().Exercises[0]).video,null);
});
test("vinculación es referencia estable, no copia de ficha",()=>{
 const ref=api.makeLibraryReference(fixture().Exercises[0]);assert.equal(ref.recordId,"movekit:press");assert.equal(ref.source,"MoveKit");assert.equal(Object.keys(ref).includes("Muscles"),false);
});
test("importación de respaldo agrega solo IDs nuevos",()=>{
 const r=api.mergeBackupNonDestructive([{id:"a",value:1}],[{id:"a",value:2},{id:"b",value:3},{value:4}]);
 assert.equal(JSON.stringify(r.records),JSON.stringify([{id:"a",value:1},{id:"b",value:3}]));assert.equal(r.imported,1);assert.equal(r.duplicates.join(","),"a");assert.equal(r.invalid.length,1);
});
test("detección de faltantes identifica ficha y video ausentes",()=>{
 const c=api.parseCatalog(fixture());const missing=api.detectMissing(c,[{path:"EJERCICIOS/EJERCICIOS-INDIVIDUALES/MOVEKIT/press/ficha.json"}]);
 assert.equal(missing.length,2);assert.equal(missing.map(x=>x.kind).join(","),"ficha,video");
});

test("adaptador lee catálogo, ficha y video sin ejecutar escrituras",async()=>{
 const data=fixture();
 const fichaMove={RecordID:"movekit:press",NameSpanish:"Press de hombros"};
 const fichaWorkout={RecordID:"workout-free:squat",NameSpanish:"Sentadilla"};
 const video={name:"video.mp4",size:1234,type:"video/mp4",lastModified:10};
 const paths=[
  api.CATALOG_PATH,
  "EJERCICIOS/EJERCICIOS-INDIVIDUALES/MOVEKIT/press/ficha.json",
  "EJERCICIOS/EJERCICIOS-INDIVIDUALES/WORKOUT-FREE/squat/ficha.json",
  "EJERCICIOS/EJERCICIOS-INDIVIDUALES/WORKOUT-FREE/squat/video.mp4"
 ];
 let writes=0;
 const manager={
  getStatus:()=>({connected:true}),
  listFiles:async()=>({files:paths.map(path=>({path,name:path.split("/").pop()})),truncated:false}),
  getFile:async path=>{
   if(path===api.CATALOG_PATH)return {text:async()=>JSON.stringify(data)};
   if(path.endsWith("/MOVEKIT/press/ficha.json"))return {text:async()=>JSON.stringify(fichaMove)};
   if(path.endsWith("/WORKOUT-FREE/squat/ficha.json"))return {text:async()=>JSON.stringify(fichaWorkout)};
   if(path.endsWith("/WORKOUT-FREE/squat/video.mp4"))return video;
   throw new Error("Ruta inesperada: "+path);
  },
  writeTextFile:async()=>{writes++;throw new Error("No debe escribir");},
  addFiles:async()=>{writes++;throw new Error("No debe copiar");}
 };
 const adapter=api.createBrowserAdapter({TORITO_USB_GLOBAL:manager});
 const scan=await adapter.scan();
 assert.equal(scan.count,2);
 assert.equal(scan.truncated,false);
 assert.equal(scan.missing.length,0);
 assert.equal(JSON.stringify(await adapter.getFicha("movekit:press")),JSON.stringify(fichaMove));
 assert.equal(JSON.stringify(await adapter.getFicha("workout-free:squat")),JSON.stringify(fichaWorkout));
 assert.equal(await adapter.getVideo("workout-free:squat"),video);
 assert.equal(writes,0);
});


test("selector global admite JSON además de multimedia y documentos",()=>{
 const source=fs.readFileSync(path.join(__dirname,"../torito-usb-global.js"),"utf8");
 assert.match(source,/accept="[^"]*application\/json[^"]*\.json/i);
});
test("Biblioteca expone lectura separada de ficha JSON y reproducción MP4 del catálogo",()=>{
 const source=fs.readFileSync(path.join(__dirname,"../TORITO-biblioteca.html"),"utf8");
 assert.match(source,/id="bibliotecaCatalogScan"/);
 assert.match(source,/data-usb-ficha/);
 assert.match(source,/data-usb-video/);
 assert.match(source,/api\.getFicha\(recordId\)/);
 assert.match(source,/api\.getVideo\(recordId\)/);
 assert.match(source,/JSON\.stringify\(ficha,null,2\)/);
});
test("las fichas guardadas se abren aunque los registros antiguos tengan datos multimedia o pizarras incompletas",()=>{
 const source=fs.readFileSync(path.join(__dirname,"../TORITO-biblioteca.html"),"utf8");
 assert.match(source,/document\.addEventListener\("click",async e=>\{const target=e\.target instanceof Element\?e\.target:null;const b=target\?\.closest\("#lista \[data-action\],#detalle \[data-action\],#detalle \[data-close-detail\]"\)/);
 assert.match(source,/data-action="view"/);
 assert.match(source,/<button type="button" class="btn light small" data-action="view"/);
 assert.match(source,/if\(action==="view"\)\{try\{detail\(r\)\}catch\(error\)/);
 assert.match(source,/if\(!r\|\|typeof r!=="object"\)throw new Error\("El registro seleccionado no contiene una ficha válida\."/);
 assert.match(source,/try\{boardPreview=makeBoardPreview\(r\)\|\|""\}catch\(error\)/);
 assert.match(source,/mediaFiles:Array\.isArray\(r\.mediaFiles\)\?r\.mediaFiles\.filter\(item=>item&&typeof item==="object"&&!Array\.isArray\(item\)\):\[\]/);
 assert.match(source,/No se encontró este ejercicio en la lista sincronizada/);
});
