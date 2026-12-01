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
  // Existing DB sources can be first- or third-party; they remain reference-only
  // and are never elevated to official evidence by this importer.
  if(r.existing_db.hours_source) assert.ok(["hira","web","creatrip","visuvisu"].includes(r.existing_db.hours_source));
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

test("official-site evidence rule prevents unverified or third-party field approval",()=>{
 const base=inp.records.find(r=>r.website_status==="official_site_checked"&&r.fields.some(f=>f.key.startsWith("hours.")));
 assert.ok(base);
 const stale=structuredClone(base);
 stale.website_status="unverified";
 let review=buildReview(dir,[stale]);
 assert.equal(review.records[0].match_status,"matched");
 assert.ok(review.records[0].fields.every(f=>!f.reviewable));
 const wrong=structuredClone(base);
 const field=wrong.fields.find(f=>f.key.startsWith("hours."));
 field.source_url="https://unrelated-directory.example.com/clinic";
 review=buildReview(dir,[wrong]);
 const candidate=review.records[0].fields.find(f=>f.key===field.key);
 assert.equal(candidate.reviewable,false);
 assert.match(candidate.reason,/도메인/);
});
test("CSV preserves official time/category values without automatic approvals",()=>{
 const rows=parseCsv(csv);
 const web=rows.find(r=>r["홈페이지 판정"]==="official_site_checked"&&r["월"]);
 assert.ok(web);
 const rev=buildReview(dir,[web]);
 const mon=rev.records[0].fields.find(f=>f.key==="hours.mon");
 assert.ok(mon && mon.value && mon.source_url);
 assert.equal(mon.decision,"pending");
 assert.equal(makeApprovalExport(rev).approved.length,0);
});

test("all 100 clinics have exactly one photo slot, and unresolved rights block publication",()=>{
 const candidates=inp.records.filter(r=>r.representative_photo?.candidate_url);
 assert.equal(inp.records.length,100);
 assert.equal(inp.records.filter(r=>r.representative_photo).length,100);
 assert.equal(candidates.length,2);
 assert.equal(inp.records.filter(r=>r.representative_photo.selection_status==="not_checked").length,98);
 assert.equal(new Set(candidates.map(r=>r.representative_photo.candidate_url)).size,2);
 for(const r of candidates){
   const photo=r.representative_photo;
   assert.equal(photo.rights_status,"unverified");
   assert.ok(photo.source_page_url.startsWith("https://"));
   assert.equal(photo.permission_evidence_url,"");
   const review=buildReview(dir,[r]);
   const field=review.records[0].fields.find(f=>f.key==="representative_photo");
   assert.ok(field);
   assert.equal(field.reviewable,false);
   assert.match(field.reason,/상업적 이용 허가/);
   assert.throws(()=>setDecision(review,r.clinic_id,"representative_photo","approved"));
 }
});
test("reviewer CSV includes representative photo metadata without auto-approval",()=>{
 const rows=parseCsv(csv);
 assert.equal(rows.length,100);
 assert.ok(Object.hasOwn(rows[0],"대표사진 후보 URL"));
 assert.ok(Object.hasOwn(rows[0],"대표사진 사용권 상태"));
 const photoRow=rows.find(r=>r["대표사진 조사 상태"]==="candidate_found");
 assert.ok(photoRow);
 const review=buildReview(dir,[photoRow]);
 const field=review.records[0].fields.find(f=>f.key==="representative_photo");
 assert.ok(field);
 assert.equal(field.reviewable,false);
 assert.equal(makeApprovalExport(review).approved.length,0);
});
