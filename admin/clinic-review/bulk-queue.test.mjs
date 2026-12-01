import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const file=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8"));
const dir=file("../../tw/data/dir.json"),q=file("./full-census-queue-20261202.json"),ledger=file("./research-ledger-v1.json");
const batches=ledger.batches.map(s=>file("./research-batches/"+s.batch_id+".json"));
const done=new Set(batches.flatMap(b=>b.records.map(r=>r.clinic_id)));
const db=new Map(dir.rows.map((r,i)=>[r[0],{row:r,index:i}]));
test("bulk queue includes all 3423 pending, no partner or duplicate",()=>{
 assert.equal(dir.rows.length,3523);
 assert.equal(q.remaining_to_research,3423);
 assert.equal(q.targets.length,3423);
 assert.equal(ledger.progress.nonpartner_processed,done.size);
 assert.equal(new Set(q.targets.map(x=>x.clinic_id)).size,3423);
 assert.ok(done.size>=q.previously_researched);
 const total=new Set([...done,...q.targets.map(x=>x.clinic_id)]);
 assert.equal(total.size,3513);
 for(const r of q.targets){
   const original=db.get(r.clinic_id);
   assert.ok(original);
   assert.equal(original.index,r.row_index);
   assert.equal(original.row[9],"");
   // Historical snapshot can include IDs completed after queue creation.
   assert.equal(r.verification_status,"unresearched");
 }
});
test("priority in first 30 is 18 dermatologist + 8 likely aesthetic + 4 plastic surgeon labels",()=>{
 const first=q.targets.slice(0,30);
 for(const [type,num] of [["dermatology",18],["aesthetic_candidate",8],["plastic_surgery",4]]){
   assert.equal(first.filter(x=>x.priority_hint===type).length,num);
 }
});
test("queue progress cannot be confused with completed research",()=>{
 assert.equal(q.states.queued,q.targets.length);
 assert.equal(q.states.verified,0);
 assert.equal(q.states.attempted,0);
 assert.equal(q.previously_researched,90);
 assert.equal(ledger.progress.nonpartner_remaining,q.targets.filter(r=>!done.has(r.clinic_id)).length);
 assert.equal(q.source_db_sha,ledger.source.blob_sha);
});
