import test from "node:test";
import assert from "node:assert/strict";
import {parseHospBasisXml,matchHiraWebsites,fetchHiraSeoul,HIRA_ATTRIBUTION} from "./homepage-hira-source.mjs";
const xml=(items,total=items.length)=>'<response><header><resultCode>00</resultCode></header><body>'+
 '<items>'+items.map(i=>'<item><yadmNm>'+i.name+'</yadmNm><addr>'+i.address+'</addr><telno>'+i.phone+
 '</telno><hospUrl>'+i.website+'</hospUrl></item>').join('')+'</items><totalCount>'+total+'</totalCount></body></response>';
const directory={cols:["id","name","addr","tel","partner","lat","lng"],rows:[
 ["a","행복피부과의원","서울 중구 세종대로 10, 3층","02-1234-5678","",37.55,127.01],
 ["b","행복피부과의원","서울 강남구 강남대로 100, 4층","02-5555-2222","",37.49,127.03],
 ["c","다른의원","서울 강동구 천호대로 99","02-9999-7777","P",37.50,127.01]
]};
const items=[
 {name:"행복피부과의원",address:"서울 중구 세종대로 10, 3층",phone:"02-1234-5678",website:"https://happyskin.example/"},
 {name:"행복피부과의원",address:"서울 강남구 강남대로 100, 4층",phone:"02-5555-2222",website:"https://happyskingangnam.example/"},
 {name:"행복피부과의원",address:"서울 마포구 마포대로 20",phone:"02-1111-1111",website:"https://unrelated.example/"}
];
test("HIRA records parse homepage URL and page count from official-style XML",()=>{
 const r=parseHospBasisXml(xml(items));
 assert.equal(r.total,3);assert.equal(r.items.length,3);
 assert.equal(r.items[0].website,items[0].website);
 assert.ok(HIRA_ATTRIBUTION.includes("건강보험심사평가원"));
});
test("Exact names require independent address or phone; same-name branches stay separate",()=>{
 const r=matchHiraWebsites(directory,{items:parseHospBasisXml(xml(items)).items});
 assert.equal(r.matched_clinics,2);
 assert.equal(r.matches.find(x=>x.clinic_id==="a").candidates[0].candidate_url,"https://happyskin.example/");
 assert.equal(r.matches.find(x=>x.clinic_id==="b").candidates[0].candidate_url,"https://happyskingangnam.example/");
 assert.ok(r.matches.every(x=>x.candidates.every(c=>c.candidate_status.endsWith("unverified"))));
 assert.ok(r.matches.every(x=>x.clinic_id!=="c"));
});
test("HIRA source excludes completed hospitals and candidate URL without domain",()=>{
 const rows=[...items,{name:"행복피부과의원",address:"서울 중구 세종대로 10",phone:"02-1234-5678",website:"http://localhost/admin"}];
 const r=matchHiraWebsites(directory,{items:rows},new Set(["a"]));
 assert.equal(r.matched_clinics,1);assert.equal(r.matches[0].clinic_id,"b");
});
test("HIRA response error codes cause explicit failure; malformed totals are not silently accepted",()=>{
 assert.throws(()=>parseHospBasisXml("<response><resultCode>20</resultCode><totalCount>0</totalCount></response>"),/HIRA_RESPONSE_CODE/);
 assert.throws(()=>parseHospBasisXml("<response><resultCode>00</resultCode></response>"),/HIRA_MISSING_TOTAL/);
});
test("A single regional API query can page through the registry without storing any key",async()=>{
 let calls=0;
 const request=async url=>{
  calls++;
  const u=new URL(url);assert.equal(u.searchParams.get("sidoCd"),"110000");
  assert.equal(u.searchParams.get("serviceKey"),"test-long-service-key");
  const page=Number(u.searchParams.get("pageNo"));
  const response=xml(page===1?items.slice(0,2):items.slice(2),3);
  return {ok:true,text:async()=>response};
 };
 const r=await fetchHiraSeoul({serviceKey:"test-long-service-key",request,numOfRows:2,maxPages:3});
 assert.equal(calls,2);assert.equal(r.total,3);assert.equal(r.received,3);assert.equal(r.pages,2);
});
