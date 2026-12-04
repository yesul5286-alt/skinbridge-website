import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {gitBlobSha} from "./research-continuation.mjs";
import {planUnattemptedCandidates,followUpVerify,SOURCE_REPORT} from "./verify-pending-homepage-candidates.mjs";

const root=fileURLToPath(new URL("../..",import.meta.url));
const load=path=>JSON.parse(readFileSync(root+"/"+path,"utf8"));
const dbBytes=readFileSync(root+"/tw/data/dir.json");
const sourceSha=gitBlobSha(dbBytes);
const directory=JSON.parse(dbBytes.toString("utf8"));
const snapshot=load(SOURCE_REPORT),ledger=load("admin/clinic-review/research-ledger-v1.json");
const batches=ledger.batches.map(m=>load(m.path));
const args={snapshot,directory,sourceSha,ledger,batches};
test("HIRA original 266 candidates contain exactly 146 not previously attempted",()=>{
 const p=planUnattemptedCandidates(args);
 assert.equal(p.original_candidates,266);
 assert.equal(p.original_attempted,120);
 assert.equal(p.initially_unattempted,146);
 assert.equal(p.pending.length+p.skipped_already_verified.length,146);
 assert.ok(p.pending.every(x=>x.candidates[0].source_system==="HIRA"));
});
test("Original 120 cannot be rechecked, committed verified sites are skipped",()=>{
 const p=planUnattemptedCandidates(args),before=new Set(snapshot.verified_site_attempts.map(x=>x.clinic_id));
 assert.ok(p.pending.every(x=>!before.has(x.clinic_id)));
 assert.ok(p.skipped_already_verified.every(x=>!before.has(x.clinic_id)));
 assert.ok(new Set([...p.pending.map(x=>x.clinic_id),...p.skipped_already_verified.map(x=>x.clinic_id)]).size===146);
});
test("Tampering with candidate clinic identity, original SHA, or source URL fails closed",()=>{
 const bad=structuredClone(snapshot);
 bad.discovered_candidates[0].clinic_name="다른의원";
 assert.throws(()=>planUnattemptedCandidates({...args,snapshot:bad}),/INTEGRITY_STOP/);
 assert.throws(()=>planUnattemptedCandidates({...args,sourceSha:"wrong"}),/INTEGRITY_STOP/);
 const bad2=structuredClone(snapshot);
 bad2.discovered_candidates[0].candidate_urls[0].source_url="https://untrusted.example/";
 assert.throws(()=>planUnattemptedCandidates({...args,snapshot:bad2}),/INTEGRITY_STOP/);
});
test("A direct official source is checked and stored without changing first-pass counter",async()=>{
 const p=planUnattemptedCandidates(args),clinic=p.pending[0];
 assert.ok(clinic,"At least one unverified candidate expected for this test");
 const hits=[];
 const request=async u=>{
  hits.push(u);
  if(u.endsWith("/robots.txt"))return {status:404,headers:new Headers(),text:async()=>""};
  return {status:200,headers:new Headers({"content-type":"text/html"}),
   text:async()=>"<html><body><h1>"+clinic.clinic_name+"</h1><p>"+clinic.db_address+
    "</p><p>"+clinic.db_phone+"</p></body></html>"};
 };
 const dns=async()=>[{address:"8.8.8.8"}];
 const result=await followUpVerify({...args,verifyLimit:1,concurrency:1,request,dns,delayMs:0});
 assert.equal(result.summary.originally_unattempted,146);
 assert.equal(result.summary.new_direct_checks,1);
 assert.equal(result.summary.new_directly_confirmed,1);
 assert.equal(result.summary.first_pass_ledger_progress_added,0);
 assert.equal(result.summary.still_not_checked+result.summary.skipped_already_verified_in_ledger+1,146);
 assert.equal(result.direct_check_results[0].source,"HIRA official registry candidate + direct clinic-site attempt");
 assert.ok(hits.some(x=>x.endsWith("/robots.txt")));
});
