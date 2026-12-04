import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {classifyName,plannedBatch,planFromFiles,TIERS} from "./priority-planner.mjs";
const db=JSON.parse(readFileSync(new URL("../../tw/data/dir.json",import.meta.url),"utf8"));
const led=JSON.parse(readFileSync(new URL("./research-ledger-v1.json",import.meta.url),"utf8"));
const batches=led.batches.map(x=>JSON.parse(readFileSync(new URL("./research-batches/"+x.batch_id+".json",import.meta.url),"utf8")));
const byId=new Map(db.rows.map(r=>[r[0],r]));
test("name classification is only a discovery hint, not a medical specialty claim",()=>{
 assert.equal(classifyName("서울피부과의원"),"dermatology");
 assert.equal(classifyName("메이퓨어의원"),"aesthetic_candidate");
 assert.equal(classifyName("OO성형외과의원"),"plastic_surgery");
 assert.equal(classifyName("OO내과의원"),"other");
});
test("all 3513 nonpartner hospitals preserved and partner flags excluded",()=>{
 const p=plannedBatch(db,batches);
 assert.equal(p.total_nonpartner,3513);
 assert.equal(p.processed_unique,led.progress.nonpartner_processed);
 assert.equal(p.remaining,led.progress.nonpartner_remaining);
 assert.equal(p.selected.length,30);
 assert.equal(p.all_targets_preserved,true);
 assert.equal(p.totals_by_name_heuristic.dermatology,624);
 const previous=new Set(batches.flatMap(x=>x.records.map(r=>r.clinic_id)));
 for(const row of p.selected){
  assert.equal(previous.has(row.clinic_id),false);
  assert.equal(Boolean(byId.get(row.clinic_id)?.[9]),false);
  assert.equal(row.classification_verified,false);
 }
});
test("weighted priority allocation: 18 dermatology 8 candidate aesthetic 4 plastic",()=>{
 const p=plannedBatch(db,batches);
 const count=(tier)=>p.selected.filter(x=>x.tier_hint===tier).length;
 assert.equal(count("dermatology"),18);
 assert.equal(count("aesthetic_candidate"),8);
 assert.equal(count("plastic_surgery"),4);
 assert.equal(count("other"),0);
});
test("districts are diverse and unique hospitals remain stable",()=>{
 const a=plannedBatch(db,batches),b=plannedBatch(db,batches);
 assert.deepEqual(a.selected,b.selected);
 assert.equal(new Set(a.selected.map(x=>x.clinic_id)).size,30);
 assert.ok(new Set(a.selected.map(x=>x.district)).size>=5);
});
test("done priority batches are excluded without altering the legacy sequential cursor",()=>{
 const plan=plannedBatch(db,batches),nextBatch={
  source_db_sha:led.source.blob_sha,
  records:plan.selected.map(x=>({clinic_id:x.clinic_id,clinic_name:x.clinic_name,row_index:x.row_index}))
 };
 const again=plannedBatch(db,[...batches,nextBatch]);
 assert.equal(again.processed_unique,led.progress.nonpartner_processed+30);
 assert.equal(again.remaining,led.progress.nonpartner_remaining-30);
 assert.equal(again.selected.some(x=>plan.selected.some(y=>x.clinic_id===y.clinic_id)),false);
 assert.equal(led.progress.next_row_index,70);
});
test("CLI inputs use checked-in ledger batches",()=>{
 const plan=planFromFiles(new URL(".",import.meta.url).pathname,led.source.blob_sha);
 assert.equal(plan.selected.length,30);
 assert.deepEqual(plan.selected.map(x=>x.clinic_id),plannedBatch(db,batches).selected.map(x=>x.clinic_id));
});
