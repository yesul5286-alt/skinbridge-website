import test from "node:test";
import assert from "node:assert/strict";
import {indexDirectory,canonicalName,parseCsv,normalizeRecords,buildReview,setDecision,reviewStats,makeApprovalExport,safeHttpUrl} from "./core.mjs";
const cols=["id","name","gu","dong","dongZh","tel","addr","lat","lng","partner","rom","en","zh","hours","lunch","station","dermDr","hoursSrc"];
function row(id,name,partner="",hours=null){const r=Array(cols.length).fill("");r[0]=id;r[1]=name;r[5]="02-1234-9876";r[6]="서울특별시";r[9]=partner;r[13]=hours;return r;}
const directory={cols,rows:[row("aaa11111","닥터스피부과의원","",["10:00-19:00","","",null,"","휴진",""]),row("bbb22222","제휴피부과의원","selena"),row("ccc33333","스누피부과의원")]};
function record(id="aaa11111",name="닥터스피부과의원·신사"){
 return {"DB ID":id,"병원명·지점":name,"지역":"강남","공식 홈페이지":"https://doctors365.co.kr/",
 "공개 진료 분류":"모공·여드름","공개 시술/장비 예시":"장비A","시술 정보 등급":"지점 공식 메뉴",
 "월":"10:00-19:00","화":"","토":"휴진","정보 수집일":"2026-12-02",
 "운영시간 검증 상태":"공식 지점 운영시간",
 "시술 정보 출처 URL":"https://doctors365.co.kr/services",
 "운영시간 출처 URL":"https://doctors365.co.kr/visit"};
}
test("directory schema and ID map",()=>{const idx=indexDirectory(directory);assert.equal(idx.count,3);assert.equal(idx.db.get("aaa11111").name,"닥터스피부과의원");});
test("branch suffix normalized but not other clinic names",()=>{assert.equal(canonicalName("닥터스피부과의원·신사"),canonicalName("닥터스피부과의원"));assert.notEqual(canonicalName("나인피부과"),canonicalName("닥터스피부과의원"));});
test("import missing weekday stays UNKNOWN, explicit holiday kept",()=>{
 const [s]=normalizeRecords([record()]);
 assert.ok(!s.fields.some(f=>f.key==="hours.tue"),"blank hours must not be interpreted as closed");
 assert.equal(s.fields.find(f=>f.key==="hours.sat").value,"휴진");
});
test("record ID matched, no automatic approvals",()=>{
 const rev=buildReview(directory,[record()]);assert.equal(rev.records[0].match_status,"matched");
 assert.equal(makeApprovalExport(rev).approved.length,0);
});
test("approval requires original source; output nonproduction proposal only",()=>{
 const rev=buildReview(directory,[record()]);
 setDecision(rev,"aaa11111","hours.mon","approved");
 const out=makeApprovalExport(rev);
 assert.equal(out.approved.length,1);assert.equal(out.approved[0].proposals.length,1);
 assert.equal(out.approved[0].proposals[0].key,"hours.mon");
 assert.match(out.source,/NOT production patch/);
 assert.equal(rev.records[0].clinic.hours[0],"10:00-19:00");
});
test("partner flag blocks all approvals",()=>{
 const rev=buildReview(directory,[record("bbb22222","제휴피부과의원")]);
 assert.equal(rev.records[0].match_status,"blocked");
 assert.throws(()=>setDecision(rev,"bbb22222","hours.mon","approved"));
});
test("incorrect name and unknown ID block",()=>{
 let rev=buildReview(directory,[record("aaa11111","다른병원")]);
 assert.equal(rev.records[0].match_status,"blocked");
 rev=buildReview(directory,[record("eeeee777","닥터스피부과의원")]);
 assert.equal(rev.records[0].match_status,"blocked");
});
test("duplicated input clinic IDs cannot be approved",()=>{
 const rev=buildReview(directory,[record(),record()]);
 assert.equal(rev.records.filter(r=>r.match_status==="blocked").length,2);
});
test("stale/network-wide treatments not approvable",()=>{
 const r=record();r["시술 정보 등급"]="네트워크 공통 메뉴(지점별 미확인)";
 const rev=buildReview(directory,[r]);assert.equal(rev.records[0].fields.find(f=>f.key==="service_examples").reviewable,false);
 assert.throws(()=>setDecision(rev,"aaa11111","service_examples","approved"));
});
test("stale clinic hours blocked",()=>{
 const r=record();r["운영시간 검증 상태"]="공식시간(월별 공지 오래됨)";
 const rev=buildReview(directory,[r]);assert.throws(()=>setDecision(rev,"aaa11111","hours.mon","approved"));
});
test("invalid source URL blocks field, no javascript URL",()=>{
 const r=record();r["운영시간 출처 URL"]="javascript:alert(1)";
 const rev=buildReview(directory,[r]);assert.equal(rev.records[0].fields.find(f=>f.key==="hours.mon").reviewable,false);
 assert.equal(safeHttpUrl("javascript:alert(1)"),"");
});
test("CSV parser handles embedded comma, newline, double quote",()=>{
 const raw='"DB ID","병원명·지점","공개 시술/장비 예시"\n"aaa11111","닥터스피부과의원·신사","레이저, ""리프팅""\n상담"';
 const parsed=parseCsv(raw);assert.equal(parsed.length,1);assert.equal(parsed[0]["공개 시술/장비 예시"],'레이저, "리프팅"\n상담');
});
test("review summary is accurate and is non-destructive",()=>{
 const rev=buildReview(directory,[record(),record("bbb22222","제휴피부과의원")]);
 assert.equal(reviewStats(rev).matched,1);assert.equal(reviewStats(rev).blocked,1);
 assert.equal(directory.rows[0][13][0],"10:00-19:00");
});
