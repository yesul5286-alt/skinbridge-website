import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildReview,parseCsv,makeApprovalExport} from "./core.mjs";
const dir=JSON.parse(readFileSync(new URL("../../tw/data/dir.json",import.meta.url),"utf8"));
const inp=JSON.parse(readFileSync(new URL("./pilot-100-20261202.json",import.meta.url),"utf8"));
const csv=readFileSync(new URL("./pilot-100-20261202.csv",import.meta.url),"utf8");
const old50=new Set("e4bbe56e edf9ef61 199b882c 9f3fc547 204733ea 559f2462 43f63af4 f73214d1 4cf2c3a0 6a8f7820 da0bf45a e00016a0 f63cb6e2 f7909567 06eed330 c30c2a96 cd216a25 5fac9758 4fc1cac7 52c861bf f059d0d7 e8ba546d 284ddc99 4f14356b 2d7c39b0 c0048203 a9824bc9 dd468b42 3c43e0b5 f1735fb1 0205c9de 00352f92 b0b2d6f1 b622c4c4 d0e6ad98 b878fdcc 6622411c ce93dae9 7491e50d 999ae511 383dd859 a2305c4d 9bc2ee96 d1163d00 919dfb55 b382298a 7d548042 d2e8570f 7f8e8ad5 c03cc10f".split(" "));
test("new 100: exact ID, nonpartner, no duplicate against previous 50",()=>{
 assert.equal(inp.records.length,100);
 assert.equal(new Set(inp.records.map(r=>r.clinic_id)).size,100);
 for(const r of inp.records){assert.equal(old50.has(r.clinic_id),false);assert.equal(r.source_date,"2026-12-02");}
 const r=buildReview(dir,inp);
 assert.equal(r.directory_count,3523);
 assert.equal(r.records.length,100);
 assert.equal(r.records.filter(r=>r.match_status!=="matched").length,0);
});
test("new 100: source evidence and old DB time separation",()=>{
 let verified=0;let unknown=0;let officialHours=0;
 for(const r of inp.records){
  if(r.website_status==="official_site_checked"){verified++;assert.ok(r.fields.some(f=>f.key==="website"));}
  else{unknown++;assert.equal(r.fields.length,0);}
  for(const f of r.fields){assert.ok(f.source_url?.startsWith("https://")||f.source_url?.startsWith("http://"));
    assert.ok(f.evidence_grade);if(f.key.startsWith("hours."))officialHours++;
  }
  if(r.existing_db.hours_source) assert.ok(["hira","web"].includes(r.existing_db.hours_source));
 }
 assert.equal(verified,23);assert.equal(unknown,77);assert.ok(officialHours>100);
 const review=buildReview(dir,inp);assert.equal(makeApprovalExport(review).approved.length,0);
});
test("CSV imports into existing UI without any automatic approvals",()=>{
 const rows=parseCsv(csv);
 assert.equal(rows.length,100);
 const review=buildReview(dir,rows);
 assert.equal(review.records.filter(r=>r.match_status!=="matched").length,0);
 assert.equal(makeApprovalExport(review).approved.length,0);
});
