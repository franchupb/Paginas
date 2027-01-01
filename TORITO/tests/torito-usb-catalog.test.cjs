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
