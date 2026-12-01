import test from "node:test";
import assert from "node:assert/strict";
import {matchOsmCandidates,asPublicWebsite,OSM_ATTRIBUTION} from "./homepage-candidate-source.mjs";
import {assessOfficialHtml,verifyDiscoveredClinics,allowedByRobots,publicAddress} from "./homepage-evidence.mjs";
import {pendingCohort,buildThroughputReport} from "./run-homepage-throughput.mjs";

const cols=["id","name","lat","lng","partner","tel","addr"];
const d={cols,rows:[
 ["id1","테스트피부과의원",37.5501,127.0201,"","02-1234-5678","서울특별시 중구 시험로 100, 2층"],
 ["id2","옆동네피부과의원",37.6000,127.1000,"","02-5555-2222","서울특별시 광진구 기타길 33"],
 ["partner","파트너의원",37.5501,127.0201,"P","02-9999-4444","서울 중구 시험로 100"]
]};
const osm={elements:[
 {type:"node",id:11,lat:37.55009,lon:127.02011,tags:{name:"테스트피부과의원",website:"https://testskin.example/",phone:"02-1234-5678",healthcare:"clinic"}},
 {type:"node",id:12,lat:37.5520,lon:127.0201,tags:{name:"다른피부과의원",website:"https://wrong.example/",healthcare:"clinic"}},
 {type:"node",id:13,lat:37.60,lon:127.10,tags:{name:"옆동네피부과의원",website:"https://adjacent.example/",healthcare:"clinic"}}
]};
const dns=async()=>[{address:"8.8.8.8"}];
const html="<!doctype html><html><body><h1>테스트피부과의원</h1><p>전화 02-1234-5678</p><p>서울 중구 시험로 100</p></body></html>";
const request=async(url)=>{
 if(url.endsWith("robots.txt"))return {status:404,headers:new Headers(),text:async()=>""};
 if(url.includes("testskin.example"))return {status:200,headers:new Headers({"content-type":"text/html"}),text:async()=>html};
 return {status:404,headers:new Headers(),text:async()=>""};
};
test("OSM names, geography and phones yield source-attributed candidates, not verified sites",()=>{
 const m=matchOsmCandidates(d,osm,new Set(["id2"]));
 assert.equal(m.matched_clinics,1);
 assert.equal(m.matches[0].clinic_id,"id1");
 assert.equal(m.matches[0].candidates[0].candidate_status,"osm_candidate_unverified");
 assert.ok(m.matches[0].candidates[0].source_url.endsWith("/node/11"));
 assert.ok(m.attribution.includes("OpenStreetMap"));
});
test("Unreliable candidate links and broad name-only associations are rejected",()=>{
 assert.equal(asPublicWebsite("http://127.0.0.1/admin"),null);
 assert.equal(asPublicWebsite("https://instagram.com/clinic"),null);
 const bad={elements:[{type:"node",id:33,lat:37.7,lon:127.4,tags:{name:"테스트피부과의원",website:"https://unrelated.example"}}]};
 assert.equal(matchOsmCandidates(d,bad).matched_clinics,0);
});
test("Direct clinic page is accepted only with clinic name and contact/address",()=>{
 assert.equal(assessOfficialHtml({clinic_name:"테스트피부과의원",db_phone:"02-1234-5678",db_address:"서울 중구 시험로 100"},{status:"fetched",url:"https://testskin.example/",body:html}).status,"verified_direct");
 assert.equal(assessOfficialHtml({clinic_name:"테스트피부과의원",db_phone:"02-1234-5678",db_address:"서울 중구 시험로 100"},{status:"fetched",url:"https://testskin.example/",body:"우리 병원 안내"}).status,"not_verified");
});
test("robots disallow and internal addresses fail closed",()=>{
 assert.equal(allowedByRobots("User-agent: *\nDisallow: /\n","/"),false);
 assert.equal(allowedByRobots("User-agent: *\nDisallow: /private\nAllow: /\n","/about"),true);
 assert.equal(publicAddress("127.0.0.1"),false);
 assert.equal(publicAddress("169.254.169.254"),false);
 assert.equal(publicAddress("192.168.2.2"),false);
 assert.equal(publicAddress("8.8.8.8"),true);
});
test("Concurrent clinic checks use robots and return evidence without extra completion claims",async()=>{
 const m=matchOsmCandidates(d,osm,new Set(["id2"]));
 const checked=await verifyDiscoveredClinics(m.matches,{request,dns,delayMs:0,limit:100,concurrency:3});
 assert.equal(checked.length,1);
 assert.equal(checked[0].status,"verified_direct");
 assert.equal(checked[0].evidence_url,"https://testskin.example/");
});
const full={cols,rows:Array.from({length:1000},(_,i)=>i===0?d.rows[0]:
 ["id"+(i+1),"병원"+i,37.55,127.02,"","02-3333-4444","서울 중구 시험로 101"])};
const cohort={source_db_sha:"testhash",targets:full.rows.map((r,i)=>({clinic_id:r[0],row_index:i}))};
const one={batch_id:"sample",source_db_sha:"testhash",records:[{clinic_id:"id1",clinic_name:"테스트피부과의원",row_index:0}]};
const ledger={source:{blob_sha:"testhash",nonpartner_rows:1000},progress:{nonpartner_processed:1,nonpartner_remaining:999}};
test("1000-clinic cohort excludes committed IDs with no phantom progress",()=>{
 const s=pendingCohort(full,ledger,[one],cohort);
 assert.equal(s.pending.length,999);
 assert.equal(s.done_count,1);
 assert.equal(s.pending.find(x=>x.clinic_id==="id1"),undefined);
});
test("Source candidate scan cannot silently advance the research ledger",async()=>{
 const selected={...cohort,targets:cohort.targets};
 const report=await buildThroughputReport({directory:full,sourceSha:"testhash",ledger,batches:[one],
  cohort:selected,osm,request,dns,verifyLimit:10,concurrency:2});
 assert.equal(report.summary.first_pass_ledger_progress_added,0);
 assert.equal(report.cohort.pending,999);
 assert.equal(report.summary.directly_checked_clinics,0); // tested clinic is already committed
});
