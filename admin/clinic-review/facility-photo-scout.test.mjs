import test from "node:test";
import assert from "node:assert/strict";
import {validateSiteUrl,findFacilityLinks,findPhotoCandidates,robotsPolicy,discoverFacilityPhoto} from "./facility-photo-scout.mjs";
import {isPublicIp,scoutSurvey,appendPhotoCsv} from "./run-facility-photo-scout.mjs";

const site="https://derma.example.com/";
const clinicHtml='<html><body>'+
  '<img src="/assets/logo.png" alt="병원 로고" width="320">'+
  '<img src="/events/event_banner.jpg" alt="12월 이벤트" width="1200">'+
  '<a href="/about/facility">병원 시설 둘러보기</a>'+
  '<a href="https://other.example.com/about/facility">타 병원 시설</a>'+
  '<a href="/doctors">의료진 소개</a></body></html>';
const facilityHtml='<html><body><img alt="병원 내부 대기실" src="/uploaded/lobby.jpg" width="1200" height="760">'+
  '<img alt="원장님" src="/uploaded/doctor.jpg" width="1600">'+
  '<img src="/event/popup.jpg" alt="시술 할인" width="1000"></body></html>';
function response(status,body="",type="text/html"){
  return new Response(body,{status,headers:{"content-type":type}});
}
function mocker(map,calls=[]){
  return async url=>{calls.push(url);return map[url]||response(404);};
}

test("accepts only public-type hostname URLs (no javascript, private IP, credentials or localhost)",()=>{
 assert.equal(validateSiteUrl(site),site);
 for(const s of ["javascript:alert(1)","file:///etc/passwd","http://localhost/","http://127.0.0.1/",
   "https://169.254.169.254/","https://x.local/admin","https://u:p@clinic.example.com","http://host/"]){
   assert.equal(validateSiteUrl(s),"",s);
 }
 assert.equal(isPublicIp("8.8.8.8"),true);
 assert.equal(isPublicIp("10.10.0.5"),false);
 assert.equal(isPublicIp("172.23.7.2"),false);
 assert.equal(isPublicIp("192.168.1.3"),false);
 assert.equal(isPublicIp("127.0.0.1"),false);
 assert.equal(isPublicIp("::1"),false);
 assert.equal(isPublicIp("2606:4700:4700::1111"),true);
});
test("only clinic facility pages are followed, never third party doctors or event pages",()=>{
 const links=findFacilityLinks(clinicHtml,site);
 assert.deepEqual(links,["https://derma.example.com/about/facility"]);
});
test("clinic facility image ranks higher than advertisements, patient photos and logos",()=>{
 const r=findPhotoCandidates(facilityHtml,"https://derma.example.com/about/facility");
 assert.equal(r.length,1);
 assert.equal(r[0].url,"https://derma.example.com/uploaded/lobby.jpg");
 assert.match(r[0].photo_type,/병원 내부/);
});
test("robots allow/disallow rules and crawl delay respected",()=>{
 const p=robotsPolicy("User-agent: *\nDisallow: /private\nAllow: /private/public\nCrawl-delay: 2");
 assert.equal(p.allows("/private/a"),false);
 assert.equal(p.allows("/private/public/ok"),true);
 assert.equal(p.allows("/about/facility"),true);
 assert.equal(p.crawlDelayMs,2000);
 const q=robotsPolicy("User-agent: SkinbridgeResearchBot\nDisallow: /\nUser-agent: *\nAllow: /");
 assert.equal(q.allows("/"),false);
});
test("one photo candidate is extracted from official facilities page; never fetches image bytes",async()=>{
 const calls=[],map={
  "https://derma.example.com/robots.txt":response(404),
  [site]:response(200,clinicHtml),
  "https://derma.example.com/about/facility":response(200,facilityHtml)
 };
 const r=await discoverFacilityPhoto(site,{fetcher:mocker(map,calls),sleep:async()=>{},minDelayMs:0});
 assert.equal(r.candidate_url,"https://derma.example.com/uploaded/lobby.jpg");
 assert.equal(r.source_page_url,"https://derma.example.com/about/facility");
 assert.equal(r.selection_status,"auto_candidate_needs_visual_review");
 assert.equal(r.rights_status,"unverified");
 assert.equal(r.permission_evidence_url,"");
 assert.equal(calls.length,3);
 assert.ok(!calls.some(x=>x.endsWith(".jpg")),"image bytes must never be fetched");
});
test("robots.txt denial prevents all clinic page requests",async()=>{
 const calls=[];
 const r=await discoverFacilityPhoto(site,{
  fetcher:mocker({"https://derma.example.com/robots.txt":response(200,"User-agent: SkinbridgeResearchBot\nDisallow: /","text/plain")},calls)
 });
 assert.equal(r.selection_status,"robots_blocked");
 assert.deepEqual(calls,["https://derma.example.com/robots.txt"]);
});
test("robots.txt 403 or 5xx is fail-closed",async()=>{
 for(const code of [403,503]){
   const calls=[];
   const r=await discoverFacilityPhoto(site,{
      fetcher:mocker({"https://derma.example.com/robots.txt":response(code,"access denied")},calls)
   });
   assert.equal(r.selection_status,"robots_unavailable");
   assert.equal(calls.length,1);
 }
});
test("unverified or unrelated HTML image is not treated as a clinic photo",async()=>{
 const map={
  "https://derma.example.com/robots.txt":response(404),
  [site]:response(200,'<html><img alt="대표 모델" src="/assets/hero.jpg"><img alt="이벤트" src="/assets/special.jpg"></html>')
 };
 const r=await discoverFacilityPhoto(site,{fetcher:mocker(map),sleep:async()=>{},minDelayMs:0});
 assert.equal(r.candidate_url,"");
 assert.equal(r.selection_status,"not_found");
});
test("external facility page redirect cannot be followed",async()=>{
 const calls=[],redirect=new Response(null,{status:302,headers:{"location":"https://third-party.example.com/"}}),map={
   "https://derma.example.com/robots.txt":response(404),[site]:redirect
 };
 const r=await discoverFacilityPhoto(site,{fetcher:mocker(map,calls),sleep:async()=>{},minDelayMs:0});
 assert.equal(r.candidate_url,"");
 assert.equal(r.selection_status,"not_found"); // page-level fetch failed; no confirmed candidate
 assert.equal(calls.length,2);
});
test("surveys preserve old photos, skip nonofficial sites and attach candidate to 1 eligible clinic only",async()=>{
 const survey={schema_version:"skinbridge.clinic-research.v1",records:[
  {clinic_id:"x1",clinic_name:"병원A",website_status:"official_site_checked",fields:[{key:"website",value:site}],representative_photo:{candidate_url:"",selection_status:"not_checked"}},
  {clinic_id:"x2",clinic_name:"병원B",website_status:"unverified",fields:[{key:"website",value:"https://unknown.example.com/"}]},
  {clinic_id:"x3",clinic_name:"병원C",website_status:"official_site_checked",fields:[{key:"website",value:"https://another.example.com/"}],representative_photo:{candidate_url:"https://example.com/hospital-lobby.jpg",rights_status:"unverified"}}
 ]};
 let count=0;
 const {survey:out,stats}=await scoutSurvey(survey,{
   verifyDNS:async()=>true,discover:async()=>{count++;return {candidate_url:"https://derma.example.com/img/lobby.jpg",source_page_url:site,selection_status:"auto_candidate_needs_visual_review",rights_status:"unverified",permission_evidence_url:""};}
 });
 assert.equal(stats.total,3);assert.equal(stats.scanned,1);assert.equal(stats.candidates,1);assert.equal(count,1);
 assert.equal(out.records[1].representative_photo,undefined);
 assert.equal(out.records[2].representative_photo.candidate_url,"https://example.com/hospital-lobby.jpg");
 assert.equal(out.records[0].representative_photo.selection_status,"auto_candidate_needs_visual_review");
 assert.equal(out.photo_candidate_count,2);
});
test("CSV photo columns are filled by DB ID with no unapproved posting flag",()=>{
 const csv='"DB ID","병원명·지점","공식 홈페이지"\n"x1","병원A","https://derma.example.com/"';
 const survey={records:[{clinic_id:"x1",representative_photo:{candidate_url:"https://derma.example.com/a.jpg",source_page_url:site,photo_type:"병원 내부(자동 추정)",rights_status:"unverified",selection_status:"auto_candidate_needs_visual_review"}}]};
 const out=appendPhotoCsv(csv,survey);
 assert.ok(out.includes("대표사진 후보 URL"));
 assert.ok(out.includes("auto_candidate_needs_visual_review"));
 assert.ok(out.includes("unverified"));
 assert.ok(!out.includes("permission_documented"));
});
